param([string]$LiveKitExecutable = 'livekit-server.exe')
$ErrorActionPreference = 'Stop'
$livekit = (Get-Command $LiveKitExecutable -ErrorAction Stop).Source
$ip = (Get-NetIPConfiguration | Where-Object IPv4DefaultGateway | Select-Object -First 1).IPv4Address.IPAddress
if (!$ip -or $ip -notmatch '^\d+\.\d+\.\d+\.\d+$') { throw 'An active local IPv4 interface is needed for this relay test.' }
if (Get-NetTCPConnection -State Listen -LocalPort 37880 -ErrorAction SilentlyContinue) { throw 'Stop the existing test listener on port 37880.' }
$random = [Security.Cryptography.RandomNumberGenerator]::Create()
$bytes = New-Object byte[] 32
$random.GetBytes($bytes)
$random.Dispose()
$secret = [BitConverter]::ToString($bytes).Replace('-','').ToLowerInvariant()
$temporary = Join-Path ([IO.Path]::GetTempPath()) ('titanbyte-turn-' + [guid]::NewGuid() + '.yaml')
$media = $null
Push-Location (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
try {
  $template = Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot 'livekit.relay-test.yaml')
  [IO.File]::WriteAllText($temporary,$template.Replace('REPLACE_TEST_IPV4',$ip).Replace('REPLACE_TEST_SECRET',$secret),[Text.UTF8Encoding]::new($false))
  $media = Start-Process -FilePath $livekit -ArgumentList '--config',('"' + $temporary + '"') -PassThru -WindowStyle Hidden
  $ready = $false
  for ($i=0; $i -lt 20; $i++) {
    try {
      $ready = (Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:37880/' -TimeoutSec 1).StatusCode -eq 200
      if ($ready) { break }
    } catch { Start-Sleep -Milliseconds 250 }
  }
  if (!$ready) { throw 'The isolated relay SFU did not start.' }
  $env:MEET_TEST_LIVEKIT_URL = 'ws://127.0.0.1:37880'
  $env:MEET_TEST_LIVEKIT_KEY = 'relaycheck'
  $env:MEET_TEST_LIVEKIT_SECRET = $secret
  $env:MEET_TEST_FORCE_RELAY = '1'
  npm.cmd run test:meet
  if ($LASTEXITCODE -ne 0) { throw 'The forced relay test did not pass.' }
} finally {
  if ($media -and !$media.HasExited) { Stop-Process -Id $media.Id -ErrorAction SilentlyContinue }
  if (Test-Path -LiteralPath $temporary) { Remove-Item -LiteralPath $temporary }
  Remove-Item Env:MEET_TEST_LIVEKIT_URL, Env:MEET_TEST_LIVEKIT_KEY, Env:MEET_TEST_LIVEKIT_SECRET, Env:MEET_TEST_FORCE_RELAY -ErrorAction SilentlyContinue
  Pop-Location
}
