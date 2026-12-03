export type SearchSource = "discogs" | "itunes" | "deezer";

export interface StandardAlbum {
  id: string;
  title: string;
  artist: string;
  year?: string;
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
