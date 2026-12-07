# Bloqueos y requisitos pendientes

## Situación vigente al 2026-12-07 (S039)

- **Sin bloqueos activos:** todos los hitos `H00–H14` (`H06.5` `OMITIDO_POR_PERFIL` por D017/D021) están cerrados en estado `HECHO`.
- **Resuelto en S039:**
  - PR #2 de `mscgh-poc/chaski-demo-items-v2` fusionado por el usuario (`cf68a2e000144abb9d4d2bd2dfa29bc1a9123f70`). *(Nota honesta de laboratorio: al operar con una única cuenta GitHub `lightbluedev05` en la demo, la fusión la realizó el administrador del repositorio.)*
  - Instalado PowerShell `7.7.0` (`pwsh`) en el host con `kind-chaski-lab`, ejecutado el cierre E2E real `merge → dev HEALTHY → OWASP ZAP Baseline+API Scan PASS → qa HEALTHY → aprobación distinta approver → prod-local HEALTHY → métricas H13 OK` y `chaski:verify --require-kind`.

## Situación histórica al 2026-12-06 (S038)

- **PR #2 de `mscgh-poc/chaski-demo-items-v2` pendiente de revisión humana:** sigue abierto (`merged: false`, `mergeable_state: blocked`), esperando aprobación y fusión por una persona autorizada conforme a la regla de rama. La IA no autoaprueba ni autofusiona.
- **Entorno `kind` / PowerShell 7.3+ ausente en este host Windows:** el equipo actual ejecuta Windows PowerShell `5.1.26100.9818` (sin `pwsh 7.3+`) y no tiene instalado `kind.exe` (`chaski/runtime/kind/admin.yaml` ausente). Por ello `chaski:verify` reporta `kind-cluster` como `BLOCKED` de forma explícita y `H08`, `H09` y la cohorte de despliegues `prod-local` de `H13` permanecen `PARCIAL` hasta validar el merge real sobre un host con `pwsh 7.3+` + `kind`.
- **Resuelto en S038:** runner local habilitado, Ollama `llama3.2:latest` probado en vivo, `gateway-smoke.ps1` reparado con HTTP real, publicación de `chaski-apiops`/`chaski-function` corregida y H06–H07/H10–H12/H14 verificados en este equipo.

H08.3: la demo v2 carece de merges y el trabajador devuelve NO_RELEASE. Para el caso positivo queda revisar y fusionar el PR #2 de la demo v2 siguiendo su protección. Los tests con fixtures no sustituyen esa prueba.

S026 resolvió la falta de protección de la demo v2 y verificó el estado pending. S028 comprobó el hold ligado a un release local de dev. El despliegue tras merge queda para H08.3.

## Actualización del 4 de diciembre de 2026

Docker y OIDC operativos; la base sí contiene pipelines, el runner está habilitado y GitHub recibe sus status. Ver S025 para los cuatro SHA. La regla de protección de main en la demo v2 está ausente (HTTP 404); revisar su configuración para demostrar enforcement. Ollama no responde en 11434.

B004 RESUELTO: identidad/publicación verificadas. B005 RESUELTO con alternativa gratuita: demo pública y protección VERIFIED por GET. La limitación del repo privado se conserva como historial; no bloquea el desarrollo ni requiere planes de pago o credenciales nuevas.

## B005 · Protección de rama privada no disponible — RESUELTO CON DEMO PÚBLICA

- Fecha: 2026-11-30, H04.3.
- Comprobación real: GET de protección de `main` en `mscgh-poc/chaski-demo-items-h04`, HTTP 403 por plan GitHub.
- Efecto histórico: protección privada UNAVAILABLE. Escritura de PR/status sigue pendiente de validación; emisor de calidad pendiente H06.
- Resolución D016/S009: demo pública `chaski-demo-items-free`, GET protección 200 y VERIFIED (1 aprobación, admins incluidos, stale reviews descartadas, force-push/borrado denegados). Sin cambios de visibilidad en repos anteriores. Evidencia H04-free/protection.json y `bloqueante/02_PROTECCION_RAMA.md`.

## B004 · Configuración GitHub ausente — RESUELTO

Resuelto en S008: token configurado, identidad verificada y publicación privada real completada. El registro siguiente conserva el diagnóstico inicial.

- Fecha: 2026-11-30, H04.1.
- Comprobación: presencia de variables en entorno y `.env`, sin imprimir valores; owner/token/prefijo ausentes. El perfil tiene `chaski.github.enabled: false`.
- Intento: `node chaski/scripts/github-preflight.mjs` con login OIDC real de operator; API devuelve DISABLED, CLI código 1 esperado y todas las capacidades de escritura PENDING.
- Trabajo independiente: adapter backend con validación de owner/prefijo, timeout, redacción, autorización operador y pruebas FIXTURE_TEST positivas/negativas.
- Efecto: no se ha publicado repo, comprobado permisos remotos ni configurado protección. H04 PARCIAL; H04.2/H04.3 pendientes.
- Resolución: completar en `.env` los campos `APP_CONFIG_chaski_github_*` documentados en `.env.example`, con owner/prefijo autorizados. No enviar el token por chat. Validar preflight real y luego implementar bootstrap idempotente antes de publicar.

## Datos que podrían requerirse en su momento

| Dato                                      | Cuándo  | ¿Impide comenzar H01? |
| ----------------------------------------- | ------- | --------------------- |
| GitHub owner y token en entorno           | H04     | No                    |
| RAM/CPU/disco y Docker                    | H00–H01 | No; diagnosticado     |
| Credenciales locales generadas            | H02     | No                    |
| Modelo Ollama y recursos suficientes      | H10     | No                    |
| Capacidad de protección de rama en GitHub | H04–H06 | No                    |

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

## Resuelto 2026-12-02 · Servicios locales H06.4/H07

Docker Linux y la pila `chaski-local` ya están saludables. Frontend/backend y discovery
OIDC comprobados; 15 pruebas H06/H07 pasan dentro del contenedor. El registro siguiente
describe el bloqueo anterior, ya resuelto. Pendiente validar login y status GitHub real.

- Docker Desktop no está disponible en el entorno (`dockerDesktopLinuxEngine` ausente); PostgreSQL 5433 y backend 7008 tampoco escuchan.
- Impacto limitado a migración aplicada en backend activo, smoke de job real, reinicio y status GitHub PASS/FAIL.
- Código, TypeScript, lint y pruebas dirigidas continúan sin esos servicios. Instrucciones para reanudar: [H06_H07_VALIDACION_SERVICIOS_LOCALES.md](../../bloqueante/H06_H07_VALIDACION_SERVICIOS_LOCALES.md).

## Situación vigente H07–H11 · 2026-12-02

[Informe consolidado](../../bloqueante/RESUMEN_H07_H11.md): Docker recuperado y
OIDC/migraciones/UI comprobados. Faltan runs reales del runner en esta base y modelo
Ollama local configurado; el informe distingue estos requisitos del trabajo de
implementación pendiente que corresponde al agente. No requiere planes de pago.