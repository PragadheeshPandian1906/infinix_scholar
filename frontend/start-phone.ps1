param(
  [switch]$UpdateOnly,
  [switch]$Tunnel
)

$ErrorActionPreference = 'Stop'

$frontendDirectory = $PSScriptRoot
$projectRoot = Split-Path -Parent $frontendDirectory
$backendEnvPath = Join-Path $projectRoot 'backend\.env'
$frontendEnvPath = Join-Path $frontendDirectory '.env'
$backendPort = 5000

if (Test-Path -LiteralPath $backendEnvPath) {
  $portLine = Get-Content -LiteralPath $backendEnvPath |
    Where-Object { $_ -match '^\s*PORT\s*=\s*(\d+)\s*$' } |
    Select-Object -First 1
  if ($portLine -match '^\s*PORT\s*=\s*(\d+)\s*$') {
    $backendPort = [int]$matches[1]
  }
}

if ($backendPort -lt 1 -or $backendPort -gt 65535) {
  throw "Invalid backend PORT in backend\.env: $backendPort"
}

$wifiAdapter = Get-NetAdapter |
  Where-Object { $_.Status -eq 'Up' -and $_.Name -match 'Wi-Fi|Wireless|WLAN' } |
  Select-Object -First 1

$candidateAddresses = @()
if ($wifiAdapter) {
  $candidateAddresses = Get-NetIPAddress -InterfaceIndex $wifiAdapter.ifIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue
}

if (-not $candidateAddresses) {
  $defaultRoute = Get-NetRoute -DestinationPrefix '0.0.0.0/0' -ErrorAction SilentlyContinue |
    Sort-Object RouteMetric |
    Select-Object -First 1
  if ($defaultRoute) {
    $candidateAddresses = Get-NetIPAddress -InterfaceIndex $defaultRoute.InterfaceIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue
  }
}

$localAddress = $candidateAddresses |
  Where-Object {
    $_.AddressState -eq 'Preferred' -and
    $_.IPAddress -notlike '127.*' -and
    $_.IPAddress -notlike '169.254.*'
  } |
  Select-Object -First 1

if (-not $localAddress) {
  throw 'Could not find a usable Wi-Fi IPv4 address. Connect the PC to Wi-Fi and try again.'
}

$backendUrl = "http://$($localAddress.IPAddress):$backendPort"
$envLines = @()
if (Test-Path -LiteralPath $frontendEnvPath) {
  $envLines = Get-Content -LiteralPath $frontendEnvPath
}

$updatedEnvLines = @()
$urlWasSet = $false
foreach ($line in $envLines) {
  if ($line -match '^\s*EXPO_PUBLIC_BACKEND_URL\s*=') {
    $updatedEnvLines += "EXPO_PUBLIC_BACKEND_URL=$backendUrl"
    $urlWasSet = $true
  } else {
    $updatedEnvLines += $line
  }
}
if (-not $urlWasSet) {
  $updatedEnvLines += "EXPO_PUBLIC_BACKEND_URL=$backendUrl"
}

[System.IO.File]::WriteAllLines(
  $frontendEnvPath,
  [string[]]$updatedEnvLines,
  [System.Text.UTF8Encoding]::new($false)
)

Write-Host "Frontend backend URL updated to $backendUrl"
if ($UpdateOnly) {
  return
}

if (-not (Test-NetConnection -ComputerName 127.0.0.1 -Port $backendPort -InformationLevel Quiet -WarningAction SilentlyContinue)) {
  Write-Warning "No backend is listening on port $backendPort. Start the backend in another terminal before using API features."
}

Set-Location $frontendDirectory
if ($Tunnel) {
  npx expo start --tunnel --clear
} else {
  npx expo start --lan --clear
}
