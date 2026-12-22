param([switch]$OpenBrowser)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$local = Join-Path $root '.local'
$temp = Join-Path $local 'temp'
New-Item -ItemType Directory -Force $temp | Out-Null
$env:TEMP = $temp
$env:TMP = $temp
$env:npm_config_cache = Join-Path $root '.tools/npm-cache'
$node = (Get-Command node -ErrorAction Stop).Source
$url = 'http://127.0.0.1:5173/'
try {
  $response = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 2
  if ($response.Content -notmatch 'Case Clicker') { throw 'Port is occupied by another application.' }
} catch {
  if ($_.Exception.Message -like '*Port is occupied*') { throw }
  $server = Start-Process -FilePath $node -ArgumentList @('node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5173','--strictPort') -WorkingDirectory $root -WindowStyle Hidden -RedirectStandardOutput (Join-Path $local 'server.log') -RedirectStandardError (Join-Path $local 'server-error.log') -PassThru
  for ($i=0; $i -lt 40; $i++) {
    Start-Sleep -Milliseconds 250
    if ($server.HasExited) { throw "Server exited. See $local/server-error.log" }
    try { $response = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 1; break } catch {}
  }
  if (-not $response) { throw 'Server did not start.' }
}
Write-Output $url
if ($OpenBrowser) {
  $candidates = @(
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe'
  )
  $browser = $candidates | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
  if (-not $browser) { throw 'Chrome or Edge was not found.' }
  $profile = Join-Path $local 'browser'
  Start-Process -FilePath $browser -ArgumentList @("--user-data-dir=`"$profile`"","--disk-cache-dir=`"$local/browser-cache`"",'--no-first-run',$url)
}
