$ErrorActionPreference = 'Stop'
$name = 'mv-mcp-center'
$project = Split-Path $PSScriptRoot
$homeDir = Join-Path $env:LOCALAPPDATA $name
$runtime = Join-Path $homeDir 'runtime'
$config = Join-Path $project 'mv-mcp-center.local.json'
$node = (Get-Command node.exe).Source
$user = [Security.Principal.WindowsIdentity]::GetCurrent().Name
$task = Get-ScheduledTask -TaskName $name -TaskPath '\' -ErrorAction SilentlyContinue
if ($task -and $task.Actions.WorkingDirectory -ne $runtime) { throw 'Task name already in use' }
if (!(Test-Path -LiteralPath $config)) { throw 'Missing local configuration' }

# Prepare a production install outside the development workspace.
$stage = Join-Path $homeDir ([guid]::NewGuid().ToString())
$cli = Join-Path $homeDir 'cli'
New-Item -ItemType Directory -Force -Path $stage,"$stage\frontend","$cli\src","$homeDir\logs" | Out-Null
Push-Location $project
try {
    pnpm.cmd run build
    if ($LASTEXITCODE) { throw 'Frontend build failed' }
    Copy-Item -Path src,vendor,examples,public,package.json,pnpm-lock.yaml,mv-mcp-center.example.json,LICENSE -Destination $stage -Recurse
    Copy-Item frontend\dist "$stage\frontend" -Recurse
    pnpm.cmd --dir $stage install --prod --offline --ignore-scripts --frozen-lockfile
    if ($LASTEXITCODE) { throw 'Runtime dependency installation failed' }
    & $node --input-type=module -e "await import(process.argv[1])" ([uri]"$stage\src\gateway.js").AbsoluteUri
    if ($LASTEXITCODE) { throw 'Runtime import failed' }

    # Only package the CLI, never the local configuration or workspace.
    Get-Content package.json -Raw | ConvertFrom-Json |
        Select-Object name,version,type,bin,private | ConvertTo-Json |
        Set-Content "$cli\package.json" -Encoding Ascii
    Copy-Item src\cli.js "$cli\src" -Force
    npm.cmd install --global --install-links --offline --ignore-scripts --no-audit --no-fund $cli
    if ($LASTEXITCODE) { throw 'CLI installation failed' }
} finally {
    Pop-Location
}

# Keep the console hidden while propagating node's exit status to Task Scheduler.
$launch = @'
$env:MV_MCP_CENTER_CONFIG = '{0}'
$env:MV_MCP_CENTER_PORT = '3717'
$env:MV_MCP_CENTER_STOP_FILE = Join-Path $env:LOCALAPPDATA 'mv-mcp-center/stop.request'
& '{1}' src/main.js
exit $LASTEXITCODE
'@ -f $config.Replace("'","''"), $node.Replace("'","''")
$encoded = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($launch))
$action = New-ScheduledTaskAction -Execute (Get-Command powershell.exe).Source -WorkingDirectory $runtime -Argument "-NoProfile -NonInteractive -WindowStyle Hidden -EncodedCommand $encoded"
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $user
$principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1)
if ($task) {
    & $node "$cli\src\cli.js" stop
    if ($LASTEXITCODE) { throw 'Runtime shutdown failed' }
}
if (Test-Path -LiteralPath $runtime) {
    $backup = Join-Path $homeDir ('previous-' + [guid]::NewGuid())
    Move-Item -LiteralPath $runtime -Destination $backup
}
Move-Item -LiteralPath $stage -Destination $runtime
Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Force | Out-Null
Start-ScheduledTask -TaskName $name
Write-Output 'Login task started. Check mv-mcp-center status.'
