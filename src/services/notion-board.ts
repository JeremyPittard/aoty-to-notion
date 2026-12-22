/*
 * Server-side access to the Notion album board. Used by the API routes only;
 * it reads import.meta.env, so never import this from a React component.
 */

import type { NotionListing } from "./notion";
import { getNotionPropertyText } from "./notion-properties";

type NotionText = {
  plain_text?: string;
  text?: { content?: string };
};

type NotionProperty = {
  title?: NotionText[];
  rich_text?: NotionText[];
  status?: { name?: string } | null;
};

export type NotionPage = {
  id: string;
  created_time?: string;
  parent?: { database_id?: string };
  properties?: Record<string, NotionProperty>;
  cover?: {
    external?: { url?: string };
    file?: { url?: string };
  } | null;
};

export type NotionQueryResult = {
  results?: NotionPage[];
  has_more?: boolean;
  next_cursor?: string | null;
};

export const getListing = (page: NotionPage): NotionListing => {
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
    createdTime: page.created_time ?? "",
  };
};

export const notionRequest = async (path: string, method: string, body?: unknown) => {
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

/** Reads every listing on the album board, following pagination. */
export const listBoardListings = async (): Promise<NotionListing[]> => {
  const listings: NotionListing[] = [];
  let cursor: string | undefined;
  let hasMore = true;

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
      listings.push(getListing(page));
    }

    hasMore = result.has_more === true;
    cursor = result.next_cursor ?? undefined;
    if (hasMore && !cursor) {
      throw new Error("Notion returned an incomplete pagination response.");
    }
  }

  return listings;
};
