import { copyFile, constants } from 'node:fs/promises'
import { existsSync, watchFile } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { gateway } from './gateway.js'
const external = process.env.MV_MCP_CENTER_CONFIG
const file = external || fileURLToPath(new URL('../mv-mcp-center.local.json', import.meta.url))
if (!external) {
  try {
    await copyFile(
      new URL('../mv-mcp-center.example.json', import.meta.url),
      file,
      constants.COPYFILE_EXCL,
    )
  } catch (e) {
    if (e.code !== 'EEXIST') throw e
  }
}
const app = await gateway(file, Number(process.env.MV_MCP_CENTER_PORT || 3717))
console.log('Minimum Viable MCP Center', app.origin, app.catalog.list().length, 'tools')

/** Close upstream sessions before the scheduled task exits. */
async function shutdown() {
  await app.close()
  process.exit(0)
}

for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, shutdown)
const stopFile = process.env.MV_MCP_CENTER_STOP_FILE
if (stopFile) {
  watchFile(stopFile, { interval: 500 }, (current) => {
    if (current.nlink) void shutdown()
  })
  if (existsSync(stopFile)) await shutdown()
}
