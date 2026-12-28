[CmdletBinding(SupportsShouldProcess)]
param()

# Removes only caches created by local verification/build attempts. Source,
# assets, reports, node_modules, Android outputs and user data are untouched.
$repoRoot = Split-Path -Parent $PSScriptRoot
$targets = @(
  (Join-Path $repoRoot ".audit-web-export-v07"),
  (Join-Path $repoRoot ".gradle-cache-local-v07"),
  (Join-Path $repoRoot ".gradle-project-v07"),
  "D:\GoocartCustomerBuild\gradle-cache-final-v07",
  "D:\GoocartCustomerBuild\android-home-final-v07",
  "D:\GoocartCustomerBuild\gradle-project-final-v07"
)

foreach ($target in $targets) {
  if (Test-Path -LiteralPath $target) {
    if ($PSCmdlet.ShouldProcess($target, "Remove generated build cache")) {
      Remove-Item -LiteralPath $target -Recurse -Force
      Write-Host "Removed $target"
    }
  }
}

Write-Host "Only known temporary build/cache folders were considered."
