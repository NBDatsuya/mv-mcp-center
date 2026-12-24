# CODEBASE_STATE.md

## 1. Directory Map

- src/ contains the gateway, catalog and process entry point.
- docs/readme/ contains English, Russian and Ijekavian Serbo-Croatian translations of the Chinese README.
- scripts/ deploys and uninstalls the Windows runtime. src/cli.js provides the global command.
- frontend/ contains the Vue management UI. public/ provides the fallback UI. examples/ contains the clock fixture.
- vendor/1mcp/ contains Apache-2.0 TypeScript modules exposed via #one-mcp and their provenance records.
- test/ contains integration tests. work/ and local configuration are ignored.

## 2. Tech Stack

Node.js 22.19+, ESM, Express 5.3.0, MCP SDK 1.32.2, Zod 4, HTML, CSS and browser JavaScript. The gateway and frontend share a pnpm 12.6.0 workspace. Use pnpm install --frozen-lockfile --ignore-scripts and pnpm test.

## 3. Architecture Overview

The process owns the catalog and serves HTTP on 127.0.0.1. MCP sessions share upstream connections. The browser can close while the process continues.

Express checks the host and origin before dispatching requests to separate MCP and management routers. The dashboard serves only the selected HTML entry point and its two assets. The MCP SDK handles streaming and session transport. Each session is bound to the original request URL, including any preset.

On Windows, `pnpm run deploy` uses PowerShell 7, the installed Node.js and cached production dependencies. It builds the Vue UI, installs the CLI globally with npm and starts a per-user login task. The runtime under `%LOCALAPPDATA%\mv-mcp-center\runtime` uses the original project configuration. The task runs without a time limit and retries failures at one-minute intervals. Use `mv-mcp-center start|stop|restart|status|open`.

## 4. Routes

| Route | Purpose |
| --- | --- |
| GET / | Local management page |
| GET /index.css and /app.js | Built Vue assets when frontend/dist/index.html exists at startup |
| GET /ui.css and /ui.js | Fallback assets when the Vue build is absent |
| GET /api/state | Service inventory, sessions, exposure mode and pins, and exposedCount for unfiltered /mcp |
| POST /api/exposure | Save mode (router, native or hybrid) and pins for all /mcp sessions |
| POST /api/reload/:id | Reload one entry from the local file |
| /mcp | Stateful Streamable HTTP sessions following the global mode, initially router |
| /mcp/router | Discover and call tools through list_servers, list_tools and call_tool |
| /mcp/hybrid/:pins | Router tools plus comma-separated pinned tools |

## 5. Components

The Vue UI lives under frontend/src/. The fallback uses public/index.html and public/ui.js.

## 6. Services

src/main.js handles startup and shutdown. src/gateway.js manages HTTP and MCP sessions. src/catalog.js connects stdio and HTTP backends.
src/router.js selects the exposure mode and dispatches router calls. All three modes support optional tag presets for discovery and calls. Presets do not enforce authorization.

Router and hybrid sessions share `list_tools`. It resolves the visible server before searching, then pages the filtered definitions before optionally reducing them to argument counts. The 1MCP helpers are exposed through `#one-mcp`. The native `tools/list` handler is independent.

The optional `glob` and `summary` flags default to false. With `limit` (1–5000), the response adds `totalTools`, `hasMore` and, when applicable, `nextCursor`. A continuation requires `limit` and `cursor`. A changed server, trimmed keyword, search mode, summary mode or matching inventory invalidates the cursor. Clients receiving `INVALID_CURSOR` restart without it.

## 7. Stores

The local JSON file persists registrations. Catalog, sessions and reload state are in memory.

The gateway saves mode and pins in `work/<config filename>.exposure.json` beside the configuration directory's other work files. The Vue settings page keeps theme and sidebar preferences in the browser.

## 8. Permissions

Loopback only, no authentication or per-client authorization. Local processes can call tools. Avoid private production workloads.

## 9. Types

Zod validates a servers record. Each value contains a URL or a command with optional args and cwd.

## 10. CSS Conventions

public/ui.css uses native CSS and a narrow viewport layout at 730px.

## 11. API Conventions

The browser requests a named reload with a same-origin POST and x-mv-mcp-center header. The response lists added, changed and removed tools.

JSON request bodies are limited to 512 KiB for exposure settings and 8 MiB for MCP POST requests. MCP GET and DELETE requests bypass JSON parsing.

## 12. State Management

The UI polls every five seconds. Successful swaps notify MCP clients. A failed reload retains the last working connection.

The exposure endpoint requires the same origin and header as reload. After an atomic save, existing /mcp sessions use the new mode for discovery and calls and receive a tool list change notification. Explicit router and hybrid URLs keep their own profiles.

## 13. Environment Variables

MV_MCP_CENTER_PORT overrides port 3717. The ignored mv-mcp-center.local.json is initialized from mv-mcp-center.example.json.

MV_MCP_CENTER_CONFIG selects an existing external file and disables example initialization. MV_MCP_CENTER_STOP_FILE lets the scheduled runtime receive a shutdown request from the CLI.
