import type { StandardAlbum } from "../types/album";

const placeholderCoverImage =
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
    genre: result.primaryGenreName ? [result.primaryGenreName] : undefined,
    coverImage: artworkUrl || placeholderCoverImage,
    source: "itunes",
    itunesCollectionId: result.collectionId,
  };
};

export const normalizeResults = (
  discogsResults: any[] = [],
  itunesResults: any[] = [],
): StandardAlbum[] => {
  console.log("Processing Discogs results:", discogsResults.length);
  console.log("Processing iTunes results:", itunesResults.length);

  const normalized = [
    ...discogsResults.map(normalizeDiscogsResult),
    ...itunesResults.map(normalizeItunesResult),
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
