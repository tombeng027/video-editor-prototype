# Wait on the exact desktop process without polling or holding the launcher lock.
param(
  [Parameter(Mandatory)][int]$DesktopId,
  [Parameter(Mandatory)][string]$DesktopStarted,
  [Parameter(Mandatory)][int]$ClientId,
  [Parameter(Mandatory)][string]$ClientStarted
)
. "$PSScriptRoot\launcher-common.ps1"
trap { Write-LauncherError $_; exit 1 }
$desktopIdentity = @{ id = $DesktopId; started = $DesktopStarted }
$clientIdentity = @{ id = $ClientId; started = $ClientStarted }
$desktopProcess = Find-OwnedProcess $desktopIdentity
if ($desktopProcess) {
  try { $desktopProcess.WaitForExit() }
  catch { if (Find-OwnedProcess $desktopIdentity) { throw } }
  finally { $desktopProcess.Dispose() }
}
$mutex = Enter-LauncherLock -WaitMilliseconds 15000
try {
  Complete-ClosedDesktop (Read-LauncherState) $desktopIdentity $clientIdentity
} finally {
  $mutex.ReleaseMutex()
  $mutex.Dispose()
}
