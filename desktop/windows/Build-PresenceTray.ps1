param(
    [Parameter(Mandatory=$true)][string]$OutputDirectory
)
$ErrorActionPreference='Stop'
$app=New-Item -Path $OutputDirectory -ItemType Directory -Force
if ($app.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Choose a normal app directory, not a reparse point.' }
$runtime=New-Item -Path (Join-Path $app.FullName 'Runtime') -ItemType Directory -Force
if ($runtime.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'The app Runtime cannot be a reparse point.' }
$exe=Join-Path $app.FullName 'EF Limited Presence.exe'
if (Get-Process 'EF Limited Presence' -ErrorAction SilentlyContinue | Where-Object Path -eq $exe) { throw 'Quit the running tray app before upgrading.' }
$csc=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (!(Test-Path -LiteralPath $csc -PathType Leaf)) { throw 'The Windows .NET Framework 4.x compiler is not available.' }
$icon=Join-Path $PSScriptRoot 'Watcher-brand.ico'
& $csc /nologo /codepage:65001 /warnaserror /optimize+ /target:winexe /platform:x64 /reference:System.dll /reference:System.Core.dll /reference:System.Drawing.dll /reference:System.Windows.Forms.dll /reference:System.Security.dll /reference:System.Web.Extensions.dll /reference:System.Net.Http.dll /reference:System.IO.Compression.dll "/win32icon:$icon" "/out:$exe" (Join-Path $PSScriptRoot 'TrayApp.cs') (Join-Path $PSScriptRoot 'RelayProcess.cs') (Join-Path $PSScriptRoot 'PairingDialog.cs') (Join-Path $PSScriptRoot 'PersonalActivityDialog.cs') (Join-Path $PSScriptRoot 'PresenceTheme.cs') (Join-Path $PSScriptRoot 'PresenceHistory.cs') (Join-Path $PSScriptRoot 'RuntimeRecovery.cs') (Join-Path $PSScriptRoot 'WindowsReleaseUpdates.cs') (Join-Path $PSScriptRoot 'WindowsUpdateInstall.cs')
if ($LASTEXITCODE) { throw 'Windows desktop build failed.' }
foreach ($file in @('presence.mjs','watcher-activity.mjs','Watcher-brand.ico')) {
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot $file) -Destination $runtime.FullName -Force
}
Write-Output $exe
