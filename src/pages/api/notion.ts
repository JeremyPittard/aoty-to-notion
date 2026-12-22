export const prerender = false;

import type { APIRoute } from "astro";
import {
  defaultCoverImage,
  type NotionAlbumInput,
  type NotionListing,
} from "../../services/notion";
import { getNotionPropertyText } from "../../services/notion-properties";
import { albumDistance } from "../../services/notion-matching";

type NotionText = {
  plain_text?: string;
  text?: { content?: string };
};

type NotionProperty = {
  title?: NotionText[];
  rich_text?: NotionText[];
  status?: { name?: string } | null;
};

type NotionPage = {
  id: string;
  parent?: { database_id?: string };
  properties?: Record<string, NotionProperty>;
  cover?: {
    external?: { url?: string };
    file?: { url?: string };
  } | null;
};

type NotionQueryResult = {
  results?: NotionPage[];
  has_more?: boolean;
  next_cursor?: string | null;
};

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const getListing = (page: NotionPage): NotionListing => {
  const properties = page.properties ?? {};
  const name = getNotionPropertyText(properties.Name);
  return {
    id: page.id,
    name,
    artist: getNotionPropertyText(properties.Artist),
    title: getNotionPropertyText(properties.Title) || name,
    year: getNotionPropertyText(properties.tags),
    genre: getNotionPropertyText(properties.Genre),
    coverImage: page.cover?.external?.url ?? page.cover?.file?.url ?? "",
    status: properties.Status?.status?.name ?? "",
  };
};

const normalizePageId = (value: string) => value.replaceAll("-", "").toLowerCase();

const getAlbumInput = (value: unknown): NotionAlbumInput | null => {
  if (!value || typeof value !== "object") return null;

  const album = value as Partial<NotionAlbumInput>;
  if (
    typeof album.title !== "string" ||
    !album.title.trim() ||
    typeof album.artist !== "string" ||
    !album.artist.trim()
  ) {
    return null;
  }

  return {
    title: album.title.trim(),
    artist: album.artist.trim(),
    year: typeof album.year === "string" ? album.year.trim() : undefined,
    genre: Array.isArray(album.genre)
      ? album.genre.filter((genre): genre is string => typeof genre === "string")
      : [],
    coverImage:
      typeof album.coverImage === "string" && album.coverImage.trim()
        ? album.coverImage.trim()
        : undefined,
  };
};

const getEffectiveAlbum = (album: NotionAlbumInput): Required<NotionAlbumInput> => ({
  title: album.title,
  artist: album.artist,
  year: album.year || new Date().getFullYear().toString(),
  genre: album.genre?.length ? album.genre : [],
  coverImage: album.coverImage || defaultCoverImage,
});

const getProperties = (album: Required<NotionAlbumInput>, includeStatus: boolean) => ({
  Name: {
    title: [{ text: { content: `${album.artist} - ${album.title}` } }],
  },
  ...(includeStatus ? { Status: { status: { name: "Queue" } } } : {}),
  Artist: { rich_text: [{ text: { content: album.artist } }] },
  Title: { rich_text: [{ text: { content: album.title } }] },
  Genre: {
    rich_text: [{ text: { content: album.genre.join(", ") || "Unknown" } }],
  },
  tags: { rich_text: [{ text: { content: album.year } }] },
});

const getDuplicateProposal = (album: NotionAlbumInput): NotionAlbumInput => ({
  title: album.title,
  artist: album.artist,
  ...(album.year ? { year: album.year } : {}),
  ...(album.genre?.length ? { genre: album.genre } : {}),
  ...(album.coverImage ? { coverImage: album.coverImage } : {}),
});

const getUpdateProperties = (album: NotionAlbumInput) => ({
  Name: { title: [{ text: { content: `${album.artist} - ${album.title}` } }] },
  Artist: { rich_text: [{ text: { content: album.artist } }] },
  Title: { rich_text: [{ text: { content: album.title } }] },
  ...(album.genre?.length
    ? { Genre: { rich_text: [{ text: { content: album.genre.join(", ") } }] } }
    : {}),
  ...(album.year
    ? { tags: { rich_text: [{ text: { content: album.year } }] } }
    : {}),
});

