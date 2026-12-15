# Windows only: makes the local Postgres (.pgdata, port 5433) start when you log in.
# It puts a shortcut in your Startup folder that runs scripts/db-start.mjs in a minimised window.
# To undo it, delete "LifeLedger database.lnk" from the folder that opens with Win+R -> shell:startup
$startup = [Environment]::GetFolderPath('Startup')
$node = (Get-Command node -ErrorAction Stop).Source
$shell = New-Object -ComObject WScript.Shell
$link = $shell.CreateShortcut((Join-Path $startup 'LifeLedger database.lnk'))
$link.TargetPath = $node
$link.Arguments = '"' + (Join-Path $PSScriptRoot 'db-start.mjs') + '"'
$link.WorkingDirectory = Split-Path $PSScriptRoot
$link.WindowStyle = 7 # minimised
$link.Description = 'Starts the LifeLedger Postgres (port 5433) at log-in'
$link.Save()
Write-Output "Created $($link.FullName)"
