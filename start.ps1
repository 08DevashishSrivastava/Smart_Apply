$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$VenvPython = Join-Path $Root ".venv\Scripts\python.exe"
$BackendDir = Join-Path $Root "backend"
$FrontendDir = Join-Path $Root "frontend"

function Test-Port($Port) {
    $conn = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
    return $null -ne $conn
}

$mongo = Get-Service -Name "MongoDB" -ErrorAction SilentlyContinue
if ($mongo -and $mongo.Status -ne "Running") {
    Write-Host "Starting MongoDB service..." -ForegroundColor Yellow
    Start-Service -Name "MongoDB"
}

if (-not (Test-Port 8000)) {
    Write-Host "Starting SmartApply backend on http://127.0.0.1:8000 ..." -ForegroundColor Cyan
    Start-Process -FilePath $VenvPython `
        -ArgumentList "-m", "uvicorn", "server:app", "--host", "127.0.0.1", "--port", "8000", "--reload" `
        -WorkingDirectory $BackendDir
} else {
    Write-Host "Backend already listening on http://127.0.0.1:8000" -ForegroundColor Green
}

if (-not (Test-Port 5173)) {
    Write-Host "Starting SmartApply frontend on http://127.0.0.1:5173 ..." -ForegroundColor Cyan
    Start-Process -FilePath "npm.cmd" `
        -ArgumentList "run", "dev" `
        -WorkingDirectory $FrontendDir
} else {
    Write-Host "Frontend already listening on http://127.0.0.1:5173" -ForegroundColor Green
}

Write-Host ""
Write-Host "SmartApply URLs:" -ForegroundColor White
Write-Host "  Web App       : http://127.0.0.1:5173/"
Write-Host "  Practice Form : http://127.0.0.1:5173/practice/application.html"
Write-Host "  API Health    : http://127.0.0.1:8000/api/health"
Write-Host "  Extension Dir : $Root\extension"

