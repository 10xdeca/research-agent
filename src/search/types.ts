/** A single search result from any source. */
export interface SearchResult {
  title: string;
  url: string;
  snippet: string;
  source: "brave" | "outline";
}
