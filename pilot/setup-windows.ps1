# Windows 10/11, x64 ou ARM64. Copie locale uniquement.
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$root = $PSScriptRoot
$server = $null
function Test-Node([string]$path) {
    if (-not $path -or -not (Test-Path -LiteralPath $path -PathType Leaf)) { return $false }
    try {
        $null = & $path --no-warnings -e "const [a,b]=process.versions.node.split('.').map(Number); if(a<22||(a===22&&b<13))process.exit(1); require('node:sqlite');"
        return ($LASTEXITCODE -eq 0)
    } catch { return $false }
}
function Get-PortableNode {
    $arch = if ($env:PROCESSOR_ARCHITEW6432) { $env:PROCESSOR_ARCHITEW6432 } else { $env:PROCESSOR_ARCHITECTURE }
    switch ($arch) { 'AMD64' { $target = 'x64' }; 'ARM64' { $target = 'arm64' }; default { throw 'Windows 64 bits x64 ou ARM64 requis.' } }
    $cache = Join-Path $env:LOCALAPPDATA 'SRM-Restauration\Node'
    $existing = Get-ChildItem -LiteralPath $cache -Directory -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending
    foreach ($dir in $existing) {
        $exe = Join-Path $dir.FullName 'node.exe'
        if ((Test-Path -LiteralPath (Join-Path $dir.FullName 'srm-verified.txt')) -and (Test-Node $exe)) { return $exe }
    }
    Write-Host 'Node.js absent. Telechargement officiel de la version LTS compatible...' -ForegroundColor Cyan
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    $index = Invoke-RestMethod -Uri 'https://nodejs.org/dist/index.json' -TimeoutSec 60
    $release = $index | Where-Object {
        $_.lts -and $_.version -match '^v(22|24|26)\.\d+\.\d+$' -and
        ([version]$_.version.Substring(1)) -ge [version]'22.13.0' -and
        $_.files -contains "win-$target-zip"
    } | Select-Object -First 1
    if (-not $release) { throw 'Aucune version LTS compatible trouvee. Contactez le responsable informatique.' }
    $version = $release.version
    $base = "https://nodejs.org/dist/$version"
    $name = "node-$version-win-$target.zip"
    $tmp = Join-Path ([IO.Path]::GetTempPath()) ('srm-node-' + [guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $tmp | Out-Null
    try {
        $checks = (Invoke-WebRequest -UseBasicParsing -Uri "$base/SHASUMS256.txt" -TimeoutSec 60).Content
        $pattern = '(?m)^([a-fA-F0-9]{64})\s+\*?' + [regex]::Escape($name) + '\s*$'
        $match = [regex]::Match($checks,$pattern)
        if (-not $match.Success) { throw 'Empreinte officielle Node.js introuvable.' }
        $zip = Join-Path $tmp $name
        Invoke-WebRequest -UseBasicParsing -Uri "$base/$name" -OutFile $zip -TimeoutSec 300
        if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne $match.Groups[1].Value) { throw 'Integrite du telechargement Node.js non verifiee.' }
        Expand-Archive -LiteralPath $zip -DestinationPath $tmp
        $source = Join-Path $tmp "node-$version-win-$target"
        if (-not (Test-Node (Join-Path $source 'node.exe'))) { throw 'Node.js telecharge incompatible.' }
        New-Item -ItemType Directory -Path $cache -Force | Out-Null
        $dest = Join-Path $cache ("node-$version-win-$target-" + [guid]::NewGuid().ToString('N'))
        Move-Item -LiteralPath $source -Destination $dest
        Set-Content -LiteralPath (Join-Path $dest 'srm-verified.txt') -Value $match.Groups[1].Value -Encoding ASCII
        return (Join-Path $dest 'node.exe')
    } finally { Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue }
}
try {
    Clear-Host
    Write-Host 'SAINT-ROMAIN-LA-MOTTE - OUVRIR UNE SAUVEGARDE' -ForegroundColor Cyan
    Write-Host 'Cette copie reste sur votre ordinateur. Elle ne modifie pas le site en ligne.'
    Write-Host 'Utilisez uniquement une sauvegarde de confiance extraite dans un dossier prive et chiffre.'
    foreach ($file in @('manifest.json','backup.json','restore.mjs','server.mjs','schema.sql','worker.mjs','site.html','gestion.html')) {
        if (-not (Test-Path -LiteralPath (Join-Path $root $file) -PathType Leaf)) { throw "Fichier manquant : $file. Extrayez tout le ZIP avant de recommencer." }
    }
    if ((Read-Host 'Appuyez sur Entree pour continuer, ou tapez N pour annuler') -match '^[nN]') { exit 0 }
    $node = $null
    $installed = Get-Command node.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($installed -and (Test-Node $installed.Source)) { $node = $installed.Source }
    if (-not $node) { $node = Get-PortableNode }
    Write-Host 'Node.js : OK' -ForegroundColor Green
    $manifestHash = (Get-FileHash -LiteralPath (Join-Path $root 'manifest.json') -Algorithm SHA256).Hash.ToLowerInvariant()
    $instance = 'instance-' + $manifestHash.Substring(0,12)
    $instancePath = Join-Path $root $instance
    $marker = Join-Path $instancePath '.srm-restored.txt'
    if (Test-Path -LiteralPath $instancePath) {
        if (-not (Test-Path -LiteralPath $marker) -or (Get-Content -LiteralPath $marker -Raw).Trim() -ne $manifestHash -or -not (Test-Path -LiteralPath (Join-Path $instancePath 'data.sqlite'))) { throw 'Une restauration non reconnue existe deja. Ne la supprimez pas ; demandez assistance.' }
        Write-Host 'Copie locale deja restauree : reutilisation sans ecrasement.' -ForegroundColor Green
    } else {
        Write-Host 'Verification de tous les fichiers et restauration locale...' -ForegroundColor Cyan
        & $node --no-warnings restore.mjs $instance
        if ($LASTEXITCODE -ne 0) { throw 'Restauration impossible. Aucun site ne sera demarre.' }
        Set-Content -LiteralPath $marker -Value $manifestHash -Encoding ASCII
        Write-Host 'Restauration : OK' -ForegroundColor Green
    }
    $found = $false
    foreach ($candidate in 8787..8807) {
        $listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, $candidate)
        try { $listener.Start(); $port = $candidate; $found = $true; break } catch {} finally { $listener.Stop() }
    }
    if (-not $found) { throw 'Aucun port local disponible.' }
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    $random = New-Object byte[] 24
    try { $rng.GetBytes($random) } finally { $rng.Dispose() }
    $secret = -join ($random | ForEach-Object { $_.ToString('x2') })
    $env:PILOT_PASSWORD = $secret
    $env:PORT = [string]$port
    try {
        $server = Start-Process -FilePath $node -ArgumentList @('--no-warnings','server.mjs',$instance) -WorkingDirectory $root -NoNewWindow -PassThru
    } finally {
        Remove-Item Env:PILOT_PASSWORD -ErrorAction SilentlyContinue
        Remove-Item Env:PORT -ErrorAction SilentlyContinue
    }
    $url = "http://localhost:$port"
    $ready = $false
    foreach ($i in 1..40) {
        if ($server.HasExited) { throw 'Le serveur local a quitte prematurement.' }
        try {
            $r = Invoke-WebRequest -UseBasicParsing -Uri "$url/" -TimeoutSec 2
            if ($r.StatusCode -eq 200 -and $r.Content -match 'Saint-Romain') { $ready = $true; break }
        } catch {}
        Start-Sleep -Milliseconds 250
    }
    if (-not $ready) { throw 'Le serveur local ne repond pas.' }
    Write-Host ''
    Write-Host 'VOTRE SITE LOCAL EST PRET' -ForegroundColor Green
    Write-Host "Site public : $url/"
    Write-Host "Espace mairie : $url/gestion"
    Write-Host 'Identifiant general : mairie'
    Write-Host "Mot de passe general temporaire : $secret" -ForegroundColor Yellow
    Write-Host 'Puis utilisez votre compte individuel habituel. Ne partagez pas ce mot de passe.'
    Write-Host 'Laissez cette fenetre ouverte pendant la consultation.'
    Start-Process "$url/"
    $null = Read-Host 'Pour fermer le site local, terminez vos modifications puis appuyez sur Entree'
    exit 0
} catch {
    Write-Host ''
    Write-Host ('ERREUR : ' + $_.Exception.Message) -ForegroundColor Red
    Write-Host 'La sauvegarde originale et le site en ligne ne sont pas modifies.'
    exit 1
} finally {
    if ($server -and -not $server.HasExited) { Stop-Process -Id $server.Id -ErrorAction SilentlyContinue }
    Remove-Item Env:PILOT_PASSWORD -ErrorAction SilentlyContinue
    Remove-Item Env:PORT -ErrorAction SilentlyContinue
}
