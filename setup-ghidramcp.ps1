$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
} catch {
}

function Write-Step {
    param([Parameter(Mandatory = $true)][string]$Message)
    Write-Host "==> $Message"
}

function Resolve-GhidraRoot {
    $downloads = Join-Path $env:USERPROFILE 'Downloads'
    $candidates = @(
        (Join-Path $downloads 'Ghidra_12.1.4\ghidra_12.1.4_PUBLIC'),
        (Join-Path $downloads 'ghidra_12.1.4_PUBLIC')
    )

    foreach ($candidate in $candidates) {
        if (Test-Path -LiteralPath (Join-Path $candidate 'ghidraRun.bat')) {
            return $candidate
        }
    }

    if (Test-Path -LiteralPath $downloads) {
        $dirs = @(Get-ChildItem -LiteralPath $downloads -Directory -ErrorAction SilentlyContinue)
        foreach ($dir in $dirs) {
            if (Test-Path -LiteralPath (Join-Path $dir.FullName 'ghidraRun.bat')) {
                return $dir.FullName
            }

            $subdirs = @(Get-ChildItem -LiteralPath $dir.FullName -Directory -ErrorAction SilentlyContinue)
            foreach ($subdir in $subdirs) {
                if (Test-Path -LiteralPath (Join-Path $subdir.FullName 'ghidraRun.bat')) {
                    return $subdir.FullName
                }
            }
        }
    }

    throw 'Ghidra install not found under Downloads (missing ghidraRun.bat).'
}

function Resolve-Java21 {
    $candidates = New-Object 'System.Collections.Generic.List[string]'

    if ($env:JAVA_HOME) {
        $candidates.Add($env:JAVA_HOME)
    }

    $candidates.Add('C:\Program Files\Java\jdk-21')

    foreach ($base in @('C:\Program Files\Java', 'C:\Program Files\Eclipse Adoptium')) {
        if (Test-Path -LiteralPath $base) {
            Get-ChildItem -LiteralPath $base -Directory -Filter 'jdk-21*' -ErrorAction SilentlyContinue |
                Sort-Object Name -Descending |
                ForEach-Object { $candidates.Add($_.FullName) }
        }
    }

    foreach ($candidate in $candidates) {
        if ($candidate -and (Test-Path -LiteralPath (Join-Path $candidate 'bin\java.exe'))) {
            return $candidate
        }
    }

    throw 'JDK 21 not found. Expected C:\Program Files\Java\jdk-21.'
}

function Get-GhidraMcpAsset {
    $headers = @{
        'User-Agent' = 'GhidraMCP-Setup'
        'Accept' = 'application/vnd.github+json'
    }

    try {
        $releases = @(Invoke-RestMethod -Uri 'https://api.github.com/repos/LaurieWired/GhidraMCP/releases?per_page=100' -Headers $headers -UseBasicParsing)
        $release = @($releases | Where-Object {
            ([string]$_.tag_name -match '(^|[^0-9])2\.0([^0-9]|$)') -or
            ([string]$_.name -match '(^|[^0-9])2\.0([^0-9]|$)')
        }) | Select-Object -First 1

        if ($release) {
            $tag = [string]$release.tag_name
            if (-not $tag) {
                $tag = '2.0'
            }

            $asset = @($release.assets | Where-Object { $_.name -match '\.zip$' }) |
                Sort-Object @{ Expression = { if ($_.name -match 'GhidraMCP-release-2-0\.zip') { 0 } else { 1 } } } |
                Select-Object -First 1

            if ($asset) {
                return [pscustomobject]@{
                    Tag = $tag
                    Url = [string]$asset.browser_download_url
                    Name = [string]$asset.name
                }
            }
        }
    } catch {
        Write-Warning "GitHub API lookup failed: $($_.Exception.Message)"
    }

    return [pscustomobject]@{
        Tag = '2.0'
        Url = 'https://github.com/LaurieWired/GhidraMCP/releases/download/2.0/GhidraMCP-release-2-0.zip'
        Name = 'GhidraMCP-release-2-0.zip'
    }
}

function Get-ExtensionZipPath {
    param([Parameter(Mandatory = $true)][string]$Root)

    foreach ($zip in @(Get-ChildItem -LiteralPath $Root -Recurse -File -Filter '*.zip' -ErrorAction SilentlyContinue)) {
        $archive = [IO.Compression.ZipFile]::OpenRead($zip.FullName)
        try {
            $match = @($archive.Entries | Where-Object { $_.FullName -match '(^|/)extension\.properties$' }) | Select-Object -First 1
            if ($match) {
                return $zip.FullName
            }
        } finally {
            $archive.Dispose()
        }
    }

    return $null
}

