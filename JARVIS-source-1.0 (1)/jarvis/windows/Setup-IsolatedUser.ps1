#Requires -RunAsAdministrator
<#
  JARVIS – OS-level isolation with a dedicated Windows account ("JarvisUser").

  What it does (once, as administrator):
   1. Creates a STANDARD (non-admin) local user "JarvisUser".
   2. Creates C:\JARVIS\app (read/execute only for JarvisUser) and C:\JARVIS\data (the only writable folder).
   3. Extracts JARVIS-x.y.z-win-x64.zip into C:\JARVIS\app (if you pass -ZipPath).
   4. Creates a desktop shortcut "JARVIS (מבודד)" that starts JARVIS as JarvisUser.

  Result: Windows itself refuses JARVIS access to your profile (Desktop, Documents, Pictures,
  Videos, Downloads, browser data, e-mail) because those folders belong to YOUR account only.
  The script never reads your files; it only checks folder permissions (ACLs).

  Usage (PowerShell as administrator):
    powershell -ExecutionPolicy Bypass -File .\Setup-IsolatedUser.ps1 -ZipPath "$HOME\Downloads\JARVIS-1.0.0-win-x64.zip"
#>
param(
  [string]$UserName = 'JarvisUser',
  [string]$Root = 'C:\JARVIS',
  [string]$ZipPath = ''
)
$ErrorActionPreference = 'Stop'
$App  = Join-Path $Root 'app'
$Data = Join-Path $Root 'data'
$Me   = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name

Write-Host "== JARVIS isolated-user setup ==" -ForegroundColor Cyan

# 1. Standard local user -------------------------------------------------------
$existing = Get-LocalUser -Name $UserName -ErrorAction SilentlyContinue
if (-not $existing) {
  Write-Host "Creating standard user '$UserName'. Choose a password you will type when starting JARVIS."
  $pw = Read-Host -AsSecureString "Password for $UserName"
  New-LocalUser -Name $UserName -Password $pw -FullName 'JARVIS isolated account' `
    -Description 'Runs JARVIS without access to personal files' -PasswordNeverExpires -UserMayNotChangePassword | Out-Null
  Write-Host "  OK  user created" -ForegroundColor Green
} else {
  Write-Host "  OK  user '$UserName' already exists" -ForegroundColor Green
}
# Make sure it is NOT an administrator (SID S-1-5-32-544 works on every Windows language).
$admins = Get-LocalGroupMember -SID 'S-1-5-32-544' -ErrorAction SilentlyContinue
if ($admins | Where-Object { $_.Name -like "*\$UserName" }) {
  Remove-LocalGroupMember -SID 'S-1-5-32-544' -Member $UserName
  Write-Host "  OK  removed $UserName from Administrators" -ForegroundColor Yellow
}

# 2. Folders and permissions ---------------------------------------------------
New-Item -ItemType Directory -Force -Path $App, $Data | Out-Null
if ($ZipPath) {
  if (-not (Test-Path $ZipPath)) { throw "ZIP not found: $ZipPath" }
  Get-ChildItem $App -Force | Remove-Item -Recurse -Force
  Expand-Archive -Path $ZipPath -DestinationPath $App -Force
  Write-Host "  OK  JARVIS extracted to $App" -ForegroundColor Green
}
# Root: only SYSTEM, Administrators, you – plus read/execute for JarvisUser.
icacls $Root /inheritance:r /grant:r "*S-1-5-18:(OI)(CI)F" "*S-1-5-32-544:(OI)(CI)F" "${Me}:(OI)(CI)F" "${UserName}:(OI)(CI)RX" | Out-Null
# Data: the single folder JarvisUser may write to.
icacls $Data /grant "${UserName}:(OI)(CI)M" | Out-Null
Write-Host "  OK  permissions set ($App read-only, $Data writable)" -ForegroundColor Green

# 3. Report which locations JarvisUser could still read (no file contents are read) --------
$warn = @()
$profileAcl = (Get-Acl $env:USERPROFILE).Access | Where-Object {
  $_.IdentityReference -match 'Everyone|Users|Authenticated Users|\bJarvisUser\b' -and $_.AccessControlType -eq 'Allow' -and $_.FileSystemRights -match 'Read|FullControl|Modify'
}
if ($profileAcl) { $warn += "Your profile folder ($env:USERPROFILE) grants read access to a broad group." }
Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' | Where-Object { $_.DeviceID -ne $env:SystemDrive } | ForEach-Object {
  $acl = (Get-Acl ($_.DeviceID + '\')).Access | Where-Object { $_.IdentityReference -match 'Everyone|Users|Authenticated Users' -and $_.AccessControlType -eq 'Allow' }
  if ($acl) { $warn += "Drive $($_.DeviceID) is readable by all local users. Keep personal files under your profile, or use Windows Sandbox mode." }
}

# 4. Shortcut -------------------------------------------------------------------
$exe = Join-Path $App 'JARVIS.exe'
$launcher = Join-Path $Root 'Start-JARVIS-Isolated.cmd'
@"
@echo off
runas /user:%COMPUTERNAME%\$UserName "\"$exe\" --jarvis-data-dir=\"$Data\""
"@ | Set-Content -Path $launcher -Encoding ASCII
$desktop = [Environment]::GetFolderPath('Desktop')
$ws = New-Object -ComObject WScript.Shell
$lnk = $ws.CreateShortcut((Join-Path $desktop 'JARVIS (isolated).lnk'))
$lnk.TargetPath = $launcher
$lnk.WorkingDirectory = $Root
if (Test-Path $exe) { $lnk.IconLocation = "$exe,0" }
$lnk.Save()
Write-Host "  OK  desktop shortcut 'JARVIS (isolated)' created" -ForegroundColor Green

# Summary (Hebrew, in a right-to-left window) -------------------------------------
Add-Type -AssemblyName System.Windows.Forms
$msg = "ההתקנה המבודדת הושלמה.`n`n" +
       "• משתמש Windows ייעודי: $UserName (ללא הרשאות מנהל)`n" +
       "• תיקיית התוכנה: $App (קריאה בלבד)`n" +
       "• תיקיית הנתונים: $Data (התיקייה היחידה עם הרשאת כתיבה)`n`n" +
       "הפעלה: לחיצה כפולה על 'JARVIS (isolated)' בשולחן העבודה והקלדת הסיסמה של $UserName.`n" +
       "בדיקה: בתוך ג׳רוויס ← הגדרות ← פרטיות ואבטחה ← הרץ בדיקת אבטחה."
if ($warn.Count) { $msg += "`n`nשים לב:`n" + ($warn -join "`n") }
[System.Windows.Forms.MessageBox]::Show($msg, 'JARVIS', 'OK', 'Information', 'Button1', 'RtlReading') | Out-Null
