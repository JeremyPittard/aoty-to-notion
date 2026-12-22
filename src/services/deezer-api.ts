/*
 * Server-side Deezer calls used by Discover. These endpoints are public and
 * need no API key. Responses are typed only as far as Discover needs.
 */

export type DeezerArtist = {
  id: number;
  name: string;
};

export type DeezerAlbum = {
  id: number;
  title: string;
  /** Album page on deezer.com. */
  link?: string;
  cover?: string;
  cover_big?: string;
  cover_xl?: string;
  /** "YYYY-MM-DD" */
  release_date?: string;
  /** "album", "ep", "single", "compile" and so on. */
  record_type?: string;
  nb_tracks?: number;
};

export type DeezerAlbumDetail = {
  id: number;
  nb_tracks?: number;
  genres?: { data?: Array<{ name: string }> };
};

const deezerGet = async <T>(
  path: string,
  params: Record<string, string | number>,
): Promise<T> => {
  const query = new URLSearchParams(
    Object.entries(params).map(([key, value]) => [key, String(value)]),
  );
  const response = await fetch(`https://api.deezer.com/${path}?${query}`);
  const body = (await response.json().catch(() => null)) as
    | (T & { error?: { message?: string } })
    | null;

  if (!response.ok || !body || body.error) {
    throw new Error(
      `Deezer request failed for ${path}: ${body?.error?.message ?? response.status}`,
    );
  }

  return body;
};

export const searchArtists = async (name: string): Promise<DeezerArtist[]> => {
  const result = await deezerGet<{ data?: DeezerArtist[] }>("search/artist", {
    q: name,
    limit: 5,
  });
  return result.data ?? [];
};

export const getRelatedArtists = async (
  artistId: number,
  limit: number,
): Promise<DeezerArtist[]> => {
  const result = await deezerGet<{ data?: DeezerArtist[] }>(
    `artist/${artistId}/related`,
    { limit },
  );
  return result.data ?? [];
};

export const getArtistAlbums = async (
  artistId: number,
  limit: number,
): Promise<DeezerAlbum[]> => {
  const result = await deezerGet<{ data?: DeezerAlbum[] }>(
    `artist/${artistId}/albums`,
    { limit },
  );
  return result.data ?? [];
};

/** Full album details: track count and genres, which the artist list omits. */
export const getAlbumDetail = (albumId: number): Promise<DeezerAlbumDetail> =>
  deezerGet<DeezerAlbumDetail>(`album/${albumId}`, {});

/**
 * Maps over items with at most `size` requests in flight, keeping Deezer's
 * rate limit in mind. A failing item yields null instead of throwing.
 */
export const mapInChunks = async <T, R>(
  items: T[],
  size: number,
  mapper: (item: T) => Promise<R>,
): Promise<Array<R | null>> => {
  const results: Array<R | null> = [];

  for (let start = 0; start < items.length; start += size) {
    const chunk = items.slice(start, start + size);
    const chunkResults = await Promise.all(
      chunk.map(async (item) => {
        try {
          return await mapper(item);
        } catch (error) {
          console.error("Deezer lookup failed:", error);
          return null;
        }
      }),
    );
    results.push(...chunkResults);
  }

  return results;
};
