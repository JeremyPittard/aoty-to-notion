export type SearchSource = "discogs" | "itunes" | "deezer";

export const searchSources: SearchSource[] = ["deezer", "itunes", "discogs"];

const recordTypeLabels: Record<string, string> = {
  album: "Album",
  ep: "EP",
  single: "Single",
  compile: "Compilation",
};

export const recordTypeLabel = (recordType?: string) =>
  recordType ? (recordTypeLabels[recordType] ?? recordType) : undefined;

export const sourceLabels: Record<SearchSource, string> = {
  discogs: "Discogs",
  itunes: "iTunes",
  deezer: "Deezer",
};

export interface StandardAlbum {
  id: string;
  title: string;
  artist: string;
  year?: string;
  /** Full release date as YYYY-MM-DD, when the source provides one. */
  releaseDate?: string;
  /** Link to the album on the source's website, when available. */
  url?: string;
  /** Source's release type, e.g. "album", "ep" or "single" (Deezer). */
  recordType?: string;
  trackCount?: number;
  genre?: string[];
  coverImage: string;
  source: SearchSource;
  // Source-specific fields
  discogsId?: number;
  discogsCatno?: string;
  discogsMasterId?: number;
  itunesCollectionId?: number;
  deezerAlbumId?: number;
}

export interface SentAlbum {
  title: string;
  artist: string;
  year: string;
  genre: string[];
  coverImage?: string;
  source?: SearchSource;
  sentAt: string;
}

export interface PaginationInfo {
  page: number;
  perPage: number;
  totalPages: number;
  totalItems: number;
}

export interface SearchOptions {
  sources?: SearchSource[];
  page?: number;
  perPage?: number;
  genre?: string;
  year?: string;
}

export interface SearchResults {
  albums: StandardAlbum[];
  pagination: PaginationInfo;
  sources: SearchSource[];
}
