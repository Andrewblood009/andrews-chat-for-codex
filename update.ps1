$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location -LiteralPath $repo

if (-not (Test-Path -LiteralPath (Join-Path $repo '.git'))) {
    throw "Dieses Verzeichnis ist kein Git-Repository."
}

git pull --ff-only
if ($LASTEXITCODE -ne 0) {
    throw "Update nicht durchgeführt. Prüfe lokale Änderungen oder löse den Git-Konflikt manuell."
}

Write-Host "Andrew's Chat for Codex wurde aktualisiert."
Write-Host 'Starte anschließend start.bat erneut.'
