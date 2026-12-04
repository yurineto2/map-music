@echo off
setlocal
cd /d "%~dp0"
title Map Music Pro - Ambiente Local

echo.
echo ============================================
echo   MAP MUSIC PRO - AMBIENTE LOCAL ISOLADO
echo ============================================
echo.
echo Este modo usa somente Auth e Firestore Emulator.
echo Nao conecta ao Firebase de producao.
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo ERRO: Node.js nao encontrado. Instale Node.js 24 ou superior.
  pause
  exit /b 1
)

node -e "if (Number(process.versions.node.split('.')[0]) < 24) process.exit(1)"
if errorlevel 1 (
  echo ERRO: Esta versao exige Node.js 24 ou superior.
  pause
  exit /b 1
)

if not exist node_modules\firebase-tools (
  echo Instalando dependencias...
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo ERRO ao instalar dependencias.
    pause
    exit /b 1
  )
)

echo Abrindo emuladores Firebase locais...
start "Map Music - Emuladores locais" cmd /k "cd /d ""%~dp0"" && npm run emulator:start"

echo.
echo Aguarde os emuladores iniciarem. Abrindo servidor local...
start "Map Music - Servidor local" cmd /k "cd /d ""%~dp0"" && npx -y http-server -p 8080"

timeout /t 15 /nobreak >nul
start "" "http://127.0.0.1:8080/?emulator=1"

echo.
echo App aberto em http://127.0.0.1:8080/?emulator=1
echo Painel dos emuladores: http://127.0.0.1:4000
echo Para encerrar, feche as duas janelas de terminal abertas.
echo.
pause
