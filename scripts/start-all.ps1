# One-click start script for Windows
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host " Starting University Meal Management System Servers       " -ForegroundColor Yellow
Write-Host "==========================================================" -ForegroundColor Cyan

# Start Backend in a new window
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$PSScriptRoot\..\backend'; Write-Host 'Starting Backend API on port 4000...' -ForegroundColor Green; npm run dev"

# Wait 2 seconds for backend initialization
Start-Sleep -Seconds 2

# Start Frontend in a new window
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$PSScriptRoot\..\frontend'; Write-Host 'Starting Frontend on http://localhost:3000...' -ForegroundColor Green; npm run dev"

Write-Host "Both Backend and Frontend dev servers have been launched!" -ForegroundColor Green
Write-Host "Frontend: http://localhost:3000" -ForegroundColor White
Write-Host "Backend API: http://localhost:4000/api" -ForegroundColor White
