import "dotenv/config";
import express from "express";
import { DefaultRequestHandler, InMemoryTaskStore } from "@a2a-js/sdk/server";
import {
  agentCardHandler,
  jsonRpcHandler,
  UserBuilder,
} from "@a2a-js/sdk/server/express";
import { buildAgentCard } from "./agent-card.js";
import { ResearchExecutor } from "./executor.js";

const port = parseInt(process.env.PORT ?? "4100", 10);

// Build the A2A stack
const agentCard = buildAgentCard(port);
const executor = new ResearchExecutor();
const requestHandler = new DefaultRequestHandler(
  agentCard,
  new InMemoryTaskStore(),
  executor
);

// Express app with A2A middleware
const app = express();

// Agent card discovery endpoint
app.use(
  "/.well-known/agent-card.json",
  agentCardHandler({ agentCardProvider: requestHandler })
);

// JSON-RPC endpoint (sendMessage, sendMessageStream, etc.)
app.use(
  "/",
  jsonRpcHandler({
    requestHandler,
    userBuilder: UserBuilder.noAuthentication,
  })
);

app.listen(port, () => {
  console.log(`Research agent listening on http://localhost:${port}`);
  console.log(`Agent card: http://localhost:${port}/.well-known/agent-card.json`);

  // Log enabled search sources
  const sources = ["Brave Search"];
  if (process.env.OUTLINE_API_KEY && process.env.OUTLINE_BASE_URL) {
    sources.push("Outline Wiki");
  }
  console.log(`Search sources: ${sources.join(", ")}`);
});
