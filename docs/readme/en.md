# Minimum Viable MCP Center

[简体中文](../../README.md) · [English](./en.md) · [Русский](./ru.md) · [Srpskohrvatski](./sh.md)

> **Register once. Run one gateway. Use everywhere.**

## Contents

- [§0. Overview](#0-overview)
- [§1. Quick start](#1-quick-start)
  - [1.1 Requirements](#11-requirements)
  - [1.2 Start and verify locally](#12-start-and-verify-locally)
  - [1.3 Deploy and uninstall on Windows](#13-deploy-and-uninstall-on-windows)
  - [1.4 CLI commands](#14-cli-commands)
- [§2. Connect clients](#2-connect-clients)
  - [2.1 Shared endpoint](#21-shared-endpoint)
  - [2.2 Router, native and hybrid modes](#22-router-native-and-hybrid-modes)
  - [2.3 Pin tools and switch modes](#23-pin-tools-and-switch-modes)
- [§3. Configure and manage servers](#3-configure-and-manage-servers)
  - [3.1 Register a server](#31-register-a-server)
  - [3.2 Reload one server](#32-reload-one-server)
  - [3.3 Configuration watching and process recovery](#33-configuration-watching-and-process-recovery)
  - [3.4 Filter by tag](#34-filter-by-tag)
- [§4. Discover and call tools](#4-discover-and-call-tools)
  - [4.1 Router tools](#41-router-tools)
  - [4.2 Search, summaries and pagination](#42-search-summaries-and-pagination)
  - [4.3 Example tool calls](#43-example-tool-calls)
- [§5. Limits and security](#5-limits-and-security)
- [§6. Project structure and testing](#6-project-structure-and-testing)
- [§7. Next steps](#7-next-steps)
- [§8. Acknowledgements](#8-acknowledgements)
- [§9. License](#9-license)

## §0. Overview

**MV** in `mv-mcp-center` stands for the first two words of **Minimum Viable Product (MVP)**. Configure each MCP server once in the gateway, regardless of how many AI clients you use on the same computer.

For example, register `clock` locally and connect two clients to `http://127.0.0.1:3717/mcp`. They share one clock server. To change its startup arguments, edit the gateway configuration once and reload the server in the dashboard.

The gateway adapts TypeScript code from [1MCP v0.41.0](https://github.com/1mcp-app/agent/tree/34440c802872f5f8bc3d6cb05c78e2a382b8ef09) for process recovery, configuration watching and tag filtering. Thanks to Zhipei Xu and the 1MCP contributors. The [source inventory](../../vendor/1mcp/ORIGIN.md) lists the original paths and changes. These modules retain their [Apache-2.0 license](../../vendor/1mcp/LICENSE). MCP Router inspired the dashboard interactions.

The project runs independently on Node.js and the MCP SDK. You don't need to install 1MCP or MCP Router. This version supports MCP tools only.

## §1. Quick start

### 1.1 Requirements

Use Node.js 22.19 or later and pnpm 12.6.0. The gateway and Vue dashboard share one pnpm lockfile. Background deployment on Windows also requires PowerShell 7 and npm.

### 1.2 Start and verify locally

On Windows, double-click [start.cmd](../../start.cmd) and leave the window open. It installs dependencies as needed and builds the dashboard if the build is missing. You can also run these commands from the project root.

```powershell
pnpm.cmd install --frozen-lockfile --ignore-scripts
pnpm.cmd test
pnpm.cmd run build
pnpm.cmd start
```

On first launch, the gateway copies the [sample configuration](../../mv-mcp-center.example.json) to `mv-mcp-center.local.json` unless that file already exists. Open the [dashboard](http://127.0.0.1:3717/) and check that `clock` is online with two tools, `now` and `format`. After connecting a client, try the calls in [§4.3](#43-example-tool-calls).

For manual launches, set `MV_MCP_CENTER_PORT` to override port `3717` or `MV_MCP_CENTER_CONFIG` to use an existing configuration file and skip copying the sample. Closing the browser leaves the gateway running. Press Ctrl+C in the terminal to stop it.

### 1.3 Deploy and uninstall on Windows

After the first local run, stop the foreground gateway to free port `3717`. Run this command from the project root for both installation and updates.

```powershell
pnpm.cmd run deploy
```

The [deployment script](../../scripts/deploy.ps1) builds the dashboard, installs production dependencies offline from the pnpm cache, places the runtime in `%LOCALAPPDATA%\mv-mcp-center\runtime` and installs the CLI globally via npm. It starts a scheduled task for the current user immediately and at each subsequent sign-in.

The task uses port `3717` and reads `mv-mcp-center.local.json` from the original project. Keep that directory and any files referenced by the configuration. If you move the project, deploy again from its new location.

To uninstall, run the following command from the project root. It stops and unregisters the task, uninstalls the global CLI and deletes the runtime and logs. It keeps the original project and local configuration.

```powershell
pwsh.exe -NoProfile -File .\scripts\uninstall.ps1
```

### 1.4 CLI commands

| Command after deployment | Action |
| --- | --- |
| `mv-mcp-center status` | Show scheduled task status. This is the default if you omit the subcommand. |
| `mv-mcp-center start` | Start the background gateway |
| `mv-mcp-center stop` | Stop the background gateway |
| `mv-mcp-center restart` | Restart the background gateway |
| `mv-mcp-center open` | Open the dashboard |

## §2. Connect clients

### 2.1 Shared endpoint

Add `http://127.0.0.1:3717/mcp` as a server in any MCP client that supports Streamable HTTP. Clients using this URL have separate sessions and share upstream connections. Open the root path `/` in a browser for the dashboard.

### 2.2 Router, native and hybrid modes

In Settings (设置), choose the global tool exposure mode. This example assumes only `clock` is online.

| Mode | Tools listed directly in the client |
| --- | --- |
| Router `router` (default) | `list_servers`, `list_tools`, `call_tool` |
| Native `native` | All available tools, here `clock__now` and `clock__format` |
| Hybrid `hybrid` | The three router tools plus selected tools such as `clock__now` |

### 2.3 Pin tools and switch modes

In hybrid mode, select tools to call directly. All others remain available through `call_tool`. Clear the selection to show only the three router tools.

The gateway saves the mode and selection across restarts. Changes affect all clients using `/mcp`, including active sessions. Reconnect if the tool list doesn't refresh.

To keep a client independent of the global settings, use one of these paths.

- `/mcp/router` always uses router mode.
- `/mcp/hybrid/clock__now,clock__format` always uses hybrid mode. Separate the full names of pinned tools with commas.

## §3. Configure and manage servers

### 3.1 Register a server

Add trusted servers under `servers` in `mv-mcp-center.local.json`. Relative paths resolve from the configuration directory. Save the file, click Register server (注册服务), enter the new name and click Read and register (读取并注册). Restarting reloads all entries. With configuration watching disabled by default, removing an entry requires a restart.

```json
{
  "servers": {
    "clock": {"command": "node", "args": ["examples/clock.js"]},
    "local": {"url": "http://127.0.0.1:8080/mcp"}
  }
}
```

Supply your own upstream for `local`. The stdio transport supports `command`, `args` and `cwd`. Start HTTP servers separately. Never point the gateway at itself or connect two gateways offering the same write tools to a single working session.

### 3.2 Reload one server

Click Reload (重载) to open a candidate connection. The gateway reads every page of tool definitions and compares additions, removals and changes. It switches only after validation and lets calls on the old connection finish. On failure it keeps the old connection. Clients can receive `notifications/tools/list_changed`. Clients that cache old parameters may need to reconnect.

Only reload services that allow concurrent instances. Exclusive access to a port, device or database may prevent a second instance from starting. HTTP reload reconnects and rediscovers tools without restarting the external process. The gateway never automatically retries writes.

### 3.3 Configuration watching and process recovery

The [sample configuration](../../mv-mcp-center.example.json) illustrates both options.

- Set `watchConfig` to `true` at the top level before startup to add, replace or remove servers on save. If parsing fails, the previous configuration stays active. If one replacement fails, its old connection stays open while other servers can update. Enable this only for trusted files. Changing a startup command can execute it locally.
- The stdio option `restartOnExit` defaults to off. The `clock` sample enables it. If a connected process exits unexpectedly, the gateway attempts to restart it up to `maxRestarts` times. The first delay is `restartDelay` milliseconds and increases after consecutive failures. Interrupted calls are never retried automatically.

### 3.4 Filter by tag

Combine server `tags` with top-level `presets`. In the sample, `/mcp/router?preset=demo` allows discovery and calls only for servers tagged both `local` and `readonly`. Native and hybrid modes accept the same parameter. Clients can connect without a filter, so tags cannot enforce authorization.

## §4. Discover and call tools

### 4.1 Router tools

In router or hybrid mode, follow these steps.

1. Call `list_servers` with `{}` for server names, availability and tool counts.
2. Call `list_tools` with `{"server_name":"clock"}` for all visible tool definitions on that server.
3. Call `call_tool` with the returned `server_service` and corresponding arguments.

### 4.2 Search, summaries and pagination

For a quick inventory, pass these arguments to `list_tools`.

```json
{"server_name":"clock","summary":true,"limit":1}
```

The sample has two tools. Page one contains one item and `totalTools` is 2. If `hasMore` is true, repeat the query with the same arguments and pass `nextCursor` as `cursor`. On `INVALID_CURSOR`, omit the cursor and restart from page one. The page size `limit` must be an integer from 1 to 5000 and is required with a cursor.

| Goal | Arguments in addition to `server_name` |
| --- | --- |
| Name or description contains `iso`, ignoring case | `"keyword":"iso"` |
| Name or description starts with `for` | `"keyword":"for*","glob":true` |
| Only names and counts of required and optional arguments | `"summary":true` |
| Full parameter definitions for `format` | `"keyword":"format"`, omit `summary` |

A glob matches the entire name or description. After trimming, patterns must span 1 to 256 UTF-16 code units. `*` matches any number of characters and `?` matches one. Summary counts `requiredArgs` and `optionalArgs` cover top-level fields only. These options apply only to `list_tools`. Native `tools/list` is unchanged.

### 4.3 Example tool calls

Pass the following arguments to `call_tool` to get the current UTC time.

```json
{"server_name":"clock","server_service":"now","params":{}}
```

To convert a timestamp to Shanghai local time, use `format` on the same server.

```json
{
  "server_name": "clock",
  "server_service": "format",
  "params": {"iso": "2026-01-01T00:00:00Z", "timeZone": "Asia/Shanghai"}
}
```

Use the original name `format` for `server_service`. In native mode, or with this tool pinned in hybrid mode, call `clock__format` directly with just the contents of `params`.

## §5. Limits and security

The gateway listens only on loopback. It has no accounts, per-app authorization or secret storage. Other local programs can call tools, read definitions and request reloads. Do not forward the port or connect private databases, irreversible write tools or production credentials. Clients share upstream connections without user isolation. By default, stdio child processes inherit only environment variables allowed by the SDK.

Full tool names combine the server name, two underscores and the tool name, up to 64 characters total. Before migrating, check existing 1MCP names and project prompts. Sessions do not persist and HTTP upstreams do not recover automatically.

## §6. Project structure and testing

- `src/main.js` starts and stops the gateway. `src/cli.js` provides the Windows background commands.
- `src/catalog.js` manages upstream connections, naming, forwarding and reloads.
- `src/gateway.js` handles HTTP sessions and dashboard endpoints.
- `src/router.js` parses endpoint paths, discovers tools, validates arguments and routes calls.
- `frontend/` contains the Vue dashboard. The gateway serves `public/` if the build is missing.
- `test/gateway.test.js` covers concurrent clients, fallback on failure, definition changes, HTTP upstreams and cross-origin restrictions.

Run `pnpm test` from the project root. After editing the Vue dashboard, run `pnpm run build` and restart the gateway. Redeploy background installations to pick up updated code.

## §7. Next steps

See the [roadmap](../../ROADMAP.md) for authorization, session recovery, resources and prompts, configuration migration and release plans.

## §8. Acknowledgements

NBDatsuya integrated and adapted the tools. Thanks to the authors and contributors of the following projects.

- [1MCP](https://github.com/1mcp-app/agent) also supplies tool search, argument counting and pagination for `list_tools`. OAuth authorization context and error diagnostics have passed isolated tests only and remain outside the gateway.
- [MCP Router](https://github.com/mcp-router/mcp-router) inspired the dashboard layout and interactions. [MCP Router license](https://github.com/mcp-router/mcp-router/blob/main/LICENSE.md)
- [shadcn-vue](https://github.com/unovue/shadcn-vue) provides the Button, ScrollArea and ScrollBar components. [MIT license](https://github.com/unovue/shadcn-vue/blob/dev/LICENSE)

## §9. License

The integration code is licensed under MITNC-1.0 as described in [LICENSE](../../LICENSE). Upstream code and assets retain their original licenses. The additional MITNC-1.0 restrictions do not apply to them.

- The 1MCP port, adaptations and test code identified in the [inventory](../../vendor/1mcp/ORIGIN.md) are covered by [Apache-2.0](../../vendor/1mcp/LICENSE).
- Upstream code in shadcn-vue components uses the [MIT license](../../LICENSE).
- The Inter Project Authors provide Inter under the [SIL Open Font License 1.1](../../frontend/public/fonts/Inter-LICENSE.txt).
