import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Run a separate entry point without inheriting the live port or configuration. */
function run(script, cwd, config, args = [], launch = spawnSync) {
  return launch(process.execPath, [fileURLToPath(new URL(script, import.meta.url)), ...args], {
    cwd, encoding: 'utf8', timeout: 10000,
    env: { ...process.env, MV_MCP_CENTER_CONFIG: config, MV_MCP_CENTER_PORT: '0',
      MV_MCP_CENTER_STOP_FILE: join(cwd, 'stop.request') },
  })
}

test('external configuration resolves from outside the project and fails closed', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'mv runtime '))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const file = join(dir, 'fixture.json')
  const missing = run('../src/main.js', dir, file)
  assert.match(missing.stderr, /ENOENT/)
  await writeFile(file, JSON.stringify({ servers: {} }))
  const child = run('../src/main.js', dir, file, [], spawn)
  const closed = once(child, 'close')
  try {
    const [output] = await Promise.race([once(child.stdout, 'data'), closed])
    assert.match(String(output), /Minimum Viable MCP Center .* 0 tools/)
    await writeFile(join(dir, 'stop.request'), '')
    assert.deepEqual(await closed, [0, null])
  } finally {
    child.kill()
    await closed
  }
})

test('CLI rejects unknown actions before invoking PowerShell', () => {
  const result = run('../src/cli.js', tmpdir(), '', ['constructor'])
  assert.equal(result.status, 1)
  assert.match(result.stderr, /Usage:/)
})
