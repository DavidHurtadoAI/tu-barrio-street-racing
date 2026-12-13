@echo off
setlocal
cd /d "%~dp0"
title Tu Barrio Street Racing
if not exist "node_modules\vite\bin\vite.js" (
  call npm.cmd ci
  if errorlevel 1 goto failed
)
if not exist "dist\index.html" (
  call npm.cmd run build
  if errorlevel 1 goto failed
)
echo Deja esta ventana abierta mientras juegas. Para salir pulsa Ctrl+C.
call npm.cmd run preview -- --host 127.0.0.1 --port 4174 --strictPort --open
if errorlevel 1 goto failed
exit /b
:failed
echo No se pudo iniciar el juego. Comprueba Node.js 24 y npm.
pause
exit /b 1
