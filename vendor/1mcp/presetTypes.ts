// SPDX-License-Identifier: Apache-2.0
// Copyright 2025 Zhipei Xu.
// 1MCP v0.41.0 (34440c802872f5f8bc3d6cb05c78e2a382b8ef09), src/domains/preset/types/presetTypes.ts
// Modified by MV MCP Center: Extracted only the TagQuery interface.
export interface TagQuery {
  tag?: string;
  $or?: TagQuery[];
  $and?: TagQuery[];
  $not?: TagQuery;
  $in?: string[];
  [key: string]: unknown;
}
