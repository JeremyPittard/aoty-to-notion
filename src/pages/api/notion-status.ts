export const prerender = false;

import type { APIRoute } from "astro";
import { notionRequest, type NotionPage } from "../../services/notion-board";

/** Status column value the picker moves albums to after you've decided to play them. */
const inProgressStatus = "In Progress...";

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const normalizePageId = (value: string) => value.replaceAll("-", "").toLowerCase();

/** Moves one album on the board to "In Progress...". */
export const POST: APIRoute = async ({ request }) => {
  try {
    const body = (await request.json().catch(() => null)) as { pageId?: unknown } | null;
    const pageId = body?.pageId;

    if (typeof pageId !== "string" || !pageId) {
      return jsonResponse({ error: "Choose an album to move." }, 400);
    }

    const page = (await notionRequest(
      `pages/${encodeURIComponent(pageId)}`,
      "GET",
    )) as NotionPage;
    if (
      !page.parent?.database_id ||
      normalizePageId(page.parent.database_id) !==
        normalizePageId(import.meta.env.NOTION_DB_ID)
    ) {
      return jsonResponse({ error: "Listing was not found in the album database." }, 404);
    }

    await notionRequest(`pages/${encodeURIComponent(pageId)}`, "PATCH", {
      properties: { Status: { status: { name: inProgressStatus } } },
    });

    return jsonResponse({ status: inProgressStatus });
  } catch (error) {
    console.error("Notion status endpoint error:", error);
    return jsonResponse(
      {
        error: error instanceof Error ? error.message : "Failed to update the album.",
      },
      502,
    );
  }
};
