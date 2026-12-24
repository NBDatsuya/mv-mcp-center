// SPDX-License-Identifier: Apache-2.0
// Copyright 2025 Zhipei Xu.
// 1MCP v0.41.0 (34440c802872f5f8bc3d6cb05c78e2a382b8ef09), src/utils/watchPath.ts
// Modified by MV MCP Center: Added attribution header.
import fs from 'node:fs';

/** libuv's Windows watcher compares long event paths against the registered directory (libuv#5010). */
export function resolveWatchPath(target: string): string {
  // The JS realpath implementation can preserve 8.3 components; the native implementation expands them.
  return process.platform === 'win32' ? fs.realpathSync.native(target) : target;
}
