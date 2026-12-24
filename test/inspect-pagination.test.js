// SPDX-License-Identifier: Apache-2.0
// Copyright 2025 Zhipei Xu.
// Adapted from 1MCP v0.41.0 src/core/capabilities/inspectPagination.test.ts
// for node:test with local limit checks and filtered inventory fixtures.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadInspectPagination } from '#one-mcp'

const { paginateInspectTools, InspectCursorError } = await loadInspectPagination()
const tools = ['clock__now', 'clock__format', 'clock__zone']
const options = { limit: 2, scope: { server: 'clock', keyword: '' } }

test('inspection returns each tool once and stops at the last page', () => {
  const first = paginateInspectTools(tools, options)
  assert.equal(first.totalTools, 3)
  assert.equal(first.hasMore, true)
  const last = paginateInspectTools(tools, { ...options, cursor: first.nextCursor })
  assert.deepEqual([...first.tools, ...last.tools], tools)
  assert.equal(last.hasMore, false)
  assert.equal(last.nextCursor, undefined)
  assert.deepEqual(paginateInspectTools([], options).tools, [])
  assert.deepEqual(paginateInspectTools(tools, { ...options, all: true }).tools, tools)
})

test('inspection rejects malformed cursors and changes to the inventory or filter', () => {
  const cursor = paginateInspectTools(tools, options).nextCursor
  const next = { ...options, cursor }
  assert.throws(() => paginateInspectTools(tools, { ...next, cursor: 'invalid' }), InspectCursorError)
  assert.throws(() => paginateInspectTools([...tools, 'clock__date'], next), InspectCursorError)
  assert.throws(() => paginateInspectTools(tools, {
    ...next, scope: { ...options.scope, keyword: 'zone' },
  }), InspectCursorError)
})

test('standalone inspection enforces the upstream command limit', () => {
  for (const limit of [0, -1, 1.5, 5001, NaN]) {
    assert.throws(() => paginateInspectTools(tools, { ...options, limit }), RangeError)
  }
  for (const limit of [1, 5000]) {
    assert.equal(paginateInspectTools(tools, { ...options, limit }).tools.length, Math.min(limit, tools.length))
  }
})
