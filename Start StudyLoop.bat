@echo off
setlocal
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found. Install Node.js 20.19+ or 22.12+, then try again.
  pause
  exit /b 1
)

echo Starting StudyLoop web app and local API...
echo Open the Local URL printed below in your browser.
echo MongoDB is optional for the study UI; local accounts and backups need MongoDB.
echo Keep this window open while using StudyLoop.
echo.
npm run dev
echo.
echo StudyLoop stopped. If startup failed, read the error above.
pause
