@echo off
rem Resuelve la raiz desde la ubicacion de este archivo.
set "ROOT=%~dp0"

if not exist "%ROOT%chaski\infra\compose.yaml" (
  echo ERROR: no encuentro "%ROOT%chaski\infra\compose.yaml"
  echo Verifica que este archivo este en la raiz del repositorio Chaski.
  goto :fin
)
if not exist "%ROOT%.env" (
  echo ERROR: no encuentro "%ROOT%.env"
  goto :fin
)

cd /d "%ROOT%"

echo [1/4] Levantando Docker...
docker compose -p chaski-local --env-file .env -f chaski\infra\compose.yaml up -d
if errorlevel 1 (
  echo ERROR: docker compose fallo. Esta abierto Docker Desktop?
  goto :fin
)

echo [2/4] Revisando Ollama...
curl -s -m 2 http://127.0.0.1:11434/api/tags >nul 2>&1
if errorlevel 1 (
  where ollama >nul 2>&1
  if not errorlevel 1 start "" /min ollama serve
)

echo [3/4] Iniciando runner...
start "" /min node chaski\scripts\runner.mjs

echo [4/4] Esperando a que todo responda...
for /l %%i in (1,1,45) do (
  curl -s -f -m 2 http://127.0.0.1:7008/api/chaski/health >nul 2>&1 && curl -s -f -m 2 http://127.0.0.1:3000 >nul 2>&1 && (
    echo.
    echo CHASKI LISTO EN http://localhost:3000
    start "" http://localhost:3000
    goto :fin
  )
  timeout /t 2 /nobreak >nul
)
echo No arranco a tiempo. Revisa Docker y la ventana del runner.

:fin
echo.
pause
