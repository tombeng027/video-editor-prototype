# Integration checks open the desktop briefly. Run only when the app is stopped.
param([switch]$OwnedOllama)
. "$PSScriptRoot\launcher-common.ps1"
trap {
  if (Get-Command Write-LauncherError -ErrorAction SilentlyContinue) { Write-LauncherError $_ }
  else { [Console]::Error.WriteLine("[LAUNCHER_FAILED] $($_.Exception.Message) Check permissions for the local launcher directory.") }
  exit 1
}
$setupMutex = Enter-LauncherLock
$suiteMutex = $null
try {
  $suiteMutex = Enter-LauncherLock "-tests"
  $oldToken = $env:VE_LAUNCHER_TEST_TOKEN
  $env:VE_LAUNCHER_TEST_TOKEN = [guid]::NewGuid().ToString()
  Set-Content "$logs\test-token" $env:VE_LAUNCHER_TEST_TOKEN -Encoding ASCII
$state = Read-LauncherState
if ((Test-OwnedTree $state.client) -or (Test-OwnedTree $state.desktop) -or (Test-OwnedTree $state.ollama)) {
  throw "Stop the launcher-owned app and Ollama before testing."
}
if (Get-NetTCPConnection -LocalPort 5173 -State Listen -ErrorAction SilentlyContinue) {
  throw "Port 5173 must be free; existing services will not be stopped."
}
if ($OwnedOllama) {
  if (Get-NetTCPConnection -LocalPort 11434 -State Listen -ErrorAction SilentlyContinue) {
    throw "Owned-Ollama test requires port 11434 free; an existing service will not be stopped."
  }
  if ($env:OLLAMA_URL -or $env:OLLAMA_HOST) { throw "Unset OLLAMA_URL and OLLAMA_HOST for the owned-Ollama test." }
  $null = Get-Command ollama -ErrorAction Stop
}
} catch {
  if ($suiteMutex) { $suiteMutex.ReleaseMutex(); $suiteMutex.Dispose() }
  $env:VE_LAUNCHER_TEST_TOKEN = $oldToken
  throw
} finally { $setupMutex.ReleaseMutex(); $setupMutex.Dispose() }
$fixture = Join-Path $logs "test-server.cjs"
$dependencyFixture = Join-Path $logs ("test-dependencies-" + [guid]::NewGuid().ToString("N"))
$ollamaPortFile = Join-Path $logs "test-ollama-port.txt"
$sentinel = $null
$ollamaFixture = $null
$createdOllamaFixture = $false
$testState = $null
$engineIdentity = $null
$invocation = $null
$testOwned = @()
$savedEnvironment = @{}
foreach ($name in @("VE_CLIENT_URL", "OLLAMA_URL", "OLLAMA_HOST", "PROJECTS_DIR", "ENGINE_DATA_DIR")) {
  $savedEnvironment[$name] = [Environment]::GetEnvironmentVariable($name)
  [Environment]::SetEnvironmentVariable($name, $null)
}
$env:ENGINE_DATA_DIR = Join-Path $logs "test-engine-data"
function Assert-True($value, [string]$message) {
  if (-not $value) { throw "FAIL: $message" }
  Write-Host "PASS: $message"
}
function Run-Launcher([string]$name, [int]$expected, [switch]$WithOllama) {
  $arguments = @("-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "`"$PSScriptRoot\$name.ps1`"")
  if ($WithOllama) { $arguments += "-Ollama" }
  $run = Start-Process powershell -ArgumentList $arguments -PassThru -WindowStyle Hidden `
    -RedirectStandardOutput "$logs\test-$name.log" -RedirectStandardError "$logs\test-$name.err"
  $null = $run.Handle
  $script:invocation = Get-Identity $run
  $script:testOwned += $script:invocation
  if (-not $run.WaitForExit(90000)) {
    Stop-OwnedTree $script:invocation -Graceful
    throw "$name test invocation did not finish. See $logs."
  }
  $script:invocation = $null
  if ($name -eq "start-app") {
    $captured = Read-LauncherState
    $script:testOwned += @($captured.desktop, $captured.client)
    if ($OwnedOllama) { $script:testOwned += $captured.ollama }
  }
  if ($run.ExitCode -ne $expected) {
    $details = @("log", "err") | ForEach-Object {
      "$name.$_`n" + ((Get-Content -LiteralPath "$logs\test-$name.$_" -Tail 20) -join "`n")
    }
    throw "FAIL: $name exits $expected (actual: $($run.ExitCode)). Child diagnostics:`n$($details -join "`n")"
  }
  Assert-True $true "$name exits $expected (actual: $($run.ExitCode))"
}
try {
  New-Item -ItemType Directory -Path $dependencyFixture | Out-Null
  $missing = $null
  try { $null = Get-LauncherDependencies $dependencyFixture } catch { $missing = $_ }
  Assert-True ($missing -and $missing.Exception.Data["code"] -eq "DEPENDENCIES_MISSING" -and
    $missing.Exception.Message.Contains("Vite is missing") -and $missing.Exception.Message.Contains("pnpm install")) "Missing Vite reports dependency setup"
  $viteFixture = Join-Path $dependencyFixture "apps\client\node_modules\vite\bin\vite.js"
  New-Item -ItemType Directory -Path (Split-Path $viteFixture) -Force | Out-Null
  Set-Content -LiteralPath $viteFixture -Value "" -Encoding ASCII
  $missing = $null
  try { $null = Get-LauncherDependencies $dependencyFixture } catch { $missing = $_ }
  Assert-True ($missing -and $missing.Exception.Data["code"] -eq "DEPENDENCIES_MISSING" -and
    $missing.Exception.Message.Contains("Electron binary is missing") -and
    $missing.Exception.Message.Contains("pnpm --filter @ve/desktop setup:electron")) "Missing Electron reports the explicit binary installer"
  $electronFixture = Join-Path $dependencyFixture "apps\desktop\node_modules\electron\dist\electron.exe"
  New-Item -ItemType Directory -Path (Split-Path $electronFixture) -Force | Out-Null
  Set-Content -LiteralPath $electronFixture -Value "" -Encoding ASCII
  $dependencies = Get-LauncherDependencies $dependencyFixture
  Assert-True ($dependencies.vite -eq $viteFixture -and $dependencies.electron -eq $electronFixture) "Dependency preflight returns the expected paths without launching or installing"
  $token = $env:VE_LAUNCHER_TEST_TOKEN
  try {
    $env:VE_LAUNCHER_TEST_TOKEN = $null
    Run-Launcher "start-app" 1
    Assert-True ((Get-Content "$logs\test-start-app.err" -Raw).Contains("[TESTS_RUNNING]")) "User launch is refused while the suite owns the gate"
    $unexpected = $null
    try { Run-Launcher "start-app" 0 } catch { $unexpected = $_ }
    Assert-True ($unexpected -and $unexpected.Exception.Message.Contains("Child diagnostics:") -and
      $unexpected.Exception.Message.Contains("[TESTS_RUNNING]")) "Unexpected launcher exit includes the child's coded diagnostic"
  } finally { $env:VE_LAUNCHER_TEST_TOKEN = $token }
  $actualStatePath = $statePath
  $statePath = Join-Path $logs "test-invalid-state.json"
  try {
    @{ root = $root; client = $false; desktop = $null; ollama = $null } |
      ConvertTo-Json | Set-Content $statePath
    $invalid = $false
    try { $null = Read-LauncherState } catch { $invalid = $_.Exception.Data["code"] -eq "STATE_INVALID" }
    Assert-True $invalid "Boolean process identities are rejected with STATE_INVALID"
  } finally {
    Remove-Item $statePath -ErrorAction SilentlyContinue
    $statePath = $actualStatePath
  }
  'const server=require("http").createServer((req,res)=>{res.setHeader("Content-Type","application/json");res.end(JSON.stringify({models:[]}));});server.listen(Number(process.argv[2]),"127.0.0.1",()=>{if(process.argv[3])require("fs").writeFileSync(process.argv[3],String(server.address().port));});' |
    Set-Content $fixture -Encoding ASCII
  $p = Start-Process node -ArgumentList "`"$fixture`" 5173" -PassThru -WindowStyle Hidden
  $sentinel = Get-Identity $p
  Wait-Ready { return [bool](Get-NetTCPConnection -LocalPort 5173 -State Listen -ErrorAction SilentlyContinue) } $sentinel "Test server"
  $timedOut = $false
  try { Wait-Ready { return $false } $sentinel "Unready fixture" 1 }
  catch { $timedOut = $_.Exception.Message -like "*did not become ready*" }
  Assert-True $timedOut "Readiness timeout reports failure"
  Run-Launcher "start-app" 1
  Run-Launcher "stop-app" 0
  Assert-True ([bool](Find-OwnedProcess $sentinel)) "Port conflict and stop leave an unrelated server alive"
  $orphan = @{ id = 2147483647; started = "1"; children = @($sentinel) }
  Assert-True (Test-OwnedTree $orphan) "Recorded child remains owned after its parent exits"
  $actualStatePath = $statePath
  $statePath = Join-Path $logs "test-retry-state.json"
  try {
    $retryState = [pscustomobject]@{ root = $root; desktop = $orphan; client = $null; ollama = $null }
    function Stop-Process { param($Id, [switch]$Force) throw "Simulated termination denial for $Id" }
    try { Stop-OwnedTree $orphan -PersistState $retryState }
    finally { Remove-Item Function:\Stop-Process }
    $recorded = Read-LauncherState
    Assert-True (Test-OwnedTree $recorded.desktop) "Failed termination retains a live child's identity"
    Assert-True ($recorded.desktop.children[0].id -eq $sentinel.id) "Child identity survives JSON persistence"
    Stop-OwnedTree $recorded.desktop
  } finally {
    Remove-Item $statePath -ErrorAction SilentlyContinue
    $statePath = $actualStatePath
  }
  Assert-True (-not (Test-OwnedTree $orphan)) "Retry stops a recorded child even without its parent"
  $exited = $false
  try { Wait-Ready { return $true } $sentinel "Exited fixture" 1 }
  catch { $exited = $_.Exception.Message -like "*exited during startup*" }
  Assert-True $exited "Exited process cannot report readiness"
  $sentinel = $null

  if ($OwnedOllama) {
    Write-Host "Testing a real launcher-owned Ollama server (no models are run)."
  } else {
    $p = Start-Process node -ArgumentList "`"$fixture`" 0 `"$ollamaPortFile`"" -PassThru -WindowStyle Hidden
    $ollamaFixture = Get-Identity $p
    $createdOllamaFixture = $true
    Wait-Ready { return (Test-Path -LiteralPath $ollamaPortFile) } $ollamaFixture "Test Ollama API"
    $env:OLLAMA_URL = "http://127.0.0.1:$([int](Get-Content -LiteralPath $ollamaPortFile -Raw))"
    Wait-Ready {
      try { $null = Invoke-RestMethod "$env:OLLAMA_URL/api/tags" -TimeoutSec 1; return $true }
      catch [System.Net.WebException] { return $false }
    } $ollamaFixture "Test Ollama API"
  }
  $oldFfmpeg = $env:FFMPEG_PATH
  $oldFfprobe = $env:FFPROBE_PATH
  try {
    $env:FFMPEG_PATH = "ffmpeg"
    $env:FFPROBE_PATH = $null
    Run-Launcher "start-app" 0 -WithOllama
  } finally {
    $env:FFMPEG_PATH = $oldFfmpeg
    $env:FFPROBE_PATH = $oldFfprobe
  }
  Assert-True $true "FFMPEG_PATH command-name inference succeeds"
  $testState = Read-LauncherState
  if ($OwnedOllama) { Assert-True ([bool](Find-OwnedProcess $testState.ollama)) "Launcher records its own Ollama server" }
  Assert-True ([bool](Find-OwnedProcess $testState.client)) "Owned client is running"
  Assert-True ([bool](Find-OwnedProcess $testState.desktop)) "Owned desktop is running"
  $engine = Get-CimInstance Win32_Process | Where-Object {
    $_.ParentProcessId -eq $testState.desktop.id -and $_.CommandLine -like "*--import*tsx*main.ts*"
  } | Select-Object -First 1
  Assert-True ([bool]$engine) "Desktop owns an engine child"
  $engineIdentity = Get-Identity (Get-Process -Id $engine.ProcessId)
  $engineSocket = Get-NetTCPConnection -ErrorAction SilentlyContinue |
    Where-Object { $_.OwningProcess -eq $engine.ProcessId -and $_.LocalPort -gt 0 -and $_.RemotePort -eq 0 } |
    Select-Object -First 1
  Assert-True ([bool]$engineSocket) "Owned engine has a listening socket"
  Assert-True ((Invoke-WebRequest "http://127.0.0.1:5173/" -UseBasicParsing).Content.Contains("<title>Ube Studio</title>")) "Expected client responds"
  Assert-True ((Find-OwnedProcess $testState.desktop).MainWindowTitle -eq "Ube Studio") "Expected desktop title"
  $wrong = @{ id = $testState.client.id; started = "0" }
  Assert-True (-not (Find-OwnedProcess $wrong)) "PID with mismatched creation time is not owned"
  Run-Launcher "start-app" 1
  Assert-True ([bool](Find-OwnedProcess $testState.desktop)) "Duplicate launch does not stop the original desktop"
  $window = Find-OwnedProcess $testState.desktop
  Assert-True ($window.CloseMainWindow()) "Normal window close requested"
  Assert-True ($window.WaitForExit(15000)) "Desktop exits on window close"
  $deadline = (Get-Date).AddSeconds(20)
  do {
    Start-Sleep -Milliseconds 200
    $closed = Read-LauncherState
  } while (($closed.desktop -or $closed.client -or (Find-OwnedProcess $engineIdentity)) -and (Get-Date) -lt $deadline)
  Assert-True (-not $closed.desktop -and -not $closed.client) "Window close clears the launcher session without stop-app"
  Assert-True (-not (Find-OwnedProcess $testState.client)) "Window close stops Vite"
  Assert-True (-not (Find-OwnedProcess $engineIdentity)) "Window close stops the engine"
  Assert-True (-not (Get-NetTCPConnection -LocalPort 5173 -State Listen -ErrorAction SilentlyContinue)) "Window close releases port 5173"
  if ($OwnedOllama) {
    Assert-True ([bool](Find-OwnedProcess $testState.ollama)) "Window close preserves separately managed Ollama"
  }
  Run-Launcher "start-app" 0
  $relaunch = Read-LauncherState
  Complete-ClosedDesktop $relaunch $testState.desktop $testState.client
  Assert-True ([bool](Find-OwnedProcess $relaunch.client)) "Old cleanup cannot stop a relaunched client"
  # Force the race where a new start has the lock before the watcher.
  $restartMutex = Enter-LauncherLock -WaitMilliseconds 5000
  try {
    $window = Find-OwnedProcess $relaunch.desktop
    Assert-True ($window.CloseMainWindow()) "Rapid restart window close requested"
    Assert-True ($window.WaitForExit(15000)) "Rapid restart desktop exits"
    $pending = Read-LauncherState
    Assert-True ([bool](Find-OwnedProcess $pending.client)) "Client still running before restart cleanup"
    Complete-ClosedDesktop $pending $relaunch.desktop $testState.client
    Assert-True ([bool](Find-OwnedProcess $relaunch.client)) "Mismatched client identity blocks cleanup"
    Complete-ClosedDesktop $pending $pending.desktop $pending.client
    Assert-True (-not (Find-OwnedProcess $relaunch.client)) "Restart recovers the matching client before the watcher"
  } finally { $restartMutex.ReleaseMutex(); $restartMutex.Dispose() }
  Run-Launcher "start-app" 0
  $testState = Read-LauncherState
  $newEngine = Get-CimInstance Win32_Process | Where-Object {
    $_.ParentProcessId -eq $testState.desktop.id -and $_.CommandLine -like "*--import*tsx*main.ts*"
  } | Select-Object -First 1
  Assert-True ([bool]$newEngine) "Relaunch starts a fresh engine"
  $engineIdentity = Get-Identity (Get-Process -Id $newEngine.ProcessId)
  Run-Launcher "stop-app" 0 -WithOllama
  Assert-True (-not (Find-OwnedProcess $testState.client)) "Owned client stops"
  Assert-True (-not (Find-OwnedProcess $testState.desktop)) "Owned desktop stops"
  Assert-True (-not (Find-OwnedProcess $engineIdentity)) "Owned engine stops"
  if ($OwnedOllama) {
    Assert-True (-not (Find-OwnedProcess $testState.ollama)) "Launcher-owned Ollama stops"
  } else {
    Assert-True ([bool](Find-OwnedProcess $ollamaFixture)) "External Ollama API fixture survives stop -Ollama"
  }
  Run-Launcher "stop-app" 0
  $oldProjects = $env:PROJECTS_DIR
  try {
    $env:PROJECTS_DIR = "relative-test-folder"
    Run-Launcher "start-app" 1
    $failedState = Read-LauncherState
    Assert-True (-not (Find-OwnedProcess $failedState.client)) "Failed desktop startup rolls back the client"
    Assert-True (-not (Find-OwnedProcess $failedState.desktop)) "Failed desktop startup leaves no owned desktop"
    Assert-True ((Get-Content "$logs\test-start-app.err" -Raw) -match '\[STARTUP_(TIMEOUT|EXITED)\]') "Startup failure displays a stable error code"
    $errorRecords = @(Get-ChildItem "$logs\sessions" -Filter errors.jsonl -Recurse | ForEach-Object { Get-Content $_.FullName -Raw })
    Assert-True (($errorRecords -join "`n").Contains('"code":"STARTUP_')) "Startup failure is logged"
  } finally {
    $env:PROJECTS_DIR = $oldProjects
  }
  & node "$root\apps\desktop\scripts\check-startup-close.mjs"
  Assert-True ($LASTEXITCODE -eq 0) "Close during navigation exits quietly and real load failures still report"
  Write-Host "All launcher integration checks passed."
} finally {
  try {
    $cleanup = @($invocation) + $testOwned
    $cleanup += @($engineIdentity, $sentinel)
    if ($createdOllamaFixture) { $cleanup += $ollamaFixture }
    foreach ($identity in $cleanup) {
      try { Stop-OwnedTree $identity -Graceful }
      catch { Write-Warning "Test cleanup failed: $($_.Exception.Message)" }
    }
    Remove-Item $fixture -ErrorAction SilentlyContinue
    Remove-Item $ollamaPortFile -ErrorAction SilentlyContinue
    if (Test-Path -LiteralPath $dependencyFixture) { Remove-Item -LiteralPath $dependencyFixture -Recurse -Force }
  } finally {
    foreach ($name in $savedEnvironment.Keys) { [Environment]::SetEnvironmentVariable($name, $savedEnvironment[$name]) }
    $env:VE_LAUNCHER_TEST_TOKEN = $oldToken
    Remove-Item "$logs\test-token" -ErrorAction SilentlyContinue
    $suiteMutex.ReleaseMutex()
    $suiteMutex.Dispose()
  }
}
