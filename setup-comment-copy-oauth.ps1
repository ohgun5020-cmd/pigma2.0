# One-time Windows setup for the local, development-only Figma OAuth server.
# No app secrets in the command line, browser URL, console or repository.
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Security
Add-Type -AssemblyName System.Web
$dir = Join-Path $env:LOCALAPPDATA 'PIGMA\figma-oauth'
$file = Join-Path $dir 'piger-comments.dpapi'
if (Test-Path -LiteralPath $file) { throw "PIGER Comments is already configured for this Windows user." }
[void][System.IO.Directory]::CreateDirectory($dir)
$listener = [System.Net.HttpListener]::new()
$baseUrl = "http://127.0.0.1:$(Get-Random -Minimum 49152 -Maximum 65000)"
$setupUrl = "$baseUrl/$([guid]::NewGuid().ToString('N'))/"
$listener.Prefixes.Add($setupUrl)
$form = @'
<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="referrer" content="same-origin"><title>PIGER Comments setup</title>
<style>body{font:15px system-ui;margin:64px auto;width:min(90%,480px);color:#19314a}label,input,button{display:block;margin:10px 0}input,button{width:100%;padding:10px;border:1px solid #ccd6df;border-radius:8px;box-sizing:border-box}button{background:#2563eb;color:white;cursor:pointer}</style>
<h1>PIGER Comments</h1>
<p>One-time local setup. App credentials will be encrypted for your Windows account.</p>
<form method="post" autocomplete="off">
<label>Client ID<input name="client" autocomplete="off" spellcheck="false" required></label>
<label>Client secret<input name="secret" type="password" autocomplete="new-password" required></label>
<button type="submit">Save encrypted credentials</button>
</form></html>
'@
function Send-SetupResponse([System.Net.HttpListenerResponse]$Response, [int]$Code, [string]$Body) {
  $Response.StatusCode = $Code
  $Response.Headers['Cache-Control'] = 'no-store'
  $Response.Headers['Referrer-Policy'] = 'same-origin'
  $Response.Headers['Content-Security-Policy'] = "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
  $Response.ContentType = 'text/html; charset=utf-8'
  $bytes = [Text.Encoding]::UTF8.GetBytes($Body)
  $Response.ContentLength64 = $bytes.Length
  $Response.OutputStream.Write($bytes,0,$bytes.Length)
  $Response.Close()
}
try {
  $listener.Start()
  Write-Output $setupUrl
  $deadline = [DateTime]::UtcNow.AddMinutes(12)
  while ([DateTime]::UtcNow -lt $deadline) {
    $read = $listener.GetContextAsync()
    if (-not $read.Wait([TimeSpan]::FromMinutes(12))) { break }
    $context = $read.Result
    $request = $context.Request
    if (-not $request.IsLocal -or $request.Url.AbsoluteUri -cne $setupUrl) {
      Send-SetupResponse $context.Response 404 'Not found'
      continue
    }
    if ($request.HttpMethod -eq 'GET') {
      Send-SetupResponse $context.Response 200 $form
      continue
    }
    if ($request.HttpMethod -ne 'POST' -or $request.Headers['Origin'] -ne $baseUrl -or
        $request.ContentLength64 -le 0 -or $request.ContentLength64 -gt 8192 -or
        $request.ContentType -notlike 'application/x-www-form-urlencoded*') {
      Send-SetupResponse $context.Response 403 'Rejected. Use the original local setup page.'
      continue
    }
    $reader = [System.IO.StreamReader]::new($request.InputStream, [Text.Encoding]::UTF8)
    try { $params = [System.Web.HttpUtility]::ParseQueryString($reader.ReadToEnd()) }
    finally { $reader.Dispose() }
    $client = ([string]$params['client']).Trim()
    $secret = ([string]$params['secret']).Trim()
    if ($client -notmatch '^[A-Za-z0-9_-]{4,256}$' -or $secret -notmatch '^[!-~]{8,2048}$' -or $client -eq $secret) {
      Send-SetupResponse $context.Response 400 'Check the two app credentials and go back.'
      continue
    }
    $data = [Text.Encoding]::UTF8.GetBytes((@{ clientId = $client; clientSecret = $secret } | ConvertTo-Json -Compress))
    try {
      $encrypted = [Security.Cryptography.ProtectedData]::Protect($data, $null, [Security.Cryptography.DataProtectionScope]::CurrentUser)
      $stream = [IO.File]::Open($file, [IO.FileMode]::CreateNew)
      try { $stream.Write($encrypted,0,$encrypted.Length) }
      finally { $stream.Dispose() }
    } finally { [Array]::Clear($data,0,$data.Length) }
    Send-SetupResponse $context.Response 200 '<h1>Credentials encrypted for this Windows account.</h1><p>You may close this tab.</p>'
    Write-Output 'Saved encrypted app configuration.'
    break
  }
} finally { $listener.Close() }
