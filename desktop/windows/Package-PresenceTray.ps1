param([Parameter(Mandatory=$true)][string]$OutputDirectory)
$ErrorActionPreference='Stop'
$out=New-Item -Path $OutputDirectory -ItemType Directory -Force
if ($out.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Choose a normal output directory, not a reparse point.' }
$zip=Join-Path $out.FullName 'EF-Limited-Presence-1.3.12-windows-x64.zip'
if (Test-Path -LiteralPath $zip) { throw "Release ZIP already exists: $zip" }
$stage=Join-Path $out.FullName ("stage-" + [guid]::NewGuid().ToString("N"))
$exe=& (Join-Path $PSScriptRoot 'Build-PresenceTray.ps1') -OutputDirectory $stage
if ([Diagnostics.FileVersionInfo]::GetVersionInfo($exe).FileVersion -ne '1.3.12.0') { throw 'Windows binary version mismatch.' }
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'Release-readme.txt') -Destination (Join-Path $stage 'Read me.txt')
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
[IO.Compression.ZipFile]::CreateFromDirectory($stage,$zip,[IO.Compression.CompressionLevel]::Optimal,$false)
$expected=@('EF Limited Presence.exe','Read me.txt','Runtime/Watcher-brand.ico','Runtime/presence.mjs','Runtime/watcher-activity.mjs')
$archive=[IO.Compression.ZipFile]::OpenRead($zip)
try {
    $actual=@($archive.Entries | ForEach-Object {$_.FullName.Replace('\','/')} | Sort-Object)
    if (Compare-Object ($expected | Sort-Object) $actual) { throw 'Unexpected entries in the Windows release ZIP.' }
    $actual
} finally { $archive.Dispose() }
$hash=(Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLowerInvariant()
Set-Content -LiteralPath ($zip+'.sha256') -Encoding Ascii -Value ($hash+'  '+[IO.Path]::GetFileName($zip))
"$hash  $zip"
