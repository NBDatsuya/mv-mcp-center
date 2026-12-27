import { isDeepStrictEqual } from 'node:util'

/** Describe changed parameter names without copying schemas or their values into history. */
function parameters(before, after) {
  const { properties: prev = {}, required: oldKeys = [], ...oldRules } = before
  const { properties: next = {}, required: newKeys = [], ...newRules } = after
  const wasRequired = new Set(oldKeys)
  const required = new Set(newKeys)
  const keys = new Set([...Object.keys(prev), ...Object.keys(next), ...oldKeys, ...newKeys])
  const changes = []
  for (const name of keys) {
    const had = Object.hasOwn(prev, name)
    const has = Object.hasOwn(next, name)
    const change = !had && has ? 'added' : had && !has ? 'removed'
      : has && !isDeepStrictEqual(prev[name], next[name]) ? 'changed' : undefined
    if (change || wasRequired.has(name) !== required.has(name))
      changes.push({ name, change, required: required.has(name), wasRequired: wasRequired.has(name) })
  }
  return { changes, rulesChanged: !isDeepStrictEqual(oldRules, newRules) }
}

/** Preserve the public reload response and keep details only for the latest comparison. */
export function compareTools(previous, tools) {
  const prior = new Map(previous?.map((tool) => [tool.name, tool]))
  const added = [], changed = [], parameterChanges = {}
  for (const tool of tools) {
    const old = prior.get(tool.name)
    if (!old) added.push(tool.name)
    else if (!isDeepStrictEqual(old, tool)) {
      changed.push(tool.name)
      parameterChanges[tool.name] = parameters(old.inputSchema, tool.inputSchema)
    }
    prior.delete(tool.name)
  }
  return { delta: { added, changed, removed: [...prior.keys()] }, parameterChanges }
}
