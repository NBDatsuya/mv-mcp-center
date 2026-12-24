#!/usr/bin/env node
import { execFileSync } from 'node:child_process'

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
if (!Object.hasOwn(commands, action)) {
  console.error('Usage: mv-mcp-center start|stop|restart|status|open')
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
