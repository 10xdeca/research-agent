import type { SearchResult } from "./types.js";

/**
 * Search the team wiki using Outline's document search API.
 *
 * Returns an empty array if OUTLINE_API_KEY or OUTLINE_BASE_URL
 * are not configured — wiki search is optional.
 */
export async function outlineSearch(
  query: string,
  limit = 10
): Promise<SearchResult[]> {
  const apiKey = process.env.OUTLINE_API_KEY;
  const baseUrl = process.env.OUTLINE_BASE_URL;

  if (!apiKey || !baseUrl) {
    return [];
  }

  const url = `${baseUrl}/documents.search`;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ query, limit }),
  });

  if (!res.ok) {
    console.warn(`Outline search failed (${res.status}) — continuing without wiki results`);
    return [];
  }

  const data = await res.json() as {
    data?: Array<{
      document?: {
        title?: string;
        url?: string;
        text?: string;
      };
      context?: string;
    }>;
  };

  return (data.data ?? [])
    .filter((r) => r.document?.title)
    .map((r) => ({
      title: r.document!.title!,
      url: r.document!.url ?? "",
      snippet: r.context ?? r.document!.text?.slice(0, 300) ?? "",
      source: "outline" as const,
    }));
}
