param(
    [string]$Sdk = (Join-Path $PSScriptRoot '..\..\yixianpai-mod-sdk'),
    [string]$Refs = (Join-Path $Sdk 'refs'),
    [switch]$ReusePage
)
$ErrorActionPreference = 'Stop'
$Sdk = (Resolve-Path $Sdk).Path
$Refs = (Resolve-Path $Refs).Path
$patch = Join-Path $Sdk 'tools\yx-patch.exe'
if (!(Test-Path $patch)) { throw "Missing SDK tool: $patch" }
if (!(Test-Path (Join-Path $Refs 'DarkSun.HotUpdate.dll'))) { throw "Missing game references: $Refs" }
function Assert-BuildStep([string]$step) {
    if ($LASTEXITCODE -ne 0) { throw "$step failed ($LASTEXITCODE)" }
}
Push-Location $PSScriptRoot
try {
    $page = Join-Path $PSScriptRoot 'out\data\page'
    if (-not $ReusePage) {
        Push-Location (Split-Path $PSScriptRoot)
        try {
            npm run build -- --mode mod --outDir $page --emptyOutDir
            Assert-BuildStep 'yxprank'
        } finally { Pop-Location }
    }
    if (!(Test-Path "$page\index.html")) { throw 'Missing yxprank panel' }
    New-Item -ItemType Directory -Path out\plugins,out\native,obj -Force | Out-Null
    dotnet build YxpRank.csproj -c Release "-p:YxSdk=$Sdk" "-p:YxRefs=$Refs"
    Assert-BuildStep 'RankMod'
    Copy-Item bin\Release\net40\YxpRank.dll out\plugins
    Copy-Item manifest.json out
    & .\bridge\build.cmd
    Assert-BuildStep 'RankBridge'
    dotnet publish window -c Release --self-contained false -o out\data
    Assert-BuildStep 'RankWindow'
    & $patch pack out --out dist
    Assert-BuildStep 'yx-patch'
} finally { Pop-Location }
