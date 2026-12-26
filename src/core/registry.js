'use strict';
const { execFile } = require('node:child_process');
const path = require('node:path');

// One PowerShell call collects everything: starting it is the expensive part, and it returns clean UTF-8.
const SCRIPT = String.raw`
$ErrorActionPreference='SilentlyContinue'; $ProgressPreference='SilentlyContinue'
[Console]::OutputEncoding=New-Object Text.UTF8Encoding $false
function Values($p){ Get-ChildItem $p | ForEach-Object { $i=Get-ItemProperty -LiteralPath $_.PSPath; $h=@{key=$_.PSChildName}; foreach($x in $i.PSObject.Properties){ if($x.Name -notlike 'PS*'){ $h[$x.Name]=[string]$x.Value } }; $h } }
function Handler($n){ (Get-ItemProperty -LiteralPath "Registry::HKEY_CLASSES_ROOT\$n\shell\open\command").'(default)' }
$u='Microsoft\Windows\CurrentVersion\Uninstall'
$un=foreach($r in "HKLM:\SOFTWARE\WOW6432Node\$u","HKLM:\SOFTWARE\$u","HKCU:\Software\$u"){ Get-ChildItem $r | ForEach-Object { $i=Get-ItemProperty -LiteralPath $_.PSPath; if($i.DisplayName){ @{key=$_.PSChildName;name=[string]$i.DisplayName;publisher=[string]$i.Publisher;location=[string]$i.InstallLocation;uninstall=[string]$i.UninstallString;icon=[string]$i.DisplayIcon} } } }
$gg=Get-ItemProperty 'HKLM:\SOFTWARE\WOW6432Node\GOG.com\GalaxyClient\paths'
$start=@{}; foreach($a in Get-StartApps){ $start[$a.AppID]=$a.Name }
$ax=foreach($p in Get-AppxPackage){ if(-not $p.InstallLocation){continue}; $c=Join-Path $p.InstallLocation 'MicrosoftGame.config'; if(-not (Test-Path -LiteralPath $c)){continue}
 [xml]$g=Get-Content -LiteralPath $c -Raw -Encoding UTF8; [xml]$m=Get-Content -LiteralPath (Join-Path $p.InstallLocation 'AppxManifest.xml') -Raw -Encoding UTF8
 $id=@($m.Package.Applications.Application)[0].Id; if(-not $id){continue}; $aumid="$($p.PackageFamilyName)!$id"
 @{aumid=$aumid;family=$p.PackageFamilyName;location=$p.InstallLocation;storeId=[string]$g.Game.StoreId;name=$(if($start[$aumid]){$start[$aumid]}else{[string]$g.Game.ShellVisuals.DefaultDisplayName});logo=[string]$g.Game.ShellVisuals.Square150x150Logo} }
@{ uninstall=@($un); appx=@($ax)
 gog=@(Values 'HKLM:\SOFTWARE\WOW6432Node\GOG.com\Games'); ubisoft=@(Values 'HKLM:\SOFTWARE\WOW6432Node\Ubisoft\Launcher\Installs')
 handlers=@{epic=[string](Handler 'com.epicgames.launcher');ubisoft=[string](Handler 'uplay');battlenet=[string](Handler 'battlenet');rockstar=[string](Handler 'rockstar')}
 clients=@{ea=[string](Get-ItemProperty 'HKLM:\SOFTWARE\Electronic Arts\EA Desktop').DesktopAppPath;gog=[string]$gg.client;gogExe=[string](Get-ItemProperty 'HKLM:\SOFTWARE\WOW6432Node\GOG.com\GalaxyClient').clientExecutable;xbox=[string](Get-AppxPackage Microsoft.GamingApp).PackageFamilyName}
 epicData=[string](Get-ItemProperty 'HKLM:\SOFTWARE\WOW6432Node\Epic Games\EpicGamesLauncher').AppDataPath
} | ConvertTo-Json -Depth 5 -Compress`;

const systemExe = (...parts) => path.join(process.env.SystemRoot || 'C:\\Windows', ...parts);

function run(file, args, timeout = 60000) {
  return new Promise((resolve, reject) => {
    execFile(file, args, { windowsHide: true, timeout, maxBuffer: 32 * 1024 * 1024, encoding: 'utf8' }, (err, stdout) =>
      err ? reject(err) : resolve(stdout),
    );
  });
}

async function readSystem() {
  const encoded = Buffer.from(SCRIPT, 'utf16le').toString('base64');
  const out = await run(systemExe('System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'), [
    '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded,
  ]);
  return JSON.parse(out);
}

/** Reads one value from HKCU\Software\Valve\Steam. Returns null when it is missing. */
async function steamValue(name, sub = '') {
  try {
    const out = await run(systemExe('System32', 'reg.exe'), ['query', `HKCU\\Software\\Valve\\Steam${sub}`, '/v', name], 10000);
    const m = out.match(/REG_(SZ|DWORD)\s+(.*?)\r?\n/);
    if (!m) return null;
    return m[1] === 'DWORD' ? parseInt(m[2], 16) : m[2].trim();
  } catch {
    return null;
  }
}

async function isProcessRunning(image) {
  const out = await run(systemExe('System32', 'tasklist.exe'), ['/FI', `IMAGENAME eq ${image}`, '/NH', '/FO', 'CSV'], 15000);
  return out.toLowerCase().includes(`"${image.toLowerCase()}"`);
}

module.exports = { readSystem, steamValue, isProcessRunning, systemExe };
