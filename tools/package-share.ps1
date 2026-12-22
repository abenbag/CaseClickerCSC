$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$dist = Join-Path $root 'dist'
$work = Join-Path $root '.tools/share'
$release = Join-Path $root 'release'
$temp = Join-Path $root '.tools/temp'
if (-not (Test-Path (Join-Path $dist 'index.html'))) { throw 'Run npm run build first.' }
New-Item -ItemType Directory -Force $work, $release, $temp | Out-Null
$env:TEMP = $temp
$env:TMP = $temp
$compiler = Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
if (-not (Test-Path $compiler)) { $compiler = Join-Path $env:WINDIR 'Microsoft.NET/Framework/v4.0.30319/csc.exe' }
if (-not (Test-Path $compiler)) { throw '.NET Framework C# compiler not found.' }
$source = Join-Path $PSScriptRoot 'share/CaseClickerServer.cs'
$exe = Join-Path $work 'CaseClicker.exe'
& $compiler /nologo /optimize+ /target:exe "/out:$exe" $source
if ($LASTEXITCODE -ne 0) { throw 'Compilation failed.' }
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zipPath = Join-Path $release 'CaseClicker-0.1.0-Windows.zip'
$file = [IO.File]::Open($zipPath, [IO.FileMode]::Create)
try {
  $zip = New-Object IO.Compression.ZipArchive($file, [IO.Compression.ZipArchiveMode]::Create, $true)
  try {
    foreach ($item in Get-ChildItem -LiteralPath $dist -File -Recurse) {
      $relative = $item.FullName.Substring($dist.Length + 1).Replace('\', '/')
      [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $item.FullName, "site/$relative", [IO.Compression.CompressionLevel]::Optimal) | Out-Null
    }
    foreach ($pair in @(@($exe, 'CaseClicker.exe'), @($source, 'CaseClickerServer.cs'), @((Join-Path $PSScriptRoot 'share/README.txt'), 'README.txt'))) {
      [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $pair[0], $pair[1]) | Out-Null
    }
  } finally { $zip.Dispose() }
} finally { $file.Dispose() }
Write-Output $zipPath
