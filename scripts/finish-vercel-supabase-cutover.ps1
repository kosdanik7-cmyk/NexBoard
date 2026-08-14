param(
  [string]$ResourceName = "nexboard-production",
  [string]$Region = "ca-central-1",
  [string]$AppUrl = "https://nexboard-silk.vercel.app"
)

$ErrorActionPreference = "Stop"
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$environmentFile = Join-Path $projectRoot ".vercel\.env.production.local"

function Read-DotEnvValue {
  param([string]$Name)
  $line = Get-Content -LiteralPath $environmentFile | Where-Object { $_ -match "^$([regex]::Escape($Name))=" } | Select-Object -Last 1
  if (-not $line) { return "" }
  $value = ($line -split "=",2)[1].Trim()
  if ($value.StartsWith('"') -and $value.EndsWith('"')) { $value = $value.Substring(1,$value.Length-2) }
  return $value.Replace('\n',"`n").Replace('\"','"')
}

Push-Location $projectRoot
try {
  npx vercel integration add supabase --name $ResourceName -m "region=$Region" -m "publicEnvVarPrefix=VITE_" --no-env-pull --json
  if ($LASTEXITCODE -ne 0) { throw "Supabase provisioning did not finish. Complete the Vercel terms page and rerun this script." }

  npx vercel env pull $environmentFile --environment production --yes | Out-Null
  $databaseUrl = Read-DotEnvValue "POSTGRES_URL_NON_POOLING"
  if (-not $databaseUrl) { $databaseUrl = Read-DotEnvValue "POSTGRES_URL" }
  if (-not $databaseUrl) { $databaseUrl = Read-DotEnvValue "DATABASE_URL" }
  $supabaseUrl = Read-DotEnvValue "VITE_SUPABASE_URL"
  if (-not $supabaseUrl) { $supabaseUrl = Read-DotEnvValue "SUPABASE_URL" }
  $publishableKey = Read-DotEnvValue "VITE_SUPABASE_PUBLISHABLE_KEY"
  if (-not $publishableKey) { $publishableKey = Read-DotEnvValue "VITE_SUPABASE_ANON_KEY" }
  if (-not $publishableKey) { $publishableKey = Read-DotEnvValue "SUPABASE_ANON_KEY" }
  if (-not $databaseUrl -or -not $supabaseUrl -or -not $publishableKey) { throw "The connected Supabase resource did not expose the expected database and public authentication variables." }

  npx supabase db push --db-url $databaseUrl --include-all
  if ($LASTEXITCODE -ne 0) { throw "The NexBoard database migrations did not apply cleanly." }

  & (Join-Path $PSScriptRoot "configure-vercel-independent.ps1") -SupabaseUrl $supabaseUrl -SupabasePublishableKey $publishableKey -AppUrl $AppUrl -ApiUrl "$($AppUrl.TrimEnd('/'))/api"
  npx vercel --prod --yes
  if ($LASTEXITCODE -ne 0) { throw "The production deployment failed." }

  Write-Host "NexBoard Supabase, schema, RLS, Vercel API, and browser auth configuration are live."
  Write-Host "Enable Google in the Supabase dashboard after adding the Google OAuth client ID and secret."
} finally {
  Pop-Location
}
