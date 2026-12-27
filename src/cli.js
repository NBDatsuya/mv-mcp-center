#!/usr/bin/env node
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { writeFile, rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

/** Hand off one local service without accepting executable input over HTTP. */
async function register(id, command, ...args) {
  if (!id || !command) throw Error('Usage: mv-mcp-center register <id> <command> [args...]')
  const port = Number(process.env.MV_MCP_CENTER_PORT || 3717)
  const origin = 'http://127.0.0.1:' + port
  const ticket = randomUUID()
  const path = join(homedir(), '.mv-mcp-center-' + ticket + '.json')
  await writeFile(path, JSON.stringify({ id, command, args, cwd: process.cwd() }),
    { flag: 'wx', mode: 0o600 })
  try {
    const response = await fetch(origin + '/api/servers', {
      method: 'POST',
      redirect: 'error',
      headers: { origin, 'x-mv-mcp-center': 'local', 'content-type': 'application/json' },
      body: JSON.stringify({ ticket }),
    })
    if (!response.ok) throw Error('Registration failed (HTTP ' + response.status + ')')
    console.log('Registered', id)
  } finally {
    await rm(path, { force: true })
  }
}

const commands = {
  start: 'Start-ScheduledTask -TaskName mv-mcp-center',
  status: '(Get-ScheduledTask -TaskName mv-mcp-center).State.ToString()',
  open: 'Start-Process http://127.0.0.1:3717/',
}
commands.stop = `
  $marker = Join-Path $env:LOCALAPPDATA 'mv-mcp-center/stop.request'
  $deadline = (Get-Date).AddSeconds(35)
  try {
    New-Item -ItemType File -Path $marker -Force | Out-Null
    while ((Get-ScheduledTask -TaskName mv-mcp-center).State -eq 'Running') {
      if ((Get-Date) -gt $deadline) { throw 'Stop timed out' }
      Start-Sleep -Milliseconds 250
    }
    Stop-ScheduledTask -TaskName mv-mcp-center
  } finally {
    Remove-Item -LiteralPath $marker -ErrorAction SilentlyContinue
  }
`
commands.restart = commands.stop + commands.start

const action = process.argv[2] ?? 'status'
if (action === 'register') {
  try {
    await register(...process.argv.slice(3))
  } catch (error) {
    console.error(error.code ? 'Local registration failed' : error.message)
    process.exitCode = 1
  }
} else if (!Object.hasOwn(commands, action)) {
  console.error('Usage: mv-mcp-center start|stop|restart|status|open|register')
  process.exitCode = 1
} else {
  try {
    execFileSync('powershell.exe', [
      '-NoProfile', '-NonInteractive', '-Command',
      "$ErrorActionPreference = 'Stop'\n" + commands[action],
    ], { stdio: 'inherit', windowsHide: true })
  } catch {
    process.exitCode = 1
  }
}
