// SPDX-License-Identifier: Apache-2.0
// Copyright 2025 Zhipei Xu.
// 1MCP v0.41.0 (34440c802872f5f8bc3d6cb05c78e2a382b8ef09), src/core/capabilities/inspectPagination.ts
// Modified by MV MCP Center: include src/commands/inspect/inspect.ts limit validation
// and remove the CLI-only flag from the cursor error.
import { createHash } from 'node:crypto';

import { z } from 'zod';

const cursorSchema = z.object({
  version: z.literal(1),
  inventory: z.string(),
  offset: z.number().int().positive().safe(),
});

export class InspectCursorError extends Error {
  constructor() {
    super('Invalid or stale inspect cursor. Restart inspection without a cursor.');
  }
}

/** Page a freshly authorized, complete inventory; cursors never carry tool data. */
export function paginateInspectTools<T>(
  tools: T[],
  options: { limit: number; all?: boolean; cursor?: string; scope: unknown },
): { tools: T[]; totalTools: number; hasMore: boolean; nextCursor?: string } {
  if (!Number.isInteger(options.limit) || options.limit < 1 || options.limit > 5000) {
    throw new RangeError('Inspection limit must be an integer between 1 and 5000.');
  }
  const inventory = createHash('sha256')
    .update(JSON.stringify([options.scope, tools]))
    .digest('hex');
  let offset = 0;
  if (options.cursor !== undefined) {
    try {
      const cursor = cursorSchema.parse(JSON.parse(Buffer.from(options.cursor, 'base64url').toString('utf8')));
      if (cursor.inventory !== inventory || cursor.offset >= tools.length) throw new InspectCursorError();
      offset = cursor.offset;
    } catch {
      throw new InspectCursorError();
    }
  }
  const end = options.all ? tools.length : Math.min(offset + options.limit, tools.length);
  const hasMore = end < tools.length;
  return {
    tools: tools.slice(offset, end),
    totalTools: tools.length,
    hasMore,
    nextCursor: hasMore
      ? Buffer.from(JSON.stringify({ version: 1, inventory, offset: end })).toString('base64url')
      : undefined,
  };
}
