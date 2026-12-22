import type { StandardAlbum } from "../types/album";

export const placeholderCoverImage =
  "https://images.placeholders.dev/?width=300&height=300&text=No+Cover";

export const normalizeDiscogsResult = (result: any): StandardAlbum => {
  console.log("Normalizing Discogs result:", result);

  // Split title into artist and album name (Discogs format: "Artist - Album")
  const [artist, albumTitle] = result.title.split(" - ");

  return {
    id: `discogs-${result.id}`,
    title: albumTitle || result.title,
    artist: artist || "Unknown Artist",
    year: result.year,
    genre: [...new Set([...(result.genre ?? []), ...(result.style ?? [])])],
    coverImage: result.cover_image || placeholderCoverImage,
    source: "discogs",
    discogsId: result.id,
    discogsCatno: result.catno,
    discogsMasterId: result.master_id,
  };
};

export const normalizeItunesResult = (result: any): StandardAlbum => {
  const artist = result.artistName || "Unknown Artist";
  const title = result.collectionName || result.trackName || "Unknown Album";
  const artworkUrl =
    typeof result.artworkUrl100 === "string"
      ? result.artworkUrl100.replace(/100x100bb(?=\.)/, "600x600bb")
      : undefined;

  return {
    id: `itunes-${result.collectionId ?? `${artist}-${title}`}`,
    title,
    artist,
    year:
      typeof result.releaseDate === "string"
        ? result.releaseDate.slice(0, 4)
        : undefined,
    // iTunes sends e.g. "2019-05-17T07:00:00Z"; keep the date part.
    releaseDate:
      typeof result.releaseDate === "string"
        ? result.releaseDate.slice(0, 10)
        : undefined,
    genre: result.primaryGenreName ? [result.primaryGenreName] : undefined,
    coverImage: artworkUrl || placeholderCoverImage,
    source: "itunes",
    itunesCollectionId: result.collectionId,
  };
};

export const normalizeDeezerResult = (result: any): StandardAlbum => {
  const genres = result.genres?.data;

  return {
    id: `deezer-${result.id}`,
    title: result.title || "Unknown Album",
    artist: result.artist?.name || "Unknown Artist",
    year:
      typeof result.release_date === "string"
        ? result.release_date.slice(0, 4)
        : undefined,
    releaseDate:
      typeof result.release_date === "string" ? result.release_date : undefined,
    genre: Array.isArray(genres)
      ? genres.map((genre: any) => genre.name).filter(Boolean)
      : undefined,
    coverImage:
      result.cover_xl || result.cover_big || result.cover || placeholderCoverImage,
    source: "deezer",
    deezerAlbumId: result.id,
    url: typeof result.link === "string" ? result.link : undefined,
    recordType: typeof result.record_type === "string" ? result.record_type : undefined,
    trackCount: typeof result.nb_tracks === "number" ? result.nb_tracks : undefined,
  };
};

export const normalizeResults = (
  discogsResults: any[] = [],
  itunesResults: any[] = [],
  deezerResults: any[] = [],
): StandardAlbum[] => {
  console.log("Processing Discogs results:", discogsResults.length);
  console.log("Processing iTunes results:", itunesResults.length);
  console.log("Processing Deezer results:", deezerResults.length);

  const normalized = [
    ...discogsResults.map(normalizeDiscogsResult),
    ...itunesResults.map(normalizeItunesResult),
    ...deezerResults.map(normalizeDeezerResult),
  ];
  const uniqueResults = new Map<string, StandardAlbum>();

  for (const album of normalized) {
    const key = `${album.artist.toLowerCase().trim()} - ${album.title
      .toLowerCase()
      .trim()}`;

    if (!uniqueResults.has(key)) {
      uniqueResults.set(key, album);
    } else {
      console.log("Duplicate album found:", key);
    }
  }

  return Array.from(uniqueResults.values()).sort((albumA, albumB) => {
    const yearA = Number(albumA.year) || 0;
    const yearB = Number(albumB.year) || 0;
    return yearB - yearA;
  });
};
