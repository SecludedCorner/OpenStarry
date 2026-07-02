# OpenStarry Agent Configurations

All configuration files are placed in this directory for easy management.

## Available Configurations

| File | Description | Plugins | Use Case |
|------|-------------|---------|----------|
| `basic-agent.json` | Minimal CLI agent | stdio, fs, guide | Basic CLI interaction with filesystem tools |
| `websocket-agent.json` | Headless WebSocket agent | fs, guide, transport-websocket | API/programmatic access, no CLI |
| `web-agent.json` | Browser-based agent | stdio, fs, guide, transport-websocket, web-ui | Web browser interaction with chat UI |
| `tui-agent.json` | Terminal dashboard agent | stdio, fs, guide, tui-dashboard | Rich terminal UI with layout panels |
| `mcp-agent.json` | MCP-enabled agent | stdio, fs, guide, mcp-server | Expose tools via Model Context Protocol |
| `full-agent.json` | All features enabled | stdio, fs, skill, guide, websocket, web-ui, devtools | Development and demo |
| `phase6-agent.json` | Phase 6 plugin demo (added 2026-06-11) | basic set + vasana-engine, mesh, api-runtime, provider-claude-cli | Provable activation path for the Phase 6 plugin-form deliveries; zero-API-key via claude CLI |
| **`daily.json`** ⭐ | **Daily driver** (assistant + coding + automation) | stdio, fs, exec-guard, search, workflow, core-commands, model-selector, claude-cli, guide | **Recommended day-to-day engine on your Claude subscription (claude-cli). Tools work via prompted tool-calling.** |
| `daily-local.json` | Daily driver, fully on-prem | same toolset, `provider-local-llama` (Ollama) | Same as `daily.json` but inference runs on a local Ollama model — no cloud, data stays on the machine |

## Daily Driver — quickstart ⭐

Your own Ten-Tenets agent engine for everyday use (assistant + coding + automation), on your
own Claude subscription — no API key, no cloud lock-in.

```bash
# 0. One-time: make sure the local claude CLI is logged in (uses your subscription).
claude auth status          # expect loggedIn: true
#   if not: claude auth login --claudeai   (authorize in the browser; auto-completes)

# 1. Build once (covers the workspace + sibling plugins).
pnpm build

# 2. Start your daily driver.
node apps/runner/dist/bin.js start --config configs/daily.json
#   continue your previous session:        ... start --config configs/daily.json --resume
#   fully on-prem (needs Ollama running):  ... start --config configs/daily-local.json
```

What it can do (the model calls these tools itself):
`fs.read/write/list/mkdir/delete` · `code.search` (grep) · `code.glob` · `exec.run`
(guarded shell: node/npm/git/… ) · `workflow:execute`/`workflow:status` (automation).
Commands: `/help` `/quit` `/reset` `/model` `/metrics` `/workflow <file.yaml>`.

Tune `configs/daily.json` freely — swap the model (`cognition.model`: sonnet/opus),
extend the `exec.run` allowlist (`standard-function-exec` config), or change the provider
plugin to go fully local (`provider-local-llama` for Ollama, `provider-lmstudio` for LM Studio).

> On-prem note: `daily-local.json` expects Ollama at `127.0.0.1:11434` with a tool-capable model
> pulled (e.g. `ollama pull qwen2.5-coder`). If a prior session set a bad host, reset it in the
> REPL with `/provider login ollama http://127.0.0.1:11434`.

## Usage (other configs)

```bash
# From the openstarry root directory:
node apps/runner/dist/bin.js --config ./configs/basic-agent.json

# With debug logging:
LOG_LEVEL=debug node apps/runner/dist/bin.js --config ./configs/web-agent.json
```

## Configuration Structure

```json
{
  "identity":     { "id", "name", "description", "version" },
  "cognition":    { "provider", "model", "temperature", "maxTokens", "maxToolRounds" },
  "capabilities": { "tools": [...], "allowedPaths": [...] },
  "policy":       { "maxConcurrentTools", "toolTimeout" },
  "memory":       { "slidingWindowSize" },
  "plugins":      [ { "name": "...", "config": { ... } } ],
  "guide":        "default-guide"
}
```

## Plugin Reference

| Plugin | Package | Config Keys |
|--------|---------|-------------|
| Gemini OAuth | `@openstarry-plugin/provider-gemini-oauth` | (none, uses OAuth flow) |
| Filesystem Tools | `@openstarry-plugin/standard-function-fs` | (none) |
| CLI I/O | `@openstarry-plugin/standard-function-stdio` | (none) |
| Skill Loader | `@openstarry-plugin/standard-function-skill` | `skillPath` |
| Character Guide | `@openstarry-plugin/guide-character-init` | (none) |
| WebSocket Transport | `@openstarry-plugin/transport-websocket` | `port`, `host`, `path`, `auth`, `healthCheck` |
| Web UI | `@openstarry-plugin/web-ui` | `port`, `host`, `websocketUrl`, `title` |
| TUI Dashboard | `@openstarry-plugin/tui-dashboard` | `theme`, `showToolCalls` |
| MCP Server | `@openstarry-plugin/mcp-server` | `transport` |
| DevTools | `@openstarry-plugin/devtools` | `enableSlashCommands`, `enableMetrics` |
| HTTP Static | `@openstarry-plugin/http-static` | `port`, `host`, `staticDir`, `indexFile` |
| Workflow Engine | `@openstarry-plugin/workflow-engine` | (see workflow-engine README) |

## WebSocket Auth Configuration

`transport-websocket` supports token-based authentication:

```json
{
  "name": "@openstarry-plugin/transport-websocket",
  "config": {
    "auth": {
      "enabled": true,
      "token": "your-secret-token",
      "allowedOrigins": ["http://localhost:8081"],
      "trustedProxies": ["127.0.0.1"]
    }
  }
}
```

- `token`: Static token for authentication (also reads `OPENSTARRY_WS_TOKEN` env var)
- `allowedOrigins`: CORS whitelist (`["*"]` to allow all)
- `trustedProxies`: IPs trusted for X-Forwarded-For header

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `LOG_LEVEL` | Log level: `debug`, `info`, `warn`, `error` | `info` |
| `LOG_FORMAT` | Output format: `text`, `json` | `text` |
| `OPENSTARRY_WS_TOKEN` | WebSocket auth token (fallback) | (none) |

## Quick Test Guide

### 1. Build first
```bash
cd /path/to/openstarry && pnpm build
cd /path/to/openstarry_plugin && pnpm build
```

### 2. Run tests (no LLM needed)
```bash
cd /path/to/openstarry && pnpm test          # 1132 tests
cd /path/to/openstarry && pnpm test:purity    # Microkernel purity check
```

### 3. Start an agent
```bash
# Basic CLI (needs Gemini OAuth)
node apps/runner/dist/bin.js --config ./configs/basic-agent.json

# Web UI (open http://localhost:8081 in browser)
node apps/runner/dist/bin.js --config ./configs/web-agent.json

# Daemon mode
node apps/runner/dist/bin.js daemon start --config ./configs/basic-agent.json
node apps/runner/dist/bin.js ps
node apps/runner/dist/bin.js attach
node apps/runner/dist/bin.js daemon stop
```

### 4. CLI Slash Commands (inside running agent)
| Command | Description |
|---------|-------------|
| `/help` | Show available commands |
| `/reset` | Reset conversation history |
| `/quit` | Exit the agent |
| `/provider login gemini` | Login to Gemini OAuth |
| `/provider status` | Show provider login status |
