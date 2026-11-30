# Bloqueos y requisitos pendientes

No hay bloqueos externos que impidan continuar. B002 quedó resuelto en H01.2 al preparar Node compatible e instalar las dependencias del checkout. El primer snapshot aún no está bajo Git, según confirmó el usuario; no se requieren consultas de commits ahora.

## Datos que podrían requerirse en su momento

| Dato | Cuándo | ¿Impide comenzar H01? |
|---|---|---|
| GitHub owner y token en entorno | H04 | No |
| RAM/CPU/disco y Docker | H00–H01 | No; diagnosticado |
| Credenciales locales generadas | H02 | No |
| Modelo Ollama y recursos suficientes | H10 | No |
| Capacidad de protección de rama en GitHub | H04–H06 | No |

## Registro de condiciones detectadas

### B001 · Checkout inicial sin metadata Git — CERRADO

- Fecha/subtarea: 2026-11-29, H00.1.
- Evidencia: los comandos Git consultados devolvieron código 128 porque no existe `.git` en esta carpeta.
- Contexto confirmado por el usuario: es la primera versión local y todavía no se ha subido a un repositorio GitHub. No se necesitan consultas de commits para avanzar ahora.
- Efecto: no hay SHA, rama, remotes ni estado versionado que registrar. No se inicializó Git.
- Estado: CERRADO; no bloquea H01.

### B002 · Node fuera de engines y dependencias no instaladas — CERRADO

- Fecha/subtarea: 2026-11-29, H00.3.
- Evidencia: Node `v22.17.0`; root `package.json` requiere `^24.15.0 || ^26.13.0`. No existen `node_modules` ni `packages/app/node_modules`.
- Efecto: `chaski:dev` se detiene antes de lanzar procesos; no se pudo instalar dependencias, validar configuración con Backstage CLI ni iniciar app/backend.
- Resolución: Node.js portátil 24.22.0 x64, verificado con SHA-256 oficial; Yarn 4.13.0 ejecutó instalación y luego `install --immutable` con código 0. `chaski:doctor`, config checks, build, pruebas y arranque reales pasan.
- Evidencia: `chaski/evidence/dev-sessions/H01.2-H01.3/verification.md`. El Node portátil reside bajo `%LOCALAPPDATA%`, fuera del repositorio.
- Estado: CERRADO en H01.2.

### B003 · Puertos de referencia ocupados — CONDICIÓN OPERATIVA

- Fecha/subtarea: 2026-11-29, H00.2.
- Evidencia: listeners observados en 5432, 7007 y 11434; no se detuvo ningún proceso.
- Resolución: perfil Chaski usa PostgreSQL en 5433, backend 7008 y frontend 3000; los tres se comprobaron libres antes del arranque. PostgreSQL Chaski ahora ocupa 5433 como corresponde. Ningún proceso ajeno fue detenido.
- El listener 11434 no confirma Ollama ni un modelo disponible.
- Estado: CERRADO para H01.1; revisar de nuevo cada puerto en su hito correspondiente.
