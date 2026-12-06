$ErrorActionPreference = "Stop"
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$source = Join-Path $projectRoot "apps\extension"
$outputDirectory = Join-Path $projectRoot "apps\web\public\downloads"
$outputFile = Join-Path $outputDirectory "studyloop-focus-extension-v0.2.2.zip"
$staging = Join-Path $env:TEMP ("studyloop-extension-" + [guid]::NewGuid().ToString("N"))

New-Item -ItemType Directory -Path $staging | Out-Null
New-Item -ItemType Directory -Path $outputDirectory -Force | Out-Null
try {
  $files = @("manifest.json", "service-worker.js", "messageRules.js", "popup.html", "popup.js", "popup.css", "blocked.html", "blocked.js", "blocked.css")
  foreach ($file in $files) {
    $sourceFile = Join-Path $source $file
    if (-not (Test-Path -LiteralPath $sourceFile -PathType Leaf)) { throw "Missing extension package file: $file" }
    Copy-Item -LiteralPath $sourceFile -Destination (Join-Path $staging $file)
  }
  Compress-Archive -Path (Join-Path $staging "*") -DestinationPath $outputFile -CompressionLevel Optimal -Force
  Write-Output "Created $outputFile"
}
finally {
  $tempRoot = (Resolve-Path $env:TEMP).Path
  if (Test-Path -LiteralPath $staging) {
    $resolvedStaging = (Resolve-Path -LiteralPath $staging).Path
    if (-not $resolvedStaging.StartsWith($tempRoot + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) { throw "Refusing to remove path outside the temporary folder: $resolvedStaging" }
    Remove-Item -LiteralPath $resolvedStaging -Recurse -Force
  }
}
