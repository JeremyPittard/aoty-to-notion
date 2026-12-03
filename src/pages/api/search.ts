export const prerender = false;

import type { APIRoute } from "astro";
import { normalizeResults } from "../../services/album-normalizer";
import type { SearchSource } from "../../types/album";

type SourceResponse = {
  source: SearchSource;
  data: any | null;
};

export const POST: APIRoute = async ({ request }) => {
  console.log("Search API received request");

  try {
    const body = await request.json();
    const {
      albumName,
      sources: requestedSources = ["deezer"],
      page = 1,
      perPage = 20,
    } = body;
    const sources: SearchSource[] = requestedSources.filter(
      (source: string): source is SearchSource =>
        source === "discogs" || source === "itunes" || source === "deezer",
    );
    console.log("Search request:", { albumName, sources, page, perPage });

    if (!albumName) {
      return new Response(JSON.stringify({ error: "Album name is required" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const sourceResponses: SourceResponse[] = await Promise.all(
      sources
        .filter((source) => source !== "itunes" || page === 1)
        .map(async (source) => {
          const apiName =
            source === "itunes"
              ? "iTunes"
              : source === "deezer"
                ? "Deezer"
                : "Discogs";

          try {
            const url =
              source === "discogs"
                ? `https://api.discogs.com/database/search?q=${encodeURIComponent(
                    albumName,
                  )}&type=master&sort=year&sort_order=desc&page=${page}&per_page=${perPage}`
                : source === "itunes"
                  ? `https://itunes.apple.com/search?term=${encodeURIComponent(
                      albumName,
                    )}&media=music&entity=album&limit=200`
                  : `https://api.deezer.com/search/album?q=${encodeURIComponent(
                      albumName,
                    )}&limit=${perPage}&index=${(page - 1) * perPage}`;
            const requestOptions: RequestInit = { method: "GET" };

            if (source === "discogs") {
              requestOptions.headers = {
                Authorization: `Discogs token=${import.meta.env.DISCOGS_TOKEN}`,
                "Content-Type": "application/json",
              };
            }

            const response = await fetch(url, requestOptions);
            let data = await response.json();

            console.log(`Single API response from ${apiName}:`, data);
            if (!response.ok || data.error) {
              throw new Error(
                data.error?.message || `Request failed with status ${response.status}`,
              );
            }

            if (source === "deezer") {
              const searchResults = Array.isArray(data.data) ? data.data : [];
              const detailedResults = await Promise.all(
                searchResults.map(async (album: any) => {
                  try {
                    const detailResponse = await fetch(
                      `https://api.deezer.com/album/${album.id}`,
                    );
                    const detailData = await detailResponse.json();

                    if (!detailResponse.ok || detailData.error) {
                      console.error(
                        `Deezer album detail request failed for ${album.id}:`,
                        detailData.error || detailResponse.status,
                      );
                      return album;
                    }

                    return { ...album, ...detailData };
                  } catch (error) {
                    console.error(
                      `Deezer album detail request failed for ${album.id}:`,
                      error,
                    );
                    return album;
                  }
                }),
              );
              data = { ...data, results: detailedResults };
            }

            return { source, data };
          } catch (error) {
            console.error(`${apiName} API request failed:`, error);
            return { source, data: null };
          }
        }),
    );

    let discogsResults: any[] = [];
    let itunesResults: any[] = [];
    let deezerResults: any[] = [];
    let discogsPagination;
    let itunesPagination;
    let deezerPagination;

    for (const { source, data } of sourceResponses) {
      if (!data) continue;

      if (source === "discogs") {
        discogsResults = Array.isArray(data.results) ? data.results : [];
        if (data.pagination) {
          discogsPagination = {
            page: data.pagination.page,
            perPage: data.pagination.per_page,
            totalPages: data.pagination.pages,
            totalItems: data.pagination.items,
          };
        }
      } else if (source === "itunes") {
        itunesResults = Array.isArray(data.results) ? data.results : [];
        itunesPagination = {
          page: 1,
          perPage: itunesResults.length,
          totalPages: 1,
          totalItems: data.resultCount ?? itunesResults.length,
        };
      } else {
        deezerResults = Array.isArray(data.results) ? data.results : [];
        const totalItems = Number(data.total) || deezerResults.length;
        deezerPagination = {
          page,
          perPage,
          totalPages: Math.ceil(totalItems / perPage),
          totalItems,
        };
      }
    }

    const normalizedResults = normalizeResults(
      discogsResults,
      itunesResults,
      deezerResults,
    );
    const sourcePagination = [
      discogsPagination,
      itunesPagination,
      deezerPagination,
    ].filter(Boolean);
    const pagination = sourcePagination.length
      ? {
          page,
          perPage,
          totalPages: Math.max(...sourcePagination.map((info) => info.totalPages)),
          totalItems: sourcePagination.reduce(
            (total, info) => total + info.totalItems,
            0,
          ),
        }
      : undefined;

    console.log(
      "Processed results - Discogs:",
      discogsResults.length,
      "iTunes:",
      itunesResults.length,
      "Deezer:",
      deezerResults.length,
    );
    console.log("Normalized results:", normalizedResults.length);

    return new Response(
      JSON.stringify({
        albums: normalizedResults,
        pagination,
        sources,
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  } catch (error) {
    console.error("Search API error:", error);
    return new Response(
      JSON.stringify({
        error: error instanceof Error ? error.message : "Unknown error",
      }),
      { status: 500, headers: { "Content-Type": "application/json" } },
    );
  }
};
