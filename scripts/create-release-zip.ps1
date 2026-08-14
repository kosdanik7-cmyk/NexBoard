param(
  [string]$Destination = (Join-Path (Split-Path $PSScriptRoot -Parent | Split-Path -Parent) ("NexBoard-upgrade-{0}.zip" -f (Get-Date -Format "yyyy-MM-dd-HHmm")))
)

$ErrorActionPreference = "Stop"
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$destinationPath = [System.IO.Path]::GetFullPath($Destination)
$temporaryRoot = Join-Path ([System.IO.Path]::GetTempPath()) ("nexboard-release-" + [guid]::NewGuid().ToString("N"))
$staging = Join-Path $temporaryRoot "nexboard"
New-Item -ItemType Directory -Path $staging -Force | Out-Null

$excludedDirectories = @("node_modules", ".vercel", ".venv", "__pycache__", ".pytest_cache", "dist", "test-results", "playwright-report", "coverage", "reports", ".supabase", ".git", "base44")
$excludedFiles = @(".env.local", ".env", ".codex-vite.err.log", ".codex-vite.out.log", "configure-base44-stripe.ps1")

try {
  Get-ChildItem -LiteralPath $projectRoot -File -Recurse -Force | ForEach-Object {
    $relativePath = [System.IO.Path]::GetRelativePath($projectRoot, $_.FullName)
    $segments = $relativePath -split '[\\/]'
    $isExcludedDirectory = @($segments | Where-Object { ($excludedDirectories -contains $_) -or $_.EndsWith(".egg-info") }).Count -gt 0
    $isEnvironmentFile = $_.Name -like ".env*" -and $_.Name -ne ".env.example"
    $isExcludedFile = ($excludedFiles -contains $_.Name) -or $isEnvironmentFile -or $_.Name.EndsWith(".tsbuildinfo") -or $_.Name.EndsWith(".log")
    if (-not $isExcludedDirectory -and -not $isExcludedFile -and $_.FullName -ne $destinationPath) {
      $targetPath = Join-Path $staging $relativePath
      $targetDirectory = Split-Path $targetPath -Parent
      if (-not (Test-Path -LiteralPath $targetDirectory)) { New-Item -ItemType Directory -Path $targetDirectory -Force | Out-Null }
      Copy-Item -LiteralPath $_.FullName -Destination $targetPath -Force
    }
  }
  $manifestFiles = Get-ChildItem -LiteralPath $staging -File -Recurse | ForEach-Object {
    [ordered]@{
      path = [System.IO.Path]::GetRelativePath($staging, $_.FullName).Replace("\", "/")
      bytes = $_.Length
      sha256 = (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
    }
  }
  $releaseManifest = [ordered]@{ product = "NexBoard"; createdAt = (Get-Date).ToUniversalTime().ToString("o"); files = @($manifestFiles) }
  $releaseManifest | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $staging "release-manifest.json") -Encoding utf8
  if (Test-Path -LiteralPath $destinationPath) { Remove-Item -LiteralPath $destinationPath -Force }
  Compress-Archive -LiteralPath $staging -DestinationPath $destinationPath -CompressionLevel Optimal
  $checksum = (Get-FileHash -LiteralPath $destinationPath -Algorithm SHA256).Hash.ToLowerInvariant()
  Set-Content -LiteralPath "$destinationPath.sha256" -Value "$checksum  $([System.IO.Path]::GetFileName($destinationPath))" -Encoding ascii
  Write-Output $destinationPath
} finally {
  if (Test-Path -LiteralPath $temporaryRoot) { Remove-Item -LiteralPath $temporaryRoot -Recurse -Force }
}
