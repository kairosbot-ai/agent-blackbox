# Agent Black Box 🔍

LLM API proxy for agent observability — captures full prompts, completions, and tool calls for OpenClaw agents.

## Problem

When you run an AI agent overnight, how do you know what it actually did? Current options:
- Trust the agent's summary (it could omit things)
- Parse raw logs (tedious, unstructured)
- Hope nothing went wrong

**Agent Black Box** provides a tamper-evident audit trail by proxying all LLM API calls.

## What It Captures

| Data | Description |
|------|-------------|
| **Full prompts** | Complete system prompts + user messages sent to the LLM |
| **Completions** | Full responses including reasoning/thinking blocks |
| **Tool calls** | Every tool the agent requested (web_fetch, exec, browser, etc.) |
| **Tool results** | What was returned to the agent |
| **Metadata** | Timestamps, token counts, latency, cost estimates |

## Architecture

```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│   OpenClaw      │────▶│  Agent Black    │────▶│   Anthropic/    │
│   Gateway       │◀────│     Box         │◀────│   OpenAI API    │
└─────────────────┘     └─────────────────┘     └─────────────────┘
                               │
                               ▼
                        ┌─────────────────┐
                        │  Append-only    │
                        │  Log Store      │
                        │  (SQLite/JSON)  │
                        └─────────────────┘
```

## Quick Start

```bash
# Install
npm install -g agent-blackbox

# Start proxy (defaults to port 8080)
agent-blackbox start

# Configure OpenClaw to use the proxy
# In your gateway config, set:
#   anthropic.baseUrl: http://localhost:8080/v1

# View logs
agent-blackbox logs --today
agent-blackbox logs --session <session-id>

# Launch dashboard
agent-blackbox dashboard
```

## Implementation Plan

### Phase 1: Core Proxy (MVP)
- [ ] HTTP proxy server (Node.js)
- [ ] Intercept requests to api.anthropic.com
- [ ] Log full request/response bodies
- [ ] Append-only SQLite storage
- [ ] JSON export for each session
- [ ] CLI for viewing logs

### Phase 2: Dashboard
- [ ] Web UI for browsing sessions
- [ ] Timeline view of tool calls
- [ ] Search/filter by date, session, tool type
- [ ] Token usage + cost tracking
- [ ] Diff view for similar requests

### Phase 3: OpenClaw Integration
- [ ] OpenClaw skill for easy setup
- [ ] Auto-configure via `openclaw configure`
- [ ] Real-time streaming to dashboard
- [ ] Alerting for anomalies

### Phase 4: Enterprise Features
- [ ] Multi-agent fleet support
- [ ] Role-based access control
- [ ] Compliance export formats
- [ ] Retention policies
- [ ] Anomaly detection

## Configuration

```yaml
# agent-blackbox.yaml
port: 8080
storage:
  type: sqlite
  path: ~/.agent-blackbox/logs.db
  
providers:
  anthropic:
    upstream: https://api.anthropic.com
  openai:
    upstream: https://api.openai.com

retention:
  days: 30
  
dashboard:
  port: 3000
```

## API

### Proxy Endpoints
- `POST /v1/messages` → Proxies to Anthropic Messages API
- `POST /v1/chat/completions` → Proxies to OpenAI Chat API

### Management Endpoints
- `GET /logs` → List logged sessions
- `GET /logs/:sessionId` → Get full session log
- `GET /stats` → Usage statistics
- `DELETE /logs/:sessionId` → Delete session (if allowed)

## Security

- All logs stored locally by default
- No data sent to external services
- Optional encryption at rest
- Append-only mode prevents tampering (can only add, not modify/delete)

## Why Not Just Use Helicone/Langfuse?

Those are great! Use them if they fit. Agent Black Box is for when you need:
- **100% local** — no data leaves your machine
- **Append-only** — tamper-evident audit trail
- **OpenClaw-native** — designed for the OpenClaw agent ecosystem
- **Self-hosted** — run it yourself, own your data

## License

MIT

## Contributing

PRs welcome! See [CONTRIBUTING.md](CONTRIBUTING.md).