function Get-ExtensionName {
    param(
        [Parameter(Mandatory = $true)][string]$Fallback,
        [Parameter(Mandatory = $true)][string]$PropertiesContent
    )

    if ($PropertiesContent -match '(?m)^\s*name\s*=\s*(.+?)\s*$') {
        return $Matches[1].Trim()
    }

    return $Fallback
}

function Get-SafeExtensionDestination {
    param(
        [Parameter(Mandatory = $true)][string]$ExtensionsRoot,
        [Parameter(Mandatory = $true)][string]$FolderName
    )

    $folderName = ($FolderName -replace '[^A-Za-z0-9._-]', '_').Trim('_')
    if (-not $folderName) {
        throw 'Could not determine a safe Ghidra extension folder name.'
    }

    $fullRoot = [IO.Path]::GetFullPath($ExtensionsRoot)
    $destination = [IO.Path]::GetFullPath((Join-Path $fullRoot $folderName))
    $rootPrefix = $fullRoot.TrimEnd('\', '/') + [IO.Path]::DirectorySeparatorChar

    if (-not $destination.StartsWith($rootPrefix, [StringComparison]::OrdinalIgnoreCase)) {
        throw 'Unsafe Ghidra extension destination.'
    }

    return $destination
}

function Install-ExtensionZip {
    param(
        [Parameter(Mandatory = $true)][string]$ZipPath,
        [Parameter(Mandatory = $true)][string]$ExtensionsRoot
    )

    New-Item -ItemType Directory -Force -Path $ExtensionsRoot | Out-Null
    $archive = [IO.Compression.ZipFile]::OpenRead($ZipPath)

    try {
        $entries = @($archive.Entries)
        $propEntry = @($entries | Where-Object { $_.FullName -match '(^|/)extension\.properties$' }) | Select-Object -First 1
        if (-not $propEntry) {
            throw "No extension.properties found in $ZipPath"
        }

        $reader = New-Object IO.StreamReader($propEntry.Open())
        try {
            $propertiesText = $reader.ReadToEnd()
        } finally {
            $reader.Dispose()
        }

        $prefix = $propEntry.FullName.Substring(0, $propEntry.FullName.Length - 'extension.properties'.Length)
        $folderParts = @()
        if ($prefix) {
            $folderParts = @($prefix.TrimEnd('/').Split('/'))
        }

        $fallbackFolder = if ($folderParts.Count -gt 0) { $folderParts[0] } else { 'GhidraMCP' }
        $folderName = Get-ExtensionName -Fallback $fallbackFolder -PropertiesContent $propertiesText
        $destination = Get-SafeExtensionDestination -ExtensionsRoot $ExtensionsRoot -FolderName $folderName

        if (Test-Path -LiteralPath $destination) {
            Remove-Item -LiteralPath $destination -Recurse -Force
        }
        New-Item -ItemType Directory -Force -Path $destination | Out-Null

        foreach ($entry in $entries) {
            if ([string]::IsNullOrEmpty($entry.Name)) {
                continue
            }

            $entryPath = $entry.FullName.Replace('\', '/')
            if ($prefix -and -not $entryPath.StartsWith($prefix, [StringComparison]::OrdinalIgnoreCase)) {
                continue
            }

            $relative = if ($prefix) { $entryPath.Substring($prefix.Length) } else { $entryPath }
            $relative = $relative.TrimStart('/')
            if ([string]::IsNullOrWhiteSpace($relative)) {
                continue
            }

            $relativeWin = $relative.Replace('/', [IO.Path]::DirectorySeparatorChar)
            $destFile = [IO.Path]::GetFullPath((Join-Path $destination $relativeWin))
            if (-not $destFile.StartsWith($destination + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) {
                throw 'Unsafe path inside Ghidra extension archive.'
            }

            $parent = Split-Path -Parent $destFile
            if ($parent) {
                New-Item -ItemType Directory -Force -Path $parent | Out-Null
            }

            [IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $destFile, $true)
        }

        return $destination
    } finally {
        $archive.Dispose()
    }
}

function Install-ExtensionDirectory {
    param(
        [Parameter(Mandatory = $true)][string]$SourceDir,
        [Parameter(Mandatory = $true)][string]$ExtensionsRoot
    )

    $propertiesPath = Join-Path $SourceDir 'extension.properties'
    if (-not (Test-Path -LiteralPath $propertiesPath)) {
        throw "extension.properties not found in $SourceDir"
    }

    $propertiesText = [IO.File]::ReadAllText($propertiesPath)
    $fallbackFolder = Split-Path -Leaf $SourceDir
    $folderName = Get-ExtensionName -Fallback $fallbackFolder -PropertiesContent $propertiesText
    $destination = Get-SafeExtensionDestination -ExtensionsRoot $ExtensionsRoot -FolderName $folderName

    if (Test-Path -LiteralPath $destination) {
        Remove-Item -LiteralPath $destination -Recurse -Force
    }
    New-Item -ItemType Directory -Force -Path $destination | Out-Null
    Get-ChildItem -LiteralPath $SourceDir -Force | Copy-Item -Destination $destination -Recurse -Force

    return $destination
}

function ConvertTo-TomlString {
    param([Parameter(Mandatory = $true)][string]$Value)

    if ($Value -notmatch "'" -and $Value -notmatch "[\r\n]") {
        return "'" + $Value + "'"
    }

    $escaped = $Value.Replace('\', '\\').Replace('"', '\"').Replace("`r", '\r').Replace("`n", '\n')
    return '"' + $escaped + '"'
}

Add-Type -AssemblyName System.IO.Compression.FileSystem

Write-Step 'Resolving Ghidra and Java'
$ghidraRoot = Resolve-GhidraRoot
$javaHome = Resolve-Java21
$env:JAVA_HOME = $javaHome
$env:PATH = (Join-Path $javaHome 'bin') + ';' + $env:PATH
Write-Host "Ghidra: $ghidraRoot"
Write-Host "Java:   $javaHome"

$downloads = Join-Path $env:USERPROFILE 'Downloads'
$mcpRoot = Join-Path $downloads 'GhidraMCP'
New-Item -ItemType Directory -Force -Path $mcpRoot | Out-Null

$releaseInfo = Get-GhidraMcpAsset
$zipName = [IO.Path]::GetFileName($releaseInfo.Name)
if (-not $zipName) {
    $zipName = 'GhidraMCP-release-2-0.zip'
}
$releaseZip = Join-Path $mcpRoot $zipName

if (-not (Test-Path -LiteralPath $releaseZip) -or (Get-Item -LiteralPath $releaseZip).Length -eq 0) {
    Write-Step "Downloading GhidraMCP $($releaseInfo.Tag)"
    Invoke-WebRequest -Uri $releaseInfo.Url -OutFile $releaseZip -UseBasicParsing -Headers @{ 'User-Agent' = 'GhidraMCP-Setup' }
} else {
    Write-Step "Using existing GhidraMCP download: $releaseZip"
}

$releaseDir = Join-Path $mcpRoot 'release'
$resolvedMcpRoot = [IO.Path]::GetFullPath($mcpRoot)
$resolvedReleaseDir = [IO.Path]::GetFullPath($releaseDir)
$mcpPrefix = $resolvedMcpRoot.TrimEnd('\', '/') + [IO.Path]::DirectorySeparatorChar
if (-not $resolvedReleaseDir.StartsWith($mcpPrefix, [StringComparison]::OrdinalIgnoreCase)) {
    throw 'Unsafe GhidraMCP release extraction path.'
}

if (Test-Path -LiteralPath $releaseDir) {
    Remove-Item -LiteralPath $releaseDir -Recurse -Force
}
New-Item -ItemType Directory -Force -Path $releaseDir | Out-Null

Write-Step 'Extracting GhidraMCP release'
Expand-Archive -LiteralPath $releaseZip -DestinationPath $releaseDir -Force

$ghidraSettings = Join-Path $env:APPDATA 'ghidra\ghidra_12.1.4_PUBLIC'
$extensionsRoot = Join-Path $ghidraSettings 'Extensions'
New-Item -ItemType Directory -Force -Path $extensionsRoot | Out-Null

Write-Step 'Installing Ghidra extension'
$extensionZip = Get-ExtensionZipPath -Root $releaseDir
if ($extensionZip) {
    $installedExtension = Install-ExtensionZip -ZipPath $extensionZip -ExtensionsRoot $extensionsRoot
} else {
    $extensionProperties = @(Get-ChildItem -LiteralPath $releaseDir -Recurse -File -Filter 'extension.properties' -ErrorAction SilentlyContinue) |
        Select-Object -First 1
    if (-not $extensionProperties) {
        throw 'Could not find extension.properties in the GhidraMCP release.'
    }
    $installedExtension = Install-ExtensionDirectory -SourceDir $extensionProperties.Directory.FullName -ExtensionsRoot $extensionsRoot
}
Write-Host "Installed extension: $installedExtension"

$wheel = @(Get-ChildItem -LiteralPath $releaseDir -Recurse -File -Filter '*.whl' -ErrorAction SilentlyContinue) |
    Sort-Object @{ Expression = { if ($_.Name -match 'ghidra') { 0 } else { 1 } } } |
    Select-Object -First 1

if ($wheel) {
    $mcpSource = $wheel.FullName
    Write-Host "MCP wheel: $mcpSource"
} else {
    $mcpSource = 'git+https://github.com/LaurieWired/GhidraMCP.git@' + $releaseInfo.Tag
    Write-Host "MCP source: $mcpSource"
}

$uvxCommand = Get-Command uvx -ErrorAction SilentlyContinue
if (-not $uvxCommand) {
    throw 'uvx not found in PATH. Install uv first.'
}

Write-Step 'Updating Codex MCP config'
$configPath = Join-Path $env:USERPROFILE '.codex\config.toml'
$codexDir = Split-Path -Parent $configPath
New-Item -ItemType Directory -Force -Path $codexDir | Out-Null

$mcpArgs = @('--from', $mcpSource, 'ghidra-mcp', '--ghidra-server', 'http://127.0.0.1:8080/')
$argsToml = ($mcpArgs | ForEach-Object { ConvertTo-TomlString $_ }) -join ', '
$serverBlock = @"
[mcp_servers.ghidra]
command = $(ConvertTo-TomlString $uvxCommand.Source)
args = [$argsToml]
startup_timeout_sec = 20
tool_timeout_sec = 300
"@
if (-not $serverBlock.EndsWith("`n")) {
    $serverBlock += "`r`n"
}

$configText = ''
if (Test-Path -LiteralPath $configPath) {
    $configText = [IO.File]::ReadAllText($configPath)
    Copy-Item -LiteralPath $configPath -Destination ($configPath + '.ghidramcp.bak') -Force
}

$pattern = '(?ms)^\[mcp_servers\.ghidra\][ \t]*\r?\n.*?(?=^\[[^\r\n]+\]|\z)'
$match = [regex]::Match($configText, $pattern)
if ($match.Success) {
    $configText = $configText.Substring(0, $match.Index) + $serverBlock + $configText.Substring($match.Index + $match.Length)
} else {
    if ($configText.Length -gt 0) {
        if (-not $configText.EndsWith("`n")) {
            $configText += "`r`n"
        }
        if (-not $configText.EndsWith("`r`n`r`n") -and -not $configText.EndsWith("`n`n")) {
            $configText += "`r`n"
        }
    }
    $configText += $serverBlock
}
if (-not $configText.EndsWith("`n")) {
    $configText += "`r`n"
}

[IO.File]::WriteAllText($configPath, $configText, (New-Object System.Text.UTF8Encoding($false)))
Write-Host "Updated: $configPath"

$projectDir = Join-Path $downloads 'ghidra-projects'
$hasProgram = $false
if (Test-Path -LiteralPath $projectDir) {
    foreach ($propFile in @(Get-ChildItem -LiteralPath $projectDir -Recurse -File -Filter '*.prp' -ErrorAction SilentlyContinue)) {
        $propText = [IO.File]::ReadAllText($propFile.FullName)
        if ($propText -match 'CONTENT_TYPE" TYPE="string" VALUE="Program"' -and $propText -match 'NAME" TYPE="string" VALUE="MBAA\.exe"') {
            $hasProgram = $true
            break
        }
    }
}

if (-not $hasProgram) {
    Write-Step 'Importing and analyzing MBAA.exe into Ghidra project MBAACC'
    New-Item -ItemType Directory -Force -Path $projectDir | Out-Null
    $exePath = Join-Path $PSScriptRoot 'MBAA.exe'
    if (-not (Test-Path -LiteralPath $exePath)) {
        throw "MBAA.exe not found at $exePath"
    }
    & (Join-Path $ghidraRoot 'support\analyzeHeadless.bat') $projectDir MBAACC -import $exePath -overwrite
    if ($LASTEXITCODE -ne 0) {
        throw "Headless import failed with exit code $LASTEXITCODE."
    }
} else {
    Write-Step 'Ghidra project MBAACC already contains MBAA.exe'
}

Write-Step 'Launching Ghidra'
Start-Process -FilePath (Join-Path $ghidraRoot 'ghidraRun.bat') -WorkingDirectory $ghidraRoot

Write-Host ''
Write-Host 'Setup complete.'
Write-Host 'Restart Codex, then open MBAACC -> MBAA.exe in Ghidra and make sure GhidraMCPPlugin is enabled.'
Write-Host 'GhidraMCP listens on http://127.0.0.1:8080/'
