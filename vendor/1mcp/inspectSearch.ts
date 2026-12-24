// SPDX-License-Identifier: Apache-2.0
// Copyright 2025 Zhipei Xu.
// 1MCP v0.41.0 (34440c802872f5f8bc3d6cb05c78e2a382b8ef09), src/core/capabilities/inspectSearch.ts
// Modified by MV MCP Center: extract the matcher and argument counts.
// MV supplies the filtered inventory, route names and output shape.
import type { Tool } from '@modelcontextprotocol/sdk/types.js';

export function inspectArgumentCounts(tool: Pick<Tool, 'inputSchema'>) {
  const properties = Object.keys(tool.inputSchema.properties ?? {});
  const required = new Set(tool.inputSchema.required ?? []);
  return {
    requiredArgs: properties.filter((key) => required.has(key)).length,
    optionalArgs: properties.filter((key) => !required.has(key)).length,
  };
}

/** A wildcard scanner avoids regex backtracking on untrusted search patterns. */
export function createSearchMatcher(query: string, glob: boolean): (value: string) => boolean {
  const pattern = Array.from(query.toLowerCase());
  if (!glob) return (value) => value.toLowerCase().includes(query.toLowerCase());
  return (value) => {
    const characters = Array.from(value.toLowerCase());
    let patternIndex = 0;
    let valueIndex = 0;
    let starIndex = -1;
    let restartIndex = 0;
    while (valueIndex < characters.length) {
      if (pattern[patternIndex] === '*') {
        starIndex = patternIndex++;
        restartIndex = valueIndex;
      } else if (pattern[patternIndex] === '?' || pattern[patternIndex] === characters[valueIndex]) {
        patternIndex++;
        valueIndex++;
      } else if (starIndex >= 0) {
        patternIndex = starIndex + 1;
        valueIndex = ++restartIndex;
      } else {
        return false;
      }
    }
    while (pattern[patternIndex] === '*') patternIndex++;
    return patternIndex === pattern.length;
  };
}
