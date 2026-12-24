# 1MCP source provenance

Copyright 2025 Zhipei Xu. [Apache License 2.0](LICENSE). Upstream [1mcp-app/agent v0.41.0](https://github.com/1mcp-app/agent/tree/34440c802872f5f8bc3d6cb05c78e2a382b8ef09), revision 34440c802872f5f8bc3d6cb05c78e2a382b8ef09. The files below and their adaptations are distributed under Apache-2.0. The MV-specific MITNC terms do not apply to this directory. index.ts is a local Apache-2.0 barrel. No root NOTICE file was present at this revision.

| Local file | Original | Changes in addition to provenance headers |
| --- | --- | --- |
| backendStdioSupervisor.ts | [src/core/server/backendStdioSupervisor.ts](https://github.com/1mcp-app/agent/blob/34440c802872f5f8bc3d6cb05c78e2a382b8ef09/src/core/server/backendStdioSupervisor.ts) | Replaced the upstream sanitizer dependency with a generic error. |
| configWatcher.ts | [src/config/configWatcher.ts](https://github.com/1mcp-app/agent/blob/34440c802872f5f8bc3d6cb05c78e2a382b8ef09/src/config/configWatcher.ts) | Injected debounce settings through the loader, removed logger calls and localized watchPath import. |
| watchPath.ts | [src/utils/watchPath.ts](https://github.com/1mcp-app/agent/blob/34440c802872f5f8bc3d6cb05c78e2a382b8ef09/src/utils/watchPath.ts) | Added attribution header. |
| tagQueryParser.ts | [src/domains/preset/parsers/tagQueryParser.ts](https://github.com/1mcp-app/agent/blob/34440c802872f5f8bc3d6cb05c78e2a382b8ef09/src/domains/preset/parsers/tagQueryParser.ts) | Used a local type-only import for TagQuery. |
| tagQueryEvaluator.ts | [src/domains/preset/parsers/tagQueryEvaluator.ts](https://github.com/1mcp-app/agent/blob/34440c802872f5f8bc3d6cb05c78e2a382b8ef09/src/domains/preset/parsers/tagQueryEvaluator.ts) | Used a local type-only import for TagQuery. |
| presetTypes.ts | [src/domains/preset/types/presetTypes.ts](https://github.com/1mcp-app/agent/blob/34440c802872f5f8bc3d6cb05c78e2a382b8ef09/src/domains/preset/types/presetTypes.ts) | Extracted only the TagQuery interface. |
| oauthAuthority.ts | [src/auth/oauthAuthority.ts](https://github.com/1mcp-app/agent/blob/34440c802872f5f8bc3d6cb05c78e2a382b8ef09/src/auth/oauthAuthority.ts) | Expanded the error constructor parameter property for Node 22 type stripping. Loaded on demand via loadOAuthAuthority. No gateway authentication is enabled. |
| oauthDiagnostics.ts | [src/auth/oauthDiagnostics.ts](https://github.com/1mcp-app/agent/blob/34440c802872f5f8bc3d6cb05c78e2a382b8ef09/src/auth/oauthDiagnostics.ts) | Replaced guidance for a private-network setting that this gateway does not support. |
| inspectPagination.ts | [src/core/capabilities/inspectPagination.ts](https://github.com/1mcp-app/agent/blob/34440c802872f5f8bc3d6cb05c78e2a382b8ef09/src/core/capabilities/inspectPagination.ts) | Included the 1–5000 limit check from the [inspect command](https://github.com/1mcp-app/agent/blob/34440c802872f5f8bc3d6cb05c78e2a382b8ef09/src/commands/inspect/inspect.ts#L187) and removed a CLI flag from the error message. |
| inspectSearch.ts | [src/core/capabilities/inspectSearch.ts](https://github.com/1mcp-app/agent/blob/34440c802872f5f8bc3d6cb05c78e2a382b8ef09/src/core/capabilities/inspectSearch.ts) | Exported the wildcard matcher and extracted the top-level argument counts using the SDK Tool type. MV supplies server selection, tool names, ordering and response fields. |

## Adapted tests outside this directory

The following adaptations retain the upstream copyright and [Apache-2.0 license](./LICENSE). Both use Node's test runner instead of Vitest.

- The two diagnostic tests marked in [authorization.test.js](../../test/authorization.test.js) adapt [oauthDiagnostics.test.ts](https://github.com/1mcp-app/agent/blob/34440c802872f5f8bc3d6cb05c78e2a382b8ef09/src/auth/oauthDiagnostics.test.ts). They use the local authority helper and check the revised guidance.
- [inspect-pagination.test.js](../../test/inspect-pagination.test.js) adapts [inspectPagination.test.ts](https://github.com/1mcp-app/agent/blob/34440c802872f5f8bc3d6cb05c78e2a382b8ef09/src/core/capabilities/inspectPagination.test.ts) with filtered inventories and page size boundary cases.
