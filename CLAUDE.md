# research-agent

A2A research agent that searches the web (Brave) and team wiki (Outline), synthesizes findings via Claude, and returns structured reports. Designed to be called by Gremlin via Google's Agent2Agent protocol.

## Build & Run

```bash
npm run dev          # Development with tsx watch
npm run build        # TypeScript compile
npm run start        # Run compiled JS
npm run typecheck    # tsc --noEmit
```

## Architecture

Implements the A2A server protocol using `@a2a-js/sdk`:

```
Client (Gremlin) → sendMessageStream (JSON-RPC over SSE)
                         ↓
                   ResearchExecutor.execute()
                         ├── Brave Search API (web)
                         ├── Outline API (wiki, optional)
                         └── Claude Sonnet (synthesis)
                         ↓
                   SSE events streamed back:
                     working → working → input-required
                         ↓
                   Client sends steering feedback
                         ↓
                   ResearchExecutor continues
                     working → completed (final report)
```

- `src/index.ts` — Express server + A2A SDK wiring
- `src/agent-card.ts` — Agent card definition (self-describing manifest)
- `src/executor.ts` — AgentExecutor implementation (core research pipeline)
- `src/synthesis.ts` — Claude-based synthesis of search results
- `src/search/` — Search clients (Brave, Outline)

## Environment Variables

See `.env.example`. ANTHROPIC_API_KEY and BRAVE_API_KEY are required. Outline vars are optional (enables wiki search when present).

## A2A Protocol

- Agent card: `GET /.well-known/agent-card.json`
- JSON-RPC: `POST /` (sendMessage, sendMessageStream)
- Protocol version: 0.3.0
- Streaming: enabled (SSE)

## Testing with Gremlin

1. Start this agent: `npm run dev` (runs on port 4100)
2. Start Gremlin: `RESEARCH_AGENT_URL=http://localhost:4100 npm run dev`
3. Ask a research question in Telegram
