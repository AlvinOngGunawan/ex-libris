# Ex Libris - tiny local server
# Serves the website and saves your journal to data\journal.json.
# Uses only what comes with Windows (PowerShell + .NET HttpListener).

$ErrorActionPreference = 'Stop'
$Port      = 8417
$Root      = $PSScriptRoot
$DataDir   = Join-Path $Root 'data'
$BackupDir = Join-Path $DataDir 'backups'
$Journal   = Join-Path $DataDir 'journal.json'
$KeepDays  = 7
$Url       = "http://localhost:$Port/"
$Utf8      = New-Object System.Text.UTF8Encoding($false)

$Mime = @{
  '.html' = 'text/html; charset=utf-8'
  '.css'  = 'text/css; charset=utf-8'
  '.js'   = 'text/javascript; charset=utf-8'
  '.json' = 'application/json; charset=utf-8'
  '.svg'  = 'image/svg+xml'
  '.png'  = 'image/png'
  '.jpg'  = 'image/jpeg'
  '.ico'  = 'image/x-icon'
  '.txt'  = 'text/plain; charset=utf-8'
}

New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null

function Send-Bytes($ctx, [int]$status, [string]$type, [byte[]]$bytes) {
  $res = $ctx.Response
  $res.StatusCode = $status
  $res.ContentType = $type
  $res.Headers['Cache-Control'] = 'no-store'
  $res.ContentLength64 = $bytes.Length
  if ($bytes.Length -gt 0) { $res.OutputStream.Write($bytes, 0, $bytes.Length) }
  $res.OutputStream.Close()
}

function Send-Text($ctx, [int]$status, [string]$type, [string]$text) {
  Send-Bytes $ctx $status $type ($Utf8.GetBytes($text))
}

function Save-Journal([string]$body) {
  # Safe write: write a temp file first, then swap it in.
  $tmp = "$Journal.tmp"
  [System.IO.File]::WriteAllText($tmp, $body, $Utf8)
  if (Test-Path $Journal) {
    try {
      [System.IO.File]::Replace($tmp, $Journal, [NullString]::Value)
    } catch {
      [System.IO.File]::Copy($tmp, $Journal, $true)
      Remove-Item $tmp -Force -ErrorAction SilentlyContinue
    }
  } else {
    [System.IO.File]::Move($tmp, $Journal)
  }
  # Daily snapshot (one file per day, keeps the newest $KeepDays days).
  $snap = Join-Path $BackupDir ('journal-' + (Get-Date -Format 'yyyy-MM-dd') + '.json')
  [System.IO.File]::WriteAllText($snap, $body, $Utf8)
  Get-ChildItem -Path $BackupDir -Filter 'journal-*.json' |
    Sort-Object Name -Descending |
    Select-Object -Skip $KeepDays |
    Remove-Item -Force -ErrorAction SilentlyContinue
}

function Test-OurServer {
  try {
    $r = Invoke-WebRequest -Uri ($Url + 'api/ping') -UseBasicParsing -TimeoutSec 2
    return ($r.Content -match 'reading-journal')
  } catch { return $false }
}

# ---- Start listening ----------------------------------------------------
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add($Url)
try {
  $listener.Start()
} catch {
  if (Test-OurServer) {
    Write-Host 'Ex Libris is already running. Opening it in your browser...'
    Start-Process $Url
    Start-Sleep -Seconds 2
    exit 0
  }
  Write-Host ''
  Write-Host "Could not start: port $Port is being used by another program." -ForegroundColor Red
  Write-Host 'Close that program (or restart your computer) and try again.'
  Write-Host ''
  exit 1
}

$Host.UI.RawUI.WindowTitle = 'Ex Libris'
Write-Host ''
Write-Host '  ==========================================' -ForegroundColor DarkRed
Write-Host '    Ex Libris is running'               -ForegroundColor Yellow
Write-Host "    Open: $Url"
Write-Host '    Your journal is saved in: data\journal.json'
Write-Host ''
Write-Host '    Close this window to stop the app.'
Write-Host '  ==========================================' -ForegroundColor DarkRed
Write-Host ''

Start-Process $Url

$rootFull = [System.IO.Path]::GetFullPath($Root).TrimEnd('\') + '\'
$dataFull = [System.IO.Path]::GetFullPath($DataDir).TrimEnd('\') + '\'

while ($listener.IsListening) {
  try {
    $ctx = $listener.GetContext()
  } catch { break }

  try {
    $req  = $ctx.Request
    $path = [System.Uri]::UnescapeDataString($req.Url.AbsolutePath)

    if ($path -eq '/api/ping') {
      Send-Text $ctx 200 'application/json; charset=utf-8' '{"app":"reading-journal"}'
    }
    elseif ($path -eq '/api/journal' -and $req.HttpMethod -eq 'GET') {
      if (Test-Path $Journal) {
        Send-Bytes $ctx 200 'application/json; charset=utf-8' ([System.IO.File]::ReadAllBytes($Journal))
      } else {
        Send-Text $ctx 404 'application/json; charset=utf-8' '{"error":"no journal yet"}'
      }
    }
    elseif ($path -eq '/api/journal' -and $req.HttpMethod -eq 'POST') {
      # Other websites can POST to localhost too: refuse any request not from our own page.
      $origin = $req.Headers['Origin']
      if ($origin -and $origin -ne "http://localhost:$Port") {
        Send-Text $ctx 403 'application/json; charset=utf-8' '{"error":"forbidden origin"}'
        continue
      }
      $reader = New-Object System.IO.StreamReader($req.InputStream, $Utf8)
      $body = $reader.ReadToEnd()
      $reader.Close()
      $trim = $body.Trim()
      if ($trim.StartsWith('{') -and $trim.EndsWith('}') -and $trim.Contains('"books"')) {
        Save-Journal $body
        Send-Text $ctx 200 'application/json; charset=utf-8' '{"ok":true}'
        Write-Host ('  Saved journal  ' + (Get-Date -Format 'HH:mm:ss')) -ForegroundColor DarkGray
      } else {
        Send-Text $ctx 400 'application/json; charset=utf-8' '{"error":"invalid journal"}'
      }
    }
    elseif ($req.HttpMethod -eq 'GET') {
      if ($path -eq '/') { $path = '/index.html' }
      $rel  = $path.TrimStart('/').Replace('/', [System.IO.Path]::DirectorySeparatorChar)
      $full = [System.IO.Path]::GetFullPath((Join-Path $Root $rel))
      $blocked = (-not $full.StartsWith($rootFull, [System.StringComparison]::OrdinalIgnoreCase)) -or
                 ($full.StartsWith($dataFull, [System.StringComparison]::OrdinalIgnoreCase))
      if (-not $blocked -and (Test-Path $full -PathType Leaf)) {
        $ext  = [System.IO.Path]::GetExtension($full).ToLower()
        $type = $Mime[$ext]
        if (-not $type) { $type = 'application/octet-stream' }
        Send-Bytes $ctx 200 $type ([System.IO.File]::ReadAllBytes($full))
      } else {
        Send-Text $ctx 404 'text/plain; charset=utf-8' 'Not found'
      }
    }
    else {
      Send-Text $ctx 405 'text/plain; charset=utf-8' 'Method not allowed'
    }
  } catch {
    Write-Host ('  Error: ' + $_.Exception.Message) -ForegroundColor Red
    try { Send-Text $ctx 500 'text/plain; charset=utf-8' 'Server error' } catch { }
  }
}
