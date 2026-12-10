<#
  JARVIS – maximum isolation with Windows Sandbox (Windows 10/11 Pro, Enterprise or Education).

  Windows Sandbox is a disposable virtual machine built into Windows. JARVIS runs inside it,
  so your files, browser, e-mail and accounts simply do not exist from JARVIS's point of view.
  Only two folders are shared:
     C:\JARVIS\app   (read-only)  – the program
     C:\JARVIS\data  (writable)   – settings and the files JARVIS creates
  Camera: disabled.  Printer: disabled.  Clipboard sharing: disabled (unless -AllowClipboard).
  Microphone: enabled (needed for voice; JARVIS keeps it off until you press the button) – use -NoMic to disable.
  Network: enabled (needed for cloud AI) – use -NoNetwork for a completely offline sandbox (Ollama on the host is then unreachable).

  One-time: enable "Windows Sandbox" (admin PowerShell):
     Enable-WindowsOptionalFeature -Online -FeatureName Containers-DisposableClientVM -All
  Then extract JARVIS-x.y.z-win-x64.zip into C:\JARVIS\app and run:
     powershell -ExecutionPolicy Bypass -File .\Start-JARVIS-Sandbox.ps1
#>
param(
  [string]$AppDir = 'C:\JARVIS\app',
  [string]$DataDir = 'C:\JARVIS\data',
  [switch]$NoNetwork,
  [switch]$NoMic,
  [switch]$AllowClipboard
)
$ErrorActionPreference = 'Stop'
$sandboxExe = Join-Path $env:windir 'System32\WindowsSandbox.exe'
if (-not (Test-Path $sandboxExe)) {
  Add-Type -AssemblyName System.Windows.Forms
  [System.Windows.Forms.MessageBox]::Show("Windows Sandbox אינו מופעל במחשב.`n`nהפעלה (PowerShell כמנהל):`nEnable-WindowsOptionalFeature -Online -FeatureName Containers-DisposableClientVM -All`n`nזמין ב-Windows Pro / Enterprise / Education. ב-Windows Home השתמש במצב 'משתמש ייעודי' (Setup-IsolatedUser.ps1).", 'JARVIS', 'OK', 'Warning', 'Button1', 'RtlReading') | Out-Null
  exit 1
}
if (-not (Test-Path (Join-Path $AppDir 'JARVIS.exe'))) { throw "JARVIS.exe not found in $AppDir – extract the ZIP there first." }
New-Item -ItemType Directory -Force -Path $DataDir | Out-Null

function X([string]$s) { [System.Security.SecurityElement]::Escape($s) }
$net  = if ($NoNetwork) { 'Disable' } else { 'Enable' }
$mic  = if ($NoMic) { 'Disable' } else { 'Enable' }
$clip = if ($AllowClipboard) { 'Enable' } else { 'Disable' }

$wsb = @"
<Configuration>
  <VGpu>Enable</VGpu>
  <Networking>$net</Networking>
  <AudioInput>$mic</AudioInput>
  <VideoInput>Disable</VideoInput>
  <PrinterRedirection>Disable</PrinterRedirection>
  <ClipboardRedirection>$clip</ClipboardRedirection>
  <ProtectedClient>Enable</ProtectedClient>
  <MemoryInMB>4096</MemoryInMB>
  <MappedFolders>
    <MappedFolder>
      <HostFolder>$(X $AppDir)</HostFolder>
      <SandboxFolder>C:\JARVIS\app</SandboxFolder>
      <ReadOnly>true</ReadOnly>
    </MappedFolder>
    <MappedFolder>
      <HostFolder>$(X $DataDir)</HostFolder>
      <SandboxFolder>C:\JARVIS\data</SandboxFolder>
      <ReadOnly>false</ReadOnly>
    </MappedFolder>
  </MappedFolders>
  <LogonCommand>
    <Command>C:\JARVIS\app\JARVIS.exe --jarvis-data-dir=C:\JARVIS\data</Command>
  </LogonCommand>
</Configuration>
"@
$file = Join-Path $env:TEMP 'JARVIS.wsb'
Set-Content -Path $file -Value $wsb -Encoding UTF8
Start-Process $file
Write-Host "Starting JARVIS inside Windows Sandbox…" -ForegroundColor Cyan
