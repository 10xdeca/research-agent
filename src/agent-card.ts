import type { AgentCard } from "@a2a-js/sdk";

/**
 * Build the agent card — the self-describing manifest that tells
 * A2A clients what this agent can do and where to reach it.
 */
export function buildAgentCard(port: number): AgentCard {
  return {
    name: "Research Agent",
    description:
      "Searches the web and team knowledge base, synthesizes findings " +
      "into structured reports via Claude. Supports multi-turn steering " +
      "for deeper investigation.",
    version: "0.1.0",
    protocolVersion: "0.3.0",
    url: `http://localhost:${port}/`,
    capabilities: {
      streaming: true,
      pushNotifications: false,
      stateTransitionHistory: false,
    },
    defaultInputModes: ["text/plain"],
    defaultOutputModes: ["text/plain"],
    skills: [
      {
        id: "research",
        name: "Web & Wiki Research",
        description:
          "Search the web (Brave) and team wiki (Outline), synthesize " +
          "findings into a structured report. Supports iterative steering " +
          "for deeper investigation.",
        tags: ["research", "search", "synthesis"],
        examples: [
          "Research the latest developments in the A2A protocol",
          "What does our wiki say about deployment procedures?",
          "Find information about TypeScript module resolution strategies",
        ],
      },
    ],
  };
}
