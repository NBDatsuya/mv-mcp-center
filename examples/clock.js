import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'

const server = new McpServer({ name: 'clock', version: '1.0.0' })
server.registerTool(
  'now',
  {
    description: '读取当前 UTC 时间',
    annotations: { readOnlyHint: true },
  },
  async () => ({ content: [{ type: 'text', text: new Date().toISOString() }] }),
)
server.registerTool(
  'format',
  {
    description: '将 ISO 时间转换为指定时区的当地时间',
    inputSchema: {
      iso: z.string(),
      timeZone: z.string().default('Asia/Shanghai'),
    },
    annotations: { readOnlyHint: true },
  },
  async ({ iso, timeZone }) => ({
    content: [
      {
        type: 'text',
        text: new Date(iso).toLocaleString('zh-CN', { timeZone }),
      },
    ],
  }),
)
await server.connect(new StdioServerTransport())
