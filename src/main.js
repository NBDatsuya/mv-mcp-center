import { copyFile, constants } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { gateway } from './gateway.js'
const file = fileURLToPath(new URL('../mv-mcp-center.local.json', import.meta.url))
try {
  await copyFile(
    new URL('../mv-mcp-center.example.json', import.meta.url),
    file,
    constants.COPYFILE_EXCL,
  )
} catch (e) {
  if (e.code !== 'EEXIST') throw e
}
const app = await gateway(file, Number(process.env.MV_MCP_CENTER_PORT || 3717))
console.log('Minimum Viable MCP Center', app.origin, app.catalog.list().length, 'tools')
for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, async () => {
    await app.close()
    process.exit(0)
  })
