@echo off
setlocal
cd /d "%~dp0"
set "PORT=3000"

rem Check if the server is already running on the port.
netstat -ano | findstr ":%PORT% " | findstr "LISTENING" >nul
if not errorlevel 1 (
  echo Song Genre Finder is already running at http://127.0.0.1:%PORT%
  pause
  exit /b 0
)

rem Find Bun: the copy in Freebuff Desktop first, then a copy on PATH.
set "BUN=%FREEBUFF_BUN%"
if not defined BUN if exist "%LOCALAPPDATA%\Programs\@codebufffreebuff-desktop\resources\bun\bun.exe" set "BUN=%LOCALAPPDATA%\Programs\@codebufffreebuff-desktop\resources\bun\bun.exe"
if not defined BUN set "BUN=bun"

echo Starting Song Genre Finder on port %PORT% (open http://127.0.0.1:%PORT%, listening on all network interfaces)
echo Keep this window open. Press Ctrl+C to stop the server.
"%BUN%" run server.ts
if errorlevel 1 pause
