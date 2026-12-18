@echo off
setlocal
if not exist "%~dp0index.html" (
  echo Extract the complete ZIP before launching NDT Watermark Studio.
  pause
  exit /b 1
)
for %%B in (
  "%ProgramFiles%\Google\Chrome\Application\chrome.exe"
  "%LocalAppData%\Google\Chrome\Application\chrome.exe"
  "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
  "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
) do (
  if exist "%%~B" (
    start "" "%%~B" "%~dp0index.html"
    exit /b 0
  )
)
echo Open index.html in Microsoft Edge or Google Chrome for folder export.
pause
exit /b 1
