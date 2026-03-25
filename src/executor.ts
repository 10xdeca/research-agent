import type {
  AgentExecutor,
  RequestContext,
  ExecutionEventBus,
} from "@a2a-js/sdk/server";
import type { TaskState } from "@a2a-js/sdk";
import type { SearchResult } from "./search/types.js";
import { braveSearch } from "./search/brave.js";
import { outlineSearch } from "./search/outline.js";
import { synthesizeInterim, synthesizeFinal } from "./synthesis.js";

/**
 * Publish a status-update event to the event bus.
 *
 * Each status-update carries a state, a human-readable message,
 * and a `final` flag that signals whether this is the last event
 * in the current SSE stream.
 */
function publishStatus(
  bus: ExecutionEventBus,
  ctx: RequestContext,
  state: TaskState,
  text: string,
  final: boolean
): void {
  bus.publish({
    kind: "status-update",
    taskId: ctx.taskId,
    contextId: ctx.contextId,
    status: {
      state,
      message: {
        kind: "message",
        messageId: crypto.randomUUID(),
        role: "agent",
        parts: [{ kind: "text", text }],
      },
      timestamp: new Date().toISOString(),
    },
    final,
  });
}

/** Extract concatenated text from a message's parts. */
function extractText(parts: Array<{ kind: string; text?: string }>): string {
  return parts
    .filter((p) => p.kind === "text" && p.text)
    .map((p) => p.text!)
    .join("\n");
}

/**
 * Extract all agent message text from a task's history.
 * Used to gather accumulated findings for final synthesis.
 */
function gatherFindings(
  history: Array<{ role: string; parts: Array<{ kind: string; text?: string }> }>
): string {
  return history
    .filter((msg) => msg.role === "agent")
    .map((msg) => extractText(msg.parts))
    .filter(Boolean)
    .join("\n\n---\n\n");
}

/** Run a search function, returning [] on failure. */
async function searchSafe(
  fn: () => Promise<SearchResult[]>,
  label: string
): Promise<SearchResult[]> {
  try {
    return await fn();
  } catch (err) {
    console.warn(`${label} failed:`, err);
    return [];
  }
}

/**
 * The core research executor. Implements the A2A AgentExecutor interface.
 *
 * Research pipeline:
 * - New request: web search → wiki search → synthesize → input-required
 * - Steering feedback: targeted search → synthesize → input-required
 * - "compile final report": gather all findings → final synthesis → completed
 */
export class ResearchExecutor implements AgentExecutor {
  async execute(
    ctx: RequestContext,
    bus: ExecutionEventBus
  ): Promise<void> {
    const userText = extractText(ctx.userMessage.parts);

    try {
      if (ctx.task) {
        // Multi-turn follow-up — task already exists
        await this.handleFollowUp(ctx, bus, userText);
      } else {
        // New research request
        await this.handleNewResearch(ctx, bus, userText);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error("Research executor error:", msg);
      publishStatus(bus, ctx, "failed", `Research failed: ${msg}`, true);
      bus.finished();
    }
  }

  async cancelTask(
    _taskId: string,
    bus: ExecutionEventBus
  ): Promise<void> {
    bus.finished();
  }

  /**
   * Handle a new research request — run the full search pipeline.
   */
  private async handleNewResearch(
    ctx: RequestContext,
    bus: ExecutionEventBus,
    query: string
  ): Promise<void> {
    // Phase 1: Web search
    publishStatus(bus, ctx, "working", "Searching the web...", false);
    const webResults = await searchSafe(() => braveSearch(query), "Brave search");

    // Phase 2: Wiki search
    publishStatus(bus, ctx, "working", "Searching team wiki...", false);
    const wikiResults = await searchSafe(() => outlineSearch(query), "Outline search");

    // Check we have something to work with
    const allResults = [...webResults, ...wikiResults];
    if (allResults.length === 0) {
      publishStatus(
        bus,
        ctx,
        "failed",
        "No results found from any search source. Try rephrasing your query.",
        true
      );
      bus.finished();
      return;
    }

    // Phase 3: Synthesize
    publishStatus(bus, ctx, "working", "Synthesizing findings...", false);
    const interim = await synthesizeInterim(query, allResults);

    // Checkpoint — pause for steering
    publishStatus(bus, ctx, "input-required", interim, true);
    bus.finished();
  }

  /**
   * Handle a follow-up message — either compile the final report
   * or do another round of targeted research.
   */
  private async handleFollowUp(
    ctx: RequestContext,
    bus: ExecutionEventBus,
    userText: string
  ): Promise<void> {
    const isCompileRequest = userText.toLowerCase().includes("compile final report");

    if (isCompileRequest) {
      // Compile final report from all accumulated findings
      publishStatus(bus, ctx, "working", "Compiling final report...", false);

      const findings = gatherFindings(ctx.task!.history ?? []);

      // Recover the original query from the first user message in history
      const originalQuery =
        ctx.task!.history
          ?.find((m) => m.role === "user")
          ?.parts?.filter(
            (p: { kind: string; text?: string }) => p.kind === "text"
          )
          .map((p: { kind: string; text?: string }) => p.text ?? "")
          .join("\n") ?? userText;

      const report = await synthesizeFinal(originalQuery, findings);
      publishStatus(bus, ctx, "completed", report, true);
      bus.finished();
    } else {
      // Steering feedback — do targeted search with the feedback
      publishStatus(bus, ctx, "working", "Investigating further...", false);

      const webResults = await searchSafe(() => braveSearch(userText), "Brave search (steering)");
      const wikiResults = await searchSafe(() => outlineSearch(userText), "Outline search (steering)");
      const allResults = [...webResults, ...wikiResults];
      const previousFindings = gatherFindings(ctx.task!.history ?? []);

      publishStatus(bus, ctx, "working", "Synthesizing new findings...", false);
      const interim = await synthesizeInterim(userText, allResults, previousFindings);

      publishStatus(bus, ctx, "input-required", interim, true);
      bus.finished();
    }
  }
}
