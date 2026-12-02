$oldLocalAppData = $env:LOCALAPPDATA
$testLocalAppData = Join-Path $env:TEMP ("ve-launcher-error-privacy-" + [guid]::NewGuid().ToString("N"))
$testScriptPath = $PSCommandPath
$oldConsoleError = [Console]::Error
$oldWarningPreference = $WarningPreference
$errorWriter = New-Object System.IO.StringWriter

function Invoke-TestLauncherFailure([string]$Message, [string]$Code) {
  $exception = New-Object System.Exception($Message)
  if ($Code) { $exception.Data["code"] = $Code }
  throw $exception
}

try {
  $env:LOCALAPPDATA = $testLocalAppData
  . "$PSScriptRoot\launcher-common.ps1"
  [Console]::SetError($errorWriter)
  $WarningPreference = "SilentlyContinue"

  $privateDetail = "private path C:\Users\Alice\Video Editor\ffmpeg.exe"
  try { Invoke-TestLauncherFailure $privateDetail "STARTUP_EXITED" } catch { Write-LauncherError $_ }
  try { Invoke-TestLauncherFailure $privateDetail "" } catch { Write-LauncherError $_ }
  Write-LauncherWarning "PROCESS_INSPECTION_FAILED" $privateDetail
  Write-LauncherWarning "PROCESS_STOP_FAILED" $privateDetail

  $jsonl = Get-Content (Join-Path $logFiles "errors.jsonl") -Raw
  $records = @(Get-Content (Join-Path $logFiles "errors.jsonl") | ForEach-Object { $_ | ConvertFrom-Json })
  if ($records.Count -ne 4) { throw "Expected two error and two warning records." }
  if ($records[0].code -ne "STARTUP_EXITED" -or $records[1].code -ne "LAUNCHER_FAILED" -or
      $records[2].code -ne "PROCESS_INSPECTION_FAILED" -or $records[3].code -ne "PROCESS_STOP_FAILED") {
    throw "Stable launcher error codes were not preserved."
  }
  if (@($records | Where-Object { $_.message -notin @("Launcher operation failed.", "Launcher warning.") }).Count -ne 0) {
    throw "Launcher records did not use the safe generic message."
  }
  if (@($records | Where-Object { $_.severity -eq "warning" }).Count -ne 2) {
    throw "Launcher warning severity was not preserved."
  }
  if (@($records[0..1] | Where-Object { $_.location -notmatch '^test-launcher-error-privacy\.ps1:\d+$' }).Count -ne 0) {
    throw "Launcher stack locations did not retain only the script filename and line."
  }
  if ($jsonl.Contains($privateDetail) -or $jsonl.Contains($testLocalAppData) -or $jsonl.Contains($testScriptPath)) {
    throw "Private exception or installation path details were written to errors.jsonl."
  }

  Write-Output "PASS: Launcher records preserve codes and omit raw details and absolute stack paths."
} finally {
  [Console]::SetError($oldConsoleError)
  $WarningPreference = $oldWarningPreference
  $errorWriter.Dispose()
  if ($null -eq $oldLocalAppData) { Remove-Item Env:\LOCALAPPDATA -ErrorAction SilentlyContinue }
  else { $env:LOCALAPPDATA = $oldLocalAppData }
  if (Test-Path -LiteralPath $testLocalAppData) {
    Remove-Item -LiteralPath $testLocalAppData -Recurse -Force
  }
}
