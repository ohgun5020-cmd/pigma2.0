# Starts the development OAuth server for the current Windows session.
$ErrorActionPreference = 'Stop'
try {
  $health = Invoke-RestMethod -Uri 'http://localhost:3847/health' -TimeoutSec 2
  if ($health.service -eq 'piger-comment-copy') {
    Write-Output 'PIGER Comments is already running.'
    return
  }
} catch {}
$file = Join-Path $env:LOCALAPPDATA 'PIGMA\figma-oauth\piger-comments.dpapi'
if (-not (Test-Path -LiteralPath $file)) { throw 'Run setup-comment-copy-oauth.ps1 first.' }
Add-Type -AssemblyName System.Security
$data = [Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($file), $null, [Security.Cryptography.DataProtectionScope]::CurrentUser)
try {
  $config = [Text.Encoding]::UTF8.GetString($data) | ConvertFrom-Json
  $previousId = $env:FIGMA_CLIENT_ID
  $previousSecret = $env:FIGMA_CLIENT_SECRET
  $env:FIGMA_CLIENT_ID = $config.clientId
  $env:FIGMA_CLIENT_SECRET = $config.clientSecret
  $server = Join-Path $PSScriptRoot 'comment-copy-oauth.js'
  $process = Start-Process -FilePath (Get-Command node.exe).Source -ArgumentList ('"' + $server + '"') -WindowStyle Hidden -PassThru
} finally {
  [Array]::Clear($data,0,$data.Length)
  $env:FIGMA_CLIENT_ID = $previousId
  $env:FIGMA_CLIENT_SECRET = $previousSecret
  $config = $null
}
Start-Sleep -Milliseconds 700
if ($process.HasExited) { throw 'The OAuth helper did not start. Check if port 3847 is already in use.' }
Write-Output ("PIGER Comments OAuth helper started. PID " + $process.Id)
