export const prerender = false;

import type { APIRoute } from "astro";
import type { StandardAlbum } from "../../types/album";
import type { NotionListing } from "../../services/notion";
import { placeholderCoverImage } from "../../services/album-normalizer";
import { listBoardListings } from "../../services/notion-board";
import {
  getAlbumDetail,
  getArtistAlbums,
  getRelatedArtists,
  mapInChunks,
  searchArtists,
  type DeezerAlbum,
  type DeezerAlbumDetail,
  type DeezerArtist,
} from "../../services/deezer-api";
import { albumDistance, artistKey, titleKey } from "../../services/notion-matching";

// Limits keep the number of Deezer calls (and waiting time) bounded.
const maxSeedArtists = 25;
const relatedPerSeed = 10;
const maxCandidateArtists = 40;
const albumsPerArtist = 100;
const maxResults = 60;
const concurrency = 5;
// Weight given to a seed artist's own new releases, compared with 1 per
// seed artist that lists a candidate as related.
const seedOwnWeight = 2;
const recordTypeOptions = ["album", "ep", "single"];

const datePattern = /^\d{4}-\d{2}-\d{2}$/;

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

type Seed = { name: string; key: string; count: number };
type ResolvedSeed = { seedName: string; artist: DeezerArtist };
type Candidate = {
  artist: DeezerArtist;
  weight: number;
  reasons: Set<string>;
};

/** Board artists, most frequent first. Each artist is counted once per album. */
const pickSeeds = (listings: NotionListing[]): Seed[] => {
  const byKey = new Map<string, Seed>();
  for (const listing of listings) {
    const key = artistKey(listing.artist);
    if (!key) continue;
    const existing = byKey.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      byKey.set(key, { name: listing.artist, key, count: 1 });
    }
  }
  return [...byKey.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, maxSeedArtists);
};

/** Matches each seed to a Deezer artist with the same normalised name. */
const resolveSeeds = async (seeds: Seed[]): Promise<ResolvedSeed[]> => {
  const resolved = await mapInChunks(seeds, concurrency, async (seed) => {
    const matches = await searchArtists(seed.name);
    const artist = matches.find((match) => artistKey(match.name) === seed.key);
    return artist ? { seedName: seed.name, artist } : null;
  });

  const seen = new Set<number>();
  return resolved.filter((entry): entry is ResolvedSeed => {
    if (!entry || seen.has(entry.artist.id)) return false;
    seen.add(entry.artist.id);
    return true;
  });
};

/** Builds the pool of artists to look at, weighted by how they relate to the seeds. */
const buildCandidates = async (resolved: ResolvedSeed[]) => {
  const candidates = new Map<number, Candidate>();
  const seedIds = new Set(resolved.map((entry) => entry.artist.id));

  const addCandidate = (artist: DeezerArtist, weight: number, reason: string) => {
    const existing = candidates.get(artist.id);
    if (existing) {
      existing.weight += weight;
      existing.reasons.add(reason);
    } else {
      candidates.set(artist.id, {
        artist,
        weight,
        reasons: new Set([reason]),
      });
    }
  };

  for (const entry of resolved) {
    addCandidate(entry.artist, seedOwnWeight, `More from ${entry.seedName}`);
  }

  const related = await mapInChunks(resolved, concurrency, async (entry) => ({
    entry,
    artists: await getRelatedArtists(entry.artist.id, relatedPerSeed),
  }));

  for (const item of related) {
    if (!item) continue;
    for (const artist of item.artists) {
      if (seedIds.has(artist.id)) continue;
      addCandidate(artist, 1, `Like ${item.entry.seedName}`);
    }
  }

  return [...candidates.values()]
    .sort((a, b) => b.weight - a.weight)
    .slice(0, maxCandidateArtists);
};

type FoundAlbum = {
  album: StandardAlbum;
  score: number;
  reasons: Set<string>;
};

const toStandardAlbum = (
  deezerAlbum: DeezerAlbum,
  artistName: string,
  releaseDate: string,
): StandardAlbum => ({
  id: `deezer-${deezerAlbum.id}`,
  title: deezerAlbum.title,
  artist: artistName,
  year: releaseDate.slice(0, 4),
  releaseDate,
  coverImage:
    deezerAlbum.cover_xl || deezerAlbum.cover_big || deezerAlbum.cover || placeholderCoverImage,
  source: "deezer",
  deezerAlbumId: deezerAlbum.id,
  url: deezerAlbum.link,
  recordType: deezerAlbum.record_type,
  trackCount: deezerAlbum.nb_tracks,
});

