# Starts the QueueLess AI FastAPI server on http://127.0.0.1:8000
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

if (-not (Test-Path ".venv")) {
    Write-Host "Creating Python virtual environment in AI\.venv ..."
    python -m venv .venv
}

$python = Join-Path $PSScriptRoot ".venv\Scripts\python.exe"

Write-Host "Installing/checking dependencies ..."
& $python -m pip install --quiet --upgrade pip
& $python -m pip install --quiet -r requirements.txt

Write-Host ""
Write-Host "QueueLess AI is starting on http://127.0.0.1:8000"
Write-Host "Docs: http://127.0.0.1:8000/docs"
Write-Host "Press Ctrl+C to stop."
Write-Host ""

& $python -m uvicorn ai:app --reload --host 127.0.0.1 --port 8000
