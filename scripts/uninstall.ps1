$ErrorActionPreference = 'Stop'
$name = 'mv-mcp-center'
$root = Join-Path $env:LOCALAPPDATA $name
$task = Get-ScheduledTask -TaskName $name -TaskPath '\' -ErrorAction SilentlyContinue
if ($task) {
    if ($task.Actions.WorkingDirectory -ne "$root\runtime") { throw 'Unexpected task owner' }
    node.exe "$root\cli\src\cli.js" stop
    if ($LASTEXITCODE) { throw 'Runtime shutdown failed' }
    Unregister-ScheduledTask -InputObject $task -Confirm:$false
}
npm.cmd uninstall --global --ignore-scripts $name
if ($LASTEXITCODE) { throw 'CLI uninstall failed' }
if (Test-Path -LiteralPath $root) {
    $target = (Resolve-Path -LiteralPath $root).Path
    if ($target -ne "$env:LOCALAPPDATA\mv-mcp-center" -or (Get-Item $target).LinkType) {
        throw 'Unexpected runtime path'
    }
    Remove-Item -LiteralPath $target -Force -Recurse
}
