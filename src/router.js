import { z } from 'zod'
import {
  createSearchMatcher,
  inspectArgumentCounts,
  InspectCursorError,
  paginateInspectTools,
} from '#one-mcp'
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv'

const server_name = z.string().regex(/^[a-z][a-z0-9-]{0,30}$/)
const schemas = {
  list_servers: z.strictObject({}),
  list_tools: z.strictObject({
    server_name,
    keyword: z.string().optional(),
    glob: z.boolean().optional(),
    summary: z.boolean().optional(),
    limit: z.number().int().min(1).max(5000).optional(),
    cursor: z.string().min(1).max(512).optional(),
  }),
  call_tool: z.strictObject({
    server_name,
    server_service: z.string().min(1).max(64),
    params: z.record(z.string(), z.unknown()).default({}),
  }),
}
const descriptions = {
  list_servers:
    'List current MCP servers with exact server_name, availability and tool counts. Use list_tools next.',
  list_tools:
    'List tools for one server. keyword searches names and descriptions. glob=true matches a whole name or description with * and ?. summary=true returns names and argument counts only. Set limit for paging, then repeat the query with nextCursor as cursor. Omit summary for schemas and annotations.',
  call_tool:
    'Invoke one tool using its exact server_name, unprefixed server_service and params from list_tools. May change or delete data. Never retry a failed write automatically.',
}
export const routerTools = Object.entries(schemas).map(([name, schema]) => ({
  name,
  description: descriptions[name],
  inputSchema: z.toJSONSchema(schema, { io: 'input', target: 'draft-7' }),
  annotations:
    name === 'call_tool'
      ? { readOnlyHint: false, destructiveHint: true }
      : { readOnlyHint: true },
}))
const validators = new WeakMap()
function result(data, isError = false) {
  return {
    isError,
    content: [{ type: 'text', text: JSON.stringify(data) }],
    structuredContent: data,
  }
}
export const exposureSchema = z.strictObject({
  mode: z.enum(['router', 'native', 'hybrid']),
  pins: z.array(z.string().max(64).regex(/^[a-z][a-z0-9-]{0,30}__[a-zA-Z0-9_.-]+$/))
    .transform((names) => new Set(names)),
})

const presetQuery = z.strictObject({ preset: server_name.optional() })
const hybridPins = z.string().regex(/^[a-zA-Z0-9_.-]+(,[a-zA-Z0-9_.-]+)*$/)

/** Validate Express parameters against the exact URL used to bind the session. */
export function exposure(path, query, pins) {
  // Preserve the single-argument API for callers outside Express.
  if (query === undefined) {
    const [pathname, search = ''] = path.split('?')
    query = Object.fromEntries(new URLSearchParams(search))
    if (pathname.startsWith('/mcp/hybrid/')) pins = pathname.split('/')[3]
  }
  const parsed = presetQuery.safeParse(query)
  if (!parsed.success) return
  const { preset } = parsed.data
  const suffix = preset ? '?preset=' + preset : ''
  if (path === '/mcp' + suffix) return { mode: 'global', ...parsed.data }
  if (path === '/mcp/router' + suffix) return { mode: 'router', ...parsed.data }
  if (path === '/mcp/hybrid/' + pins + suffix && hybridPins.safeParse(pins).success)
    return { mode: 'hybrid', pins: new Set(pins.split(',')), ...parsed.data }
}
export function route(catalog, specs, { name, arguments: args }) {
  if (!Object.hasOwn(schemas, name))
    return result({ error: 'UNKNOWN_TOOL' }, true)
  const parsed = schemas[name].safeParse(args ?? {})
  if (!parsed.success)
    return result(
      {
        error: 'INVALID_PARAMS',
        current_schema: routerTools.find((t) => t.name === name).inputSchema,
      },
      true,
    )
  if (name === 'list_servers') {
    return result({
      servers: Object.keys(specs).map((id) => {
        const entry = catalog.entries.get(id)
        return {
          server_name: id,
          description: specs[id].description ?? '',
          status: entry?.online ? 'online' : 'offline',
          tools: entry?.online ? entry.tools.length : 0,
        }
      }),
    })
  }
  const {
    server_name: id,
    server_service: method,
    params,
    keyword,
  } = parsed.data
  const entry = Object.hasOwn(specs, id) ? catalog.entries.get(id) : undefined
  if (!entry?.online)
    return result(
      {
        error: Object.hasOwn(specs, id) ? 'SERVER_OFFLINE' : 'UNKNOWN_SERVER',
        server_name: id,
      },
      true,
    )
  if (name === 'list_tools') {
    const { glob = false, summary = false, limit, cursor } = parsed.data
    if (cursor !== undefined && limit === undefined)
      return result({ error: 'INVALID_PARAMS', hint: 'Include limit when using cursor.' }, true)
    const text = keyword?.trim() ?? ''
    if (glob && (!text || text.length > 256))
      return result({ error: 'INVALID_PARAMS', hint: 'Use a glob keyword of 1–256 characters.' }, true)
    const matches = createSearchMatcher(text, glob)
    const tools = entry.tools
      .map(({ name, description, inputSchema, annotations }) => ({
        server_service: name.slice(id.length + 2),
        description,
        inputSchema,
        annotations,
      }))
      .filter((t) => glob
        ? matches(t.server_service) || (t.description != null && matches(t.description))
        : matches(t.server_service + ' ' + (t.description ?? '')))
    // Page full definitions so a schema change also invalidates summary cursors.
    let page = { tools }
    if (limit !== undefined) {
      try {
        page = paginateInspectTools(tools, {
          limit,
          cursor,
          scope: { server: id, keyword: text, glob, summary },
        })
      } catch (error) {
        if (!(error instanceof InspectCursorError)) throw error
        return result({ error: 'INVALID_CURSOR', hint: 'Repeat the query without cursor.' }, true)
      }
    }
    if (summary)
      page.tools = page.tools.map((tool) => ({
        server_service: tool.server_service,
        ...inspectArgumentCounts(tool),
      }))
    return result({ server_name: id, ...page })
  }
  const tool = entry.tools.find((t) => t.name === id + '__' + method)
  const target = { server_name: id, server_service: method }
  if (!tool)
    return result(
      { error: 'UNKNOWN_SERVICE', ...target, hint: 'Run list_tools again.' },
      true,
    )
  try {
    // Cache per definition, never across catalog replacements (even with identical $id).
    if (!validators.has(tool))
      validators.set(
        tool,
        new AjvJsonSchemaValidator().getValidator(tool.inputSchema),
      )
    const check = validators.get(tool)(params)
    if (!check.valid)
      return result(
        {
          error: 'INVALID_PARAMS',
          ...target,
          message: check.errorMessage,
          current_schema: tool.inputSchema,
        },
        true,
      )
  } catch {
    return result(
      {
        error: 'UNSUPPORTED_SCHEMA',
        ...target,
        current_schema: tool.inputSchema,
      },
      true,
    )
  }
  return catalog.call({ name: tool.name, arguments: params })
}
