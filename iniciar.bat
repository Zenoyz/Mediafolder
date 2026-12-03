@echo off
setlocal
cd /d "%~dp0"

if not exist ".env" (
  copy ".env.example" ".env" >nul
  echo Se creo .env. Configura JWT_SECRET y las contrasenas locales antes de continuar.
  pause
  exit /b 1
)

findstr /c:"SET_ME_FIRST" .env >nul
if not errorlevel 1 (
  echo Configura JWT_SECRET con un valor aleatorio de al menos 32 caracteres en .env.
  pause
  exit /b 1
)

findstr /c:"SET_A_LOCAL_ADMIN_PASSWORD" .env >nul
if not errorlevel 1 (
  echo Configura DEMO_ADMIN_PASSWORD en .env antes de continuar.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Instalando dependencias...
  call npm ci
  if errorlevel 1 goto error
)

call npm run seed
if errorlevel 1 goto error

start "Mediafolder - Servidor" /D "%~dp0" cmd /k "npm start"
timeout /t 3 /nobreak >nul
start "" "http://localhost:3000"
echo.
echo Mediafolder se esta ejecutando. Cierra la ventana del servidor para detenerlo.
timeout /t 5
exit /b 0

:error
echo.
echo No se pudo iniciar Mediafolder. Revisa el mensaje anterior.
pause
exit /b 1
