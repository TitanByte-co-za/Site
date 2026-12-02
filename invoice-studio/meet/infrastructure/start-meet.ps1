param([string]$LiveKitExecutable = 'livekit-server.exe', [int]$Port = 8080)
$ErrorActionPreference = 'Stop'
$livekit = (Get-Command $LiveKitExecutable -ErrorAction Stop).Source
$studio = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
Push-Location $studio
$media = $null
try {
  npm.cmd run build:meet
  if ($LASTEXITCODE -ne 0) { throw 'The Meet browser bundle failed to build.' }
  $media = Start-Process -FilePath $livekit -ArgumentList '--dev','--bind','127.0.0.1','--node-ip','127.0.0.1' -PassThru -WindowStyle Hidden
  $env:PORT = [string]$Port
  $env:HOST = '127.0.0.1'
  $env:NODE_ENV = 'development'
  $env:MEET_PUBLIC_ORIGIN = "http://127.0.0.1:$Port"
  $env:MEET_LIVEKIT_URL = 'ws://127.0.0.1:7880'
  $env:MEET_LIVEKIT_INTERNAL = 'http://127.0.0.1:7880'
  $env:MEET_LIVEKIT_KEY = 'devkey'
  $env:MEET_LIVEKIT_SECRET = 'secret'
  Write-Host "Opening the Meet gateway on $env:MEET_PUBLIC_ORIGIN/meet/"
  node server.mjs
} finally {
  if ($media -and !$media.HasExited) { Stop-Process -Id $media.Id -ErrorAction SilentlyContinue }
  Pop-Location
}
