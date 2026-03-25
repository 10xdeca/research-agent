import Anthropic from "@anthropic-ai/sdk";
import type { SearchResult } from "./search/types.js";

let client: Anthropic | null = null;

function getClient(): Anthropic {
  if (!client) {
    client = new Anthropic();
  }
  return client;
}

/** Format search results into a readable block for the synthesis prompt. */
function formatResults(results: SearchResult[]): string {
  if (results.length === 0) return "(no results)";
  return results
    .map(
      (r, i) =>
        `[${i + 1}] ${r.title} (${r.source})\n    ${r.url}\n    ${r.snippet}`
    )
    .join("\n\n");
}

/**
 * Synthesize search results into structured interim findings.
 * Used after the initial search phase and after steering rounds.
 */
export async function synthesizeInterim(
  query: string,
  results: SearchResult[],
  previousFindings?: string
): Promise<string> {
  const previousContext = previousFindings
    ? `\n\nPrevious findings (incorporate and build on these):\n${previousFindings}`
    : "";

  const response = await getClient().messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 2000,
    messages: [
      {
        role: "user",
        content: `You are a research analyst. Synthesize the following search results into a structured summary that answers the research question.

Research question: "${query}"
${previousContext}

Search results:
${formatResults(results)}

Produce a clear, structured summary with:
- Key findings organized by theme
- Source attribution (reference the source URLs)
- Gaps or areas that could benefit from deeper investigation
- Confidence level for each finding

Be concise but thorough. This is an interim report — flag what's missing.`,
      },
    ],
  });

  return response.content[0].type === "text" ? response.content[0].text : "";
}

/**
 * Synthesize all accumulated findings into a final research report.
 * Called when the steering evaluator accepts the findings.
 */
export async function synthesizeFinal(
  query: string,
  allFindings: string
): Promise<string> {
  const response = await getClient().messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 4000,
    messages: [
      {
        role: "user",
        content: `You are a research analyst compiling a final report. Synthesize all findings into a comprehensive, well-structured report.

Research question: "${query}"

Accumulated findings from multiple search rounds:
${allFindings}

Produce a final report with:
1. **Executive Summary** — 2-3 sentence answer to the research question
2. **Key Findings** — organized by theme, with source attribution
3. **Sources** — list of URLs referenced
4. **Limitations** — what wasn't found or couldn't be verified

Write clearly and concisely. This report will be delivered directly to the person who asked the question.`,
      },
    ],
  });

  return response.content[0].type === "text" ? response.content[0].text : "";
}
