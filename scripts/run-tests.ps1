# Runs the 20 automated tests
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host " Running Automated End-to-End Test Suite (20 Tests)       " -ForegroundColor Yellow
Write-Host "==========================================================" -ForegroundColor Cyan

Set-Location "$PSScriptRoot\..\backend"
npm test
