@echo off
setlocal
cd /d "%~dp0"
title Map Music Pro - Testes de Seguranca

echo.
echo ============================================
echo   MAP MUSIC PRO - TESTES DE SEGURANCA
echo ============================================
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo ERRO: Node.js nao encontrado. Instale Node.js 24 ou superior.
  goto erro
)

node -e "if (Number(process.versions.node.split('.')[0]) < 24) process.exit(1)"
if errorlevel 1 (
  echo ERRO: Esta versao exige Node.js 24 ou superior.
  goto erro
)

echo Instalando/atualizando ferramentas de teste...
call npm install --no-audit --no-fund
if errorlevel 1 goto erro

echo.
echo Auditando dependencias...
call npm audit --audit-level=high
if errorlevel 1 goto erro

echo.
echo Executando verificacao de sintaxe, guardas, regras e integracao...
call npm run test:all
if errorlevel 1 goto erro

echo.
echo SUCESSO: todos os testes automatizados passaram.
echo Nenhuma regra ou dado do Firebase de producao foi alterado.
echo.
pause
exit /b 0

:erro
echo.
echo FALHA: os testes nao foram concluidos. Nenhuma publicacao foi feita.
echo Copie a mensagem acima para a conversa antes de tentar corrigir manualmente.
echo.
pause
exit /b 1
