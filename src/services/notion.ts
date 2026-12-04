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
): Promise<NotionSendResult> => {
  const response = await fetch("/api/notion", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ album, update }),
  });

  const result = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(
      result?.error || `Failed to send to Notion: ${response.status} ${response.statusText}`,
    );
  }

  return result as NotionSendResult;
};
