@echo off
title MostafaMagic - Build Windows Setup EXE
echo ===================================================
echo   Building MostafaMagic-Setup-1.0.0.exe ...
echo ===================================================
echo.
call npm install --legacy-peer-deps
if errorlevel 1 goto err
call npm run build
if errorlevel 1 goto err
call npm install --no-save --legacy-peer-deps electron electron-builder
if errorlevel 1 goto err
call npx esbuild electron/main.cjs --minify --platform=node --outfile=electron/main.cjs --allow-overwrite
call npx esbuild electron/preload.cjs --minify --platform=node --outfile=electron/preload.cjs --allow-overwrite
call npx electron-builder --win --config electron-builder.yml --publish never
if errorlevel 1 goto err
echo.
echo ===================================================
echo   SUCCESS! Setup EXE created inside "release" folder
echo ===================================================
explorer release
pause
exit /b 0

:err
echo.
echo Build failed. Make sure Node.js (v18+) is installed.
pause
exit /b 1
