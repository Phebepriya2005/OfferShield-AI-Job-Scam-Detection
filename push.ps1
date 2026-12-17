param(
    [Parameter(Mandatory = $true, Position = 0)]
    [string]$Message
)

$ErrorActionPreference = "Stop"
Set-Location -Path $PSScriptRoot

function Invoke-Git {
    & git @args
    if ($LASTEXITCODE -ne 0) {
        throw "git $($args -join ' ') failed (exit code $LASTEXITCODE)"
    }
}

Write-Host "Staging changes..." -ForegroundColor Cyan
Invoke-Git add -A

# Safety check: stop if a secrets file, local database or dependency folder is tracked
$blocked = @(
    git ls-files | Where-Object {
        $_ -match '(^|/)\.env$' -or
        $_ -match '\.sqlite3$' -or
        $_ -match '(^|/)(venv|node_modules)/'
    }
)
if ($blocked.Count -gt 0) {
    & git reset -q
    Write-Host "STOPPED. These files must not be pushed:" -ForegroundColor Red
    $blocked | ForEach-Object { Write-Host "  $_" -ForegroundColor Red }
    throw "Remove them from Git (check .gitignore) and run this script again."
}

& git diff --cached --quiet
if ($LASTEXITCODE -ne 0) {
    Write-Host "Committing..." -ForegroundColor Cyan
    Invoke-Git commit -m $Message
}
else {
    Write-Host "No new changes to commit." -ForegroundColor Yellow
}

Write-Host "Pushing to GitHub..." -ForegroundColor Cyan
Invoke-Git push

Write-Host "Done. Your changes are on GitHub." -ForegroundColor Green