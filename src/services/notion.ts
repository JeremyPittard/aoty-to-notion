import type { StandardAlbum } from "../types/album";

export const defaultCoverImage =
  "https://images.placeholders.dev/?width=300&height=300&text=No+Cover";

export type NotionAlbumInput = Pick<StandardAlbum, "title" | "artist"> & {
  year?: string;
  genre?: string[];
  coverImage?: string;
};

export type NotionListing = {
  id: string;
  name: string;
  artist: string;
  title: string;
  year: string;
  genre: string;
  coverImage: string;
  /** Board column, i.e. the Notion Status property (e.g. "Queue"). */
  status: string;
  /** ISO timestamp of when the Notion page was created. */
  createdTime: string;
};

export type NotionDuplicate = {
  outcome: "duplicate";
  existing: NotionListing;
  proposed: NotionAlbumInput;
};

export type NotionSendResult =
  | NotionDuplicate
  | { outcome: "created" | "updated"; album: NotionAlbumInput };

export const sendToNotion = async (
  album: NotionAlbumInput,
  update?: { pageId: string; expected: NotionListing },
  options?: { force?: boolean },
): Promise<NotionSendResult> => {
  const response = await fetch("/api/notion", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    // force skips the duplicate check and always creates a new page.
    body: JSON.stringify({ album, update, force: options?.force === true }),
  });

  const result = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(
      result?.error || `Failed to send to Notion: ${response.status} ${response.statusText}`,
    );
  }

  return result as NotionSendResult;
};

/** Moves an album on the board to "In Progress...". */
export const moveToInProgress = async (pageId: string): Promise<void> => {
  const response = await fetch("/api/notion-status", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ pageId }),
  });

  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new Error(result?.error || `Failed to move the album (${response.status})`);
  }
};
