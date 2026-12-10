$ErrorActionPreference = 'Stop'
if (Get-Command py -ErrorAction SilentlyContinue) { py -3 -m http.server 3350 --bind 127.0.0.1 --directory (Join-Path $PSScriptRoot 'dist') } else { python -m http.server 3350 --bind 127.0.0.1 --directory (Join-Path $PSScriptRoot 'dist') }