const notionRequest = async (path: string, method: string, body?: unknown) => {
  const response = await fetch(`https://api.notion.com/v1/${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${import.meta.env.NOTION_TOKEN}`,
      "Notion-Version": "2022-06-28",
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

  const responseText = await response.text();
  let result: Record<string, unknown> = {};
  try {
    result = responseText ? (JSON.parse(responseText) as Record<string, unknown>) : {};
  } catch {
    throw new Error("Notion returned an invalid response.");
  }

  if (!response.ok) {
    const message =
      typeof result.message === "string" ? result.message : response.statusText;
    throw new Error(`Notion request failed (${response.status}): ${message}`);
  }

  return result;
};

/**
 * Scans the whole board for the closest fuzzy match. A full scan (rather than
 * a server-side "contains" filter) is needed so that spelling differences in
 * the artist name are still found.
 */
const findDuplicate = async (album: Required<NotionAlbumInput>) => {
  let cursor: string | undefined;
  let hasMore = true;
  let best: { listing: NotionListing; distance: number } | null = null;

  while (hasMore) {
    const result = (await notionRequest(
      `databases/${import.meta.env.NOTION_DB_ID}/query`,
      "POST",
      {
        page_size: 100,
        ...(cursor ? { start_cursor: cursor } : {}),
      },
    )) as NotionQueryResult;

    for (const page of result.results ?? []) {
      const listing = getListing(page);
      const distance = albumDistance(
        { artist: listing.artist, title: listing.title },
        album,
      );
      if (distance !== null && (!best || distance < best.distance)) {
        best = { listing, distance };
      }
    }

    hasMore = result.has_more === true;
    cursor = result.next_cursor ?? undefined;
    if (hasMore && !cursor) {
      throw new Error("Notion returned an incomplete pagination response.");
    }
  }

  return best?.listing ?? null;
};

const listingsMatch = (left: NotionListing, right: NotionListing) =>
  left.id === right.id &&
  left.name === right.name &&
  left.artist === right.artist &&
  left.title === right.title &&
  left.year === right.year &&
  left.genre === right.genre &&
  left.coverImage === right.coverImage &&
  left.status === right.status;

export const POST: APIRoute = async ({ request }) => {
  try {
    const body = (await request.json()) as {
      album?: unknown;
      update?: { pageId?: unknown; expected?: unknown };
      force?: unknown;
    };
    const album = getAlbumInput(body.album);

    if (!album) {
      return jsonResponse({ error: "Album title and artist are required." }, 400);
    }

    const effectiveAlbum = getEffectiveAlbum(album);
    const updatePageId = body.update?.pageId;

    if (updatePageId !== undefined) {
      if (
        typeof updatePageId !== "string" ||
        !updatePageId ||
        !body.update?.expected ||
        typeof body.update.expected !== "object"
      ) {
        return jsonResponse({ error: "Invalid duplicate update request." }, 400);
      }

      const page = (await notionRequest(`pages/${encodeURIComponent(updatePageId)}`, "GET")) as NotionPage;
      if (
        !page.parent?.database_id ||
        normalizePageId(page.parent.database_id) !==
          normalizePageId(import.meta.env.NOTION_DB_ID)
      ) {
        return jsonResponse({ error: "Listing was not found in the album database." }, 404);
      }

      const existing = getListing(page);
      const expected = body.update.expected as NotionListing;
      if (!listingsMatch(existing, expected)) {
        return jsonResponse({
          outcome: "duplicate",
          existing,
          proposed: getDuplicateProposal(album),
        });
      }

      const updatedAlbum: Required<NotionAlbumInput> = {
        title: album.title,
        artist: album.artist,
        year: album.year || existing.year,
        genre: album.genre?.length
          ? album.genre
          : existing.genre && existing.genre !== "Unknown"
            ? existing.genre.split(",").map((genre) => genre.trim())
            : [],
        coverImage: album.coverImage || existing.coverImage,
      };
      await notionRequest(`pages/${encodeURIComponent(updatePageId)}`, "PATCH", {
        ...(album.coverImage
          ? {
              cover: {
                type: "external",
                external: { url: album.coverImage },
              },
            }
          : {}),
        properties: getUpdateProperties(album),
      });

      return jsonResponse({ outcome: "updated", album: updatedAlbum });
    }

    // force = the user chose "create new anyway" after seeing a near match.
    const existing = body.force === true ? null : await findDuplicate(effectiveAlbum);
    if (existing) {
      return jsonResponse({
        outcome: "duplicate",
        existing,
        proposed: getDuplicateProposal(album),
      });
    }

    await notionRequest("pages", "POST", {
      parent: { database_id: import.meta.env.NOTION_DB_ID },
      cover: {
        type: "external",
        external: { url: effectiveAlbum.coverImage },
      },
      properties: getProperties(effectiveAlbum, true),
    });

    return jsonResponse({ outcome: "created", album: effectiveAlbum });
  } catch (error) {
    console.error("Notion API endpoint error:", error);
    return jsonResponse(
      {
        error: error instanceof Error ? error.message : "Failed to send to Notion.",
      },
      502,
    );
  }
};