/** Albums released in the range, by any candidate artist. */
const findAlbumsInRange = async (
  candidates: Candidate[],
  from: string,
  to: string,
  allowedRecordTypes: Set<string>,
): Promise<FoundAlbum[]> => {
  const perArtist = await mapInChunks(candidates, concurrency, async (candidate) => ({
    candidate,
    albums: await getArtistAlbums(candidate.artist.id, albumsPerArtist),
  }));

  // The same album can come back under several candidates or Deezer ids, so
  // keep one entry per artist and title and merge their reasons.
  const found = new Map<string, FoundAlbum>();

  for (const item of perArtist) {
    if (!item) continue;
    const { candidate, albums } = item;

    for (const deezerAlbum of albums) {
      const releaseDate = deezerAlbum.release_date;
      if (!releaseDate || !datePattern.test(releaseDate)) continue;
      if (releaseDate < from || releaseDate > to) continue;
      if (deezerAlbum.record_type && !allowedRecordTypes.has(deezerAlbum.record_type)) continue;

      const album = toStandardAlbum(deezerAlbum, candidate.artist.name, releaseDate);
      const key = `${artistKey(album.artist)}|${titleKey(album.title)}`;
      const existing = found.get(key);

      if (!existing) {
        found.set(key, {
          album,
          score: candidate.weight,
          reasons: new Set(candidate.reasons),
        });
      } else {
        existing.score = Math.max(existing.score, candidate.weight);
        candidate.reasons.forEach((reason) => existing.reasons.add(reason));
      }
    }
  }

  return [...found.values()];
};

/** Fills in genres and track count, using one album detail call per album. */
const addAlbumDetails = async (found: FoundAlbum[]): Promise<FoundAlbum[]> => {
  const ids = [
    ...new Set(
      found
        .map((entry) => entry.album.deezerAlbumId)
        .filter((id): id is number => id !== undefined),
    ),
  ];
  const details = await mapInChunks(ids, concurrency, (id) => getAlbumDetail(id));
  const byId = new Map(
    ids.map((id, index): [number, DeezerAlbumDetail | null] => [id, details[index]]),
  );

  return found.map((entry) => {
    const id = entry.album.deezerAlbumId;
    // If the detail lookup failed, keep the album with the fields we already have.
    const detail = id === undefined ? null : (byId.get(id) ?? null);
    const genres = detail?.genres?.data?.map((genre) => genre.name).filter(Boolean) ?? [];

    return {
      ...entry,
      album: {
        ...entry.album,
        genre: genres.length ? genres : entry.album.genre,
        trackCount: detail?.nb_tracks ?? entry.album.trackCount,
      },
    };
  });
};

const isOnBoard = (album: StandardAlbum, listings: NotionListing[]) =>
  listings.some(
    (listing) =>
      albumDistance(
        { artist: listing.artist, title: listing.title },
        { artist: album.artist, title: album.title },
      ) !== null,
  );

export const POST: APIRoute = async ({ request }) => {
  try {
    const body = (await request.json().catch(() => null)) as {
      from?: unknown;
      to?: unknown;
      types?: unknown;
    } | null;
    const from = body?.from;
    const to = body?.to;

    if (
      typeof from !== "string" ||
      typeof to !== "string" ||
      !datePattern.test(from) ||
      !datePattern.test(to) ||
      from > to
    ) {
      return jsonResponse(
        { error: "Choose a valid date range (start on or before end)." },
        400,
      );
    }

    const requestedTypes = Array.isArray(body?.types)
      ? body.types.filter(
          (type): type is string =>
            typeof type === "string" && recordTypeOptions.includes(type),
        )
      : recordTypeOptions;
    if (requestedTypes.length === 0) {
      return jsonResponse({ error: "Choose at least one release type." }, 400);
    }
    const allowedRecordTypes = new Set(requestedTypes);

    const listings = await listBoardListings();
    const seeds = pickSeeds(listings);
    const resolved = await resolveSeeds(seeds);
    const candidates = await buildCandidates(resolved);
    const found = await findAlbumsInRange(candidates, from, to, allowedRecordTypes);
    const detailed = await addAlbumDetails(found);

    const results = detailed
      .filter((entry) => !isOnBoard(entry.album, listings))
      .sort(
        (a, b) =>
          b.score - a.score ||
          (b.album.releaseDate ?? "").localeCompare(a.album.releaseDate ?? ""),
      )
      .slice(0, maxResults)
      .map((entry) => ({
        album: entry.album,
        score: entry.score,
        reasons: [...entry.reasons].slice(0, 3),
      }));

    return jsonResponse({
      results,
      stats: {
        boardArtists: seeds.length,
        matchedArtists: resolved.length,
        artistsSearched: candidates.length,
      },
    });
  } catch (error) {
    console.error("Discover endpoint error:", error);
    return jsonResponse(
      {
        error:
          error instanceof Error ? error.message : "Discover search failed.",
      },
      502,
    );
  }
};
