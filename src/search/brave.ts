import type { SearchResult } from "./types.js";

const BRAVE_SEARCH_URL = "https://api.search.brave.com/res/v1/web/search";

/**
 * Search the web using Brave Search API.
 *
 * @throws If BRAVE_API_KEY is not set or the API returns an error.
 */
export async function braveSearch(
  query: string,
  count = 10
): Promise<SearchResult[]> {
  const apiKey = process.env.BRAVE_API_KEY;
  if (!apiKey) {
    throw new Error("BRAVE_API_KEY environment variable is required");
  }

  const url = new URL(BRAVE_SEARCH_URL);
  url.searchParams.set("q", query);
  url.searchParams.set("count", String(count));

  const res = await fetch(url, {
    headers: {
      Accept: "application/json",
      "X-Subscription-Token": apiKey,
    },
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Brave Search API error ${res.status}: ${body.slice(0, 200)}`);
  }

  const data = await res.json() as {
    web?: {
      results?: Array<{
        title?: string;
        url?: string;
        description?: string;
      }>;
    };
  };

  return (data.web?.results ?? [])
    .filter((r) => r.title && r.url)
    .map((r) => ({
      title: r.title!,
      url: r.url!,
      snippet: r.description ?? "",
      source: "brave" as const,
    }));
}
