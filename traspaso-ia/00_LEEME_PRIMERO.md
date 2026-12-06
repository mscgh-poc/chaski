# Traspaso de Chaski para otra IA

Este paquete permite retomar el proyecto sin acceso a conversaciones anteriores. Fuente revisada: rama `main`, commit `ee9c58b` (`2026-12-06`). Antes de cambiar código, actualizar el checkout con `git pull --rebase origin main` y leer el `AGENTS.md` raíz y `prompts/00_REGLAS_DE_TRABAJO.md`.

## Orden recomendado

1. [Estado actual](01_ESTADO_ACTUAL.md): qué está HECHO, en curso, parcial o pendiente.
2. [Plan de trabajo](02_PLAN_POR_HITO.md): tareas concretas restantes y orden sugerido.
3. [Bloqueos y aportes](03_BLOQUEOS_Y_APORTES.md): qué depende del usuario, terceros o entorno.
4. [Runbook local](04_RUNBOOK_LOCAL.md): arranque y validaciones seguras en Windows/Docker.
5. [Prompt de continuidad](05_PROMPT_PARA_LA_IA.md): instrucción lista para iniciar otra sesión.

## Regla de honestidad

El proyecto no está terminado. H00–H05 constan como HECHO en el tablero; H06–H07 EN_CURSO, H08–H13 PARCIAL y H14 PENDIENTE. Una prueba unitaria, una fixture o una simulación etiquetada no demuestra un recorrido integral real. Consultar siempre el tablero y los registros de sesión vigentes: el informe histórico `bloqueante/RESUMEN_H07_H11.md` puede contener estados de sesiones anteriores.

## Rutas clave

- Estado: `prompts/estado/ESTADO.md`, historial: `prompts/estado/SESIONES.md`.
- Contratos y APIs: `prompts/04_CONTRATOS_Y_DATOS.md`.
- Docker: `chaski/docs/docker-local.md`; Kubernetes: `chaski/docs/kubernetes-local.md`.
- Gate/evidencia: `chaski/docs/calidad.md`, `chaski/docs/evidencias.md`.
- Requisitos de pruebas: `prompts/07_PRUEBAS_Y_EVIDENCIAS.md`.
- Demo: `prompts/09_GUIA_DEMO_Y_ENTREGA.md`.
- Informe extenso: `bloqueante/RESUMEN_H07_H11.md`.

Nunca copiar `.env`, tokens, credenciales, datos de volúmenes o evidencia cruda sensible a un PR, issue, prompt externo o paquete final.
