# CODEBASE_STATE.md

## 1. Directory Map

- src/ contains the gateway, service registry, catalog, tool comparison, router and process entry points.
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
| GET /api/state | Gateway version, service inventory, reload progress, active calls, sessions, exposure mode, pins and exposedCount for unfiltered /mcp |
| POST /api/servers | Register an HTTP URL or redeem a one-time CLI ticket, persist the definition and publish the service |
| DELETE /api/servers/:id | Remove the registration from disk and the catalog, allowing started calls to finish |
| POST /api/exposure | Save mode (router, native or hybrid) and pins for all /mcp sessions |
| POST /api/reload/:id | Reload one entry from the local file |
| /mcp | Stateful Streamable HTTP sessions following the global mode, initially router |
| /mcp/router | Discover and call tools through list_servers, list_tools and call_tool |
| /mcp/hybrid/:pins | Router tools plus comma-separated pinned tools |

## 5. Components

The Vue UI uses hash routes for service management (`/servers`), the grouped tool directory (`/tools`), client snippets (`/clients`), preferences (`/settings`) and runtime information (`/about`). The fallback uses public/index.html and public/ui.js.

ToolList shows top-level parameters, raw schemas and mode-aware call templates. Endpoint and CopyButton share clipboard feedback with client snippets, templates and the diagnostic summary. The summary includes only version, mode and counters. Updates are manual.

## 6. Services

src/main.js handles startup and shutdown. src/gateway.js manages HTTP and MCP sessions. src/catalog.js connects stdio and HTTP backends.
src/registry.js validates registrations and saves changes through a temporary file and rename. The CLI command `mv-mcp-center register <id> <command> [args...]` hands off a local stdio definition via a one-time ticket in the same user's home directory. src/tool-changes.js compares complete tools and reports top-level parameter differences.
src/router.js selects the exposure mode and dispatches router calls. All three modes support optional tag presets for discovery and calls. Presets do not enforce authorization.

Router and hybrid sessions share `list_tools`. It resolves the visible server before searching, then pages the filtered definitions before optionally reducing them to argument counts. The 1MCP helpers are exposed through `#one-mcp`. The native `tools/list` handler is independent.

The optional `glob` and `summary` flags default to false. With `limit` (1–5000), the response adds `totalTools`, `hasMore` and, when applicable, `nextCursor`. A continuation requires `limit` and `cursor`. A changed server, trimmed keyword, search mode, summary mode or matching inventory invalidates the cursor. Clients receiving `INVALID_CURSOR` restart without it.

## 7. Stores

The local JSON file persists registrations. Catalog, sessions and reload state are in memory. The Pinia gateway store tracks the last successful sync, the current operation and its target. Exposure drafts stay on the settings page until saved or discarded.

The gateway saves mode and pins in `work/<config filename>.exposure.json` beside the configuration directory's other work files. The Vue settings page keeps theme and sidebar preferences in the browser.

## 8. Permissions

Loopback only, no authentication or per-client authorization. Local processes can call tools and issue management writes. The browser accepts HTTP definitions only. Keep executable input out of management requests. Avoid private production workloads.

## 9. Types

Zod validates a servers record. Each value contains a URL or a command with optional args and cwd.

The dashboard Snapshot includes the gateway version and activeCalls, including retired connections. Service reports the optional upstream serverVersion, in-memory revision, updated time, calls, previousCalls, progress, delta and parameterChanges. Progress tracks the connection, discovery, publication and cleanup phases. The revision starts at one for each fresh registration or process start.

## 10. CSS Conventions

public/ui.css uses native CSS and a narrow viewport layout at 730px.
The Vue dashboard uses Tailwind and shadcn-vue. ScrollArea wraps the Reka UI viewport and ScrollBar. The viewport inherits the height limit of the enclosing area.

## 11. API Conventions

Management writes require the exact Origin and `x-mv-mcp-center: local`. Reload responses list added, changed and removed tools. Router input validation failures return `INVALID_PARAMS` with `current_schema` before forwarding. Callers supply corrected parameters explicitly.

JSON request bodies are limited to 512 KiB for exposure settings and registration and 8 MiB for MCP POST requests. MCP GET and DELETE requests bypass JSON parsing.

## 12. State Management

The Vue UI normally polls every five seconds. While connected, it polls every 750 ms during service operations, visible reload progress or outstanding calls on older connections. A sync failure marks the previous snapshot stale.

Reload validates the candidate across all pages before publication. A pre-publication failure retains the old connection. Once published, the new catalog serves subsequent calls while retired connections finish earlier calls. Cleanup cannot turn that publication into a timeout failure. Native and hybrid discovery can receive list-change notifications. Router clients can query the new definitions through the same three tools.

The exposure endpoint requires the same origin and header as reload. After an atomic save, existing /mcp sessions use the new mode for discovery and calls and receive a tool list change notification. Explicit router and hybrid URLs keep their own profiles.

## 13. Environment Variables

MV_MCP_CENTER_PORT overrides port 3717. The ignored mv-mcp-center.local.json is initialized from mv-mcp-center.example.json.

MV_MCP_CENTER_CONFIG selects an existing external file and disables example initialization. MV_MCP_CENTER_STOP_FILE lets the scheduled runtime receive a shutdown request from the CLI.
