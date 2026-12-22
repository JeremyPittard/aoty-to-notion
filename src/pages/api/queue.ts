export const prerender = false;

import type { APIRoute } from "astro";
import type { NotionListing } from "../../services/notion";
import { listBoardListings } from "../../services/notion-board";

const queueStatus = "Queue";
const placeholderArtist = "blank to hold column in place";

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

/** Returns every board listing whose Status is the queue column. */
export const GET: APIRoute = async () => {
  try {
    // "blank" rows are Notion placeholders that hold the Queue column in place.
    const listings: NotionListing[] = (await listBoardListings()).filter(
      (listing) =>
        listing.status === queueStatus &&
        listing.artist.trim().toLowerCase() !== placeholderArtist,
    );

    return jsonResponse({ listings });
  } catch (error) {
    console.error("Queue endpoint error:", error);
    return jsonResponse(
      {
        error: error instanceof Error ? error.message : "Failed to read the queue.",
      },
      502,
    );
  }
};
