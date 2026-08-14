param(
  [Parameter(Mandatory = $true)][string]$SupabaseUrl,
  [Parameter(Mandatory = $true)][string]$SupabasePublishableKey,
  [string]$AppUrl = "https://nexboard-silk.vercel.app",
  [string]$ApiUrl = "",
  [string]$AdminUrl = "https://admin.nexboard.ca",
  [string]$OfficeUrl = "https://office.nexboard.ca"
)

$ErrorActionPreference = "Stop"
$PSNativeCommandUseErrorActionPreference = $false
$resolvedApiUrl = if ($ApiUrl) { $ApiUrl.TrimEnd("/") } else { "$($AppUrl.TrimEnd('/'))/api" }

function Set-VercelValue {
  param([string]$Name, [string]$Value, [string]$Environment)
  npx vercel env rm $Name $Environment --yes 2>$null | Out-Null
  $Value | npx vercel env add $Name $Environment 2>$null | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Could not configure $Name for $Environment in Vercel." }
}

$values = @{
  VITE_BACKEND_PROVIDER = "nexboard"
  VITE_ENABLE_NEW_AUTH = "true"
  VITE_ENABLE_NEW_SYNC = "true"
  VITE_ENABLE_NEW_STORAGE = "true"
  VITE_ENABLE_NEW_BILLING = "true"
  VITE_ENABLE_BASE44_FALLBACK = "false"
  VITE_SUPABASE_URL = $SupabaseUrl.TrimEnd("/")
  VITE_SUPABASE_PUBLISHABLE_KEY = $SupabasePublishableKey
  VITE_APP_URL = $AppUrl.TrimEnd("/")
  VITE_PUBLIC_APP_URL = $AppUrl.TrimEnd("/")
  VITE_API_URL = $resolvedApiUrl
  VITE_ADMIN_URL = $AdminUrl.TrimEnd("/")
  VITE_OFFICE_URL = $OfficeUrl.TrimEnd("/")
}

foreach ($environment in @("production", "preview", "development")) {
  foreach ($entry in $values.GetEnumerator()) {
    Set-VercelValue -Name $entry.Key -Value $entry.Value -Environment $environment
  }
}

Write-Host "Independent NexBoard browser configuration has been added to Vercel."
Write-Host "Run: npx vercel --prod"
