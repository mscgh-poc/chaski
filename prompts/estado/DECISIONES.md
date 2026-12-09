# Registro de decisiones

## Actualización del 4 de diciembre de 2026

Aplicación de D020/D021 en S025: mínimos de BusyBox 1.37.0-r32 y bibliotecas OpenSSL 3.5.10-r0 en el runtime del microservicio. Trivy confirmó la resolución sobre el SHA parcheado. El SHA anterior conserva su FAIL.

Las decisiones iniciales D001–D009 están definidas por este plan. La implementación debe confirmar compatibilidad y registrar cualquier cambio con evidencia. No reemplazar decisiones anteriores sin historial.

### D022 · Vista de revisión de PR y asistencia IA con aprobación humana

- 2026-12-09, a solicitud del usuario: la portada debe mostrar la PR, sus cambios y fallos en vez de exponer primero el tablero técnico.
- La vista consulta título, commits y archivos/diffs bajo autorización para repositorios registrados y accesibles. Muestra el resultado REAL_LOCAL y permite descargar su evidencia.
- La asistencia usa exclusivamente Ollama local y solo propone un diff. La persona lo revisa y confirma antes de crear un PR borrador basado en el head original y dirigido a la rama original. No modifica la PR original ni hace merge/autodespliegue.
- Se conservan los guardrails H10: no modificar tests, políticas ni CI; hasta 3 archivos y 50 líneas en `src/*.ts`. Las herramientas operativas existentes siguen accesibles en una sección plegada.
- Validación (2026-12-09): 9 pruebas backend de la vista, 9 de `assistance.test.ts` y 3 frontend dirigidas pasan; builds de los dos plugins y de la app pasan. El esquema produjo un diff no vacío con un prompt sintético local. La imagen se reconstruyó y Backstage volvió a `healthy`; `/` responde HTTP 200. No se validó una sesión autenticada del navegador ni una propuesta sobre una PR real.
- Incidencia S041: `llama3.2:latest` respondió con un campo `diff` vacío al usar solo formato JSON libre. Se añadió un esquema con `diff` obligatorio no vacío y un ejemplo de diff; ahora los errores indican si falla la conexión, el formato o los guardrails. No se rebajaron límites ni se aplica una propuesta sin confirmación.
- Incidencia S042: una PR real produjo `422` con `Ruta o cabecera no permitida` (diff hacia archivo de test o fuera del formato). Se añadió un único reintento local cuando falla la validación del diff, con instrucciones explícitas para no editar tests. La segunda respuesta vuelve a pasar por los guardrails originales; nunca se aceptan rutas prohibidas como fallback.

### D021 · Integración de líneas paralelas (main `dd2420e` + rama `chaski/s010-h04-h05`)

- 2026-12-01. Dos integrantes trabajaron en paralelo desde `8f81d93` sin sincronizar. Se integra con *merge* de `origin/main` en la rama local, sin reescribir historia publicada; se conserva el código de ambos.
- Numeración: las decisiones locales D017–D019 pasan a D018–D020 (la D017 de main se mantiene); las sesiones paralelas de main se registran como S010b/S011b; la migración del runner pasa a `20261207000000_runner.js` para ordenarse después de simulaciones y exportaciones.
- H06: el pipeline real local (runner Docker no registrado en GitHub, Semgrep/Trivy/Gitleaks, sin Sonar, sin coste) ya estaba implementado y verificado (D018–D020) y respeta las restricciones de D017. Es la ruta del gate H06. El laboratorio SIMULATED de D017 se conserva como complemento demostrativo etiquetado: no publica status ni autoriza despliegues. H06 queda EN_CURSO por subtareas reales, no «HECHO por perfil demo».
- El evaluador puro `gate.ts` de main se reutilizará en H06.4 alimentado con resultados reales del runner, en lugar de duplicarlo.
- H05 se marca HECHO con la verificación real de reinicio/concurrencia (S012). H07 conserva el avance PARCIAL de main.
- Práctica acordada: `git pull --rebase` antes de empezar, una rama por bloque de trabajo y PR hacia `main`; no commitear directo en `main`.

### D020 · Template microservice-v2 con imagen de ejecución endurecida

- 2026-11-30, a pedido del usuario tras D019. La etapa final del Dockerfile instala versiones mínimas corregidas (`musl>=1.2.6-r3`, `musl-utils>=1.2.6-r3`, `zlib>=1.3.2-r1`; el build falla si no existen) y elimina npm, corepack y yarn del runtime. No se rebajó ningún umbral.
- Resultado real: imagen de referencia de 9 HIGH a 0 HIGH/CRITICAL; el servicio arranca con sistema de solo lectura y UID 1000.
- Versionado: nuevas reservas `microservice-v2`; el hash de petición se recalcula con la versión guardada, así una reserva v1 sigue siendo idempotente. Una operación COMPLETED responde con su resultado antes de comparar fuentes (no escribe en remoto), por lo que cambiar el skeleton no rompe replays históricos. La política admite ambas versiones con los mismos comandos.
- Límite: `apk --upgrade` con mínimos no fija la versión exacta futura; el digest de la imagen construida queda registrado por SHA.

### D019 · Escáneres locales fijados, reglas propias y severidad explícita

- 2026-11-30, H06.3. Semgrep con conjunto propio versionado (6 reglas Node/TS con `chaski-severity`), sin descargar reglas del registro: reproducible y sin red. Ampliar reglas es un cambio revisable de la política.
- Trivy cubre SCA (lockfile), IaC (Dockerfile/Helm) e imagen; base en volumen local con vigencia máxima de 72 h. Gitleaks recorre toda la historia alcanzable del clon completo.
- Escáneres sobre el checkout limpio, antes de instalar dependencias, para no confundir `node_modules`/`dist` con el código del servicio; la imagen se escanea después de construirla.
- Hallazgo real S015: la imagen de referencia (`node:24.22.0-alpine` + npm empaquetado) tiene 9 HIGH con corrección disponible (musl, zlib, brace-expansion, undici). Con el perfil estricto el gate la bloqueará; no se rebaja el umbral. Remediación pendiente de decisión: endurecer la etapa final del template (nueva versión) o campaña H11.

### D018 · Runner local separado, sin dependencias y sin credenciales SCM

- 2026-11-30, H06.1. El runner es `packages/chaski-runner` en Node puro (ESM, `node:test`), para no ampliar el lockfile ni el build de Backstage; solo registra el workspace.
- Jobs del runner = filas `engine_job` con `capability`; el consumidor interno solo toma `capability IS NULL`. Se reutilizan leases, intentos y fencing de H05 en lugar de otra cola.
- Autenticación propia (`chaski.runner.token`, comparación en tiempo constante), independiente de sesiones de usuario y del PAT. El backend entrega referencias validadas; el runner revalida forma de URL, owner, SHA y tipo.
- Checkout de demos públicas sin credenciales (D016) y con configuración git aislada; clon completo para cubrir historia en Gitleaks. Contenedor `node:24.22.0-alpine` por digest, sin red, root de solo lectura, sin capacidades, usuario 1000 y límites fijos.
- Alternativas descartadas: GitHub Actions alojado (fuera del alcance local), Docker-in-Docker o socket montado (rompe el aislamiento), runner dentro del backend (mezcla credenciales).

### D017 · Demo económica con simulación explícita — política vigente

- El usuario cambia la prioridad: acepta y prioriza simulaciones para evitar complejidad y consumo de recursos. Sustituye la prohibición de simulaciones de D016; se mantienen Free Tier, seguridad y documentación sincronizada.
- No montar runner propio en GitHub ni instalar Sonar. El diseño anterior proponía un runner local, no un self-hosted runner registrado en GitHub; deja de ser requisito del perfil demo.
- Mantener reales repositorios, catálogo, protección y motor ya operativos. Para calidad, usar escenarios deterministas de éxito, fallo y error con origen SIMULATED, sin atribuir ejecución a Sonar/Semgrep/Trivy/Gitleaks.
- Separar decisión simulada de gate real y métricas reales. Nunca publicar chaski/quality-gate=success ni autorizar despliegues reales con datos simulados. H07 puede sellar/exportar evidencia de simulación, etiquetada como tal; integridad del archivo no demuestra que se ejecutó un scanner.
- Los criterios originales de H06 real quedan fuera del perfil demo por decisión explícita, no como trabajo cumplido. La demo simulada y H07 continúan pendientes de integración; no se reclasifican automáticamente como HECHO.

### D016 · Free Tier, demos públicas y documentación sincronizada

- Instrucción permanente del usuario, 2026-11-30, aplicable a todos los hitos. Priorizar opciones gratuitas funcionales y ejecución libre/local; no proponer pago ante alternativa gratuita, no simular producto ni introducir servicios de pago.
- Nuevas reservas y template usan `public`. La migración conserva `private` en operaciones anteriores para no exponer su historial al reintentar. `mscgh-poc/chaski` mantiene su visibilidad; una demo pública nueva permite validar la protección gratuita sin convertir ningún repo existente.
- Fuentes exportables acotadas y rechazo previo de tokens conocidos/claves privadas. No se exponen credenciales en registros ni resultados.
- Código, configuración, pruebas y Markdown se actualizan durante cada cambio. AGENTS.md y el prompt maestro conservan estas reglas para futuras sesiones.
- Protección de la demo mediante CLI de operador con lectura posterior; no sustituye el emisor de calidad H06 ni atribuye resultados de fixtures a GitHub real.

### D015 · Publicación Git recuperable dentro de Scaffolder

- La acción Chaski delega al backend con identidad del usuario. Se usa API Git (árbol, commit y ref sin force) en lugar de la acción estándar publish:github para recuperar efectos remotos y registro pendiente sin repetir push ni adoptar repos ajenos. Desviación explícita del mecanismo preferido de H04; se reutilizan Scaffolder, Auth y servicio Catalog.
- Índices únicos y lock de fila PostgreSQL serializan operaciones. Descripción del repo y .chaski-bootstrap.json vinculan efectos a operationId/sourceHash. PARTIAL conserva fase/error redactado, sin eliminar repos.
- Catalog registra URL inmutable por SHA. El seguimiento de futuros commits es posterior. Bootstrap no aprueba calidad ni habilita promociones.

| ID | Decisión inicial | Razón |
|---|---|---|
| D001 | Mantener raíz del clon Backstage con prompts/ | Estructura indicada por el usuario |
| D002 | Plugins Backstage y un runner separado | Reutilización y ejecución aislada |
| D003 | PostgreSQL outbox/cola | EDA durable con infraestructura mínima |
| D004 | Polling GitHub real | Sin endpoint público ni túnel |
| D005 | kind y GitOps local | Kubernetes real sin aprovisionar nube |
| D006 | Keycloak local OIDC | Identidad y roles reales para la demo |
| D007 | Política final HIGH/CRITICAL bloqueante | Resolver contradicción SCA del informe de forma estricta |
| D008 | Fix aislado, 50 líneas, reanálisis y revisión | Control humano y prevención de bucles |
| D009 | Evidencias con hashes, sin promesa WORM | Límite verificable del almacenamiento local |

## Plantilla para decisiones nuevas

### D010 · Título

- Fecha, hito y estado: pendiente de registrar.
- Problema y evidencia observada:
- Opciones consideradas:
- Decisión:
- Consecuencias y riesgos reales:
- Archivos/contratos afectados:
- Verificación:

No completar esta plantilla con decisiones ficticias.

### D010 · Perfil explícito de configuración local Chaski

- Fecha, hito y estado: 2026-11-29, propuesta H00, implementada H01.1.
- Problema y evidencia observada: `app-config.yaml` pertenece al scaffold; incluye interpolación de GitHub, SQLite en memoria, entidades demo y configuración guest, mientras el arranque local base debe poder funcionar sin credenciales GitHub y con persistencia local.
- Decisión: `chaski:dev` carga explícitamente base + perfil Chaski para backend y base + perfil frontend separado para la app. La configuración base no exige token GitHub, Chaski deshabilita GitHub y reemplaza las ubicaciones de catálogo demo por lista vacía. PostgreSQL local es requisito del modo desarrollo.
- Consecuencias y riesgos reales: autenticación guest y política temporal de solo lectura se limitan al perfil local; OIDC/RBAC reemplazan este estado en H02. GitHub se habilita en H04.
- Archivos/contratos afectados: `app-config.yaml`, `app-config.chaski.yaml`, `app-config.frontend.chaski.yaml`, scripts de `chaski/`.
- Verificación: Compose config y runtime PostgreSQL saludables; doctor `infra` OK. Inicio de Backstage queda pendiente por Node/dependencias.

### D011 · Separación de entorno frontend/backend en desarrollo

- Fecha, hito y estado: 2026-11-29, H01.1, implementada.
- Problema y evidencia observada: `POSTGRES_PASSWORD` y futuras credenciales GitHub/runner son de backend y no deben llegar al proceso frontend.
- Decisión: el script lanza `backend` y `app` por separado, usa overlays distintos y filtra del entorno frontend variables de secretos, PostgreSQL, runner/webhook.
- Consecuencias y riesgos reales: futuras variables secretas deben coincidir con el filtro del launcher.
- Archivos/contratos afectados: `chaski/scripts/dev.mjs`, `app-config.frontend.chaski.yaml`, `app-config.chaski.yaml`.
- Verificación: sintaxis Node validada y filtro revisado; arranque real pendiente de Node compatible y dependencias.

### D012 · Un database PostgreSQL con esquema aislado por plugin

- Fecha, hito y estado: 2026-11-29, H01.1, implementada.
- Problema y evidencia observada: el perfil base necesita una única base PostgreSQL local y nombres aislados para cada plugin.
- Decisión: usar `backend.database.pluginDivisionMode: schema` sobre la base `chaski`, manteniendo esquemas separados por plugin.
- Consecuencias y riesgos reales: aislamiento lógico por esquema dentro de una base, no aislamiento de usuarios; se podrá ampliar a bases/usuarios separados para servicios Chaski cuando se implemente su plugin.
- Archivos/contratos afectados: `app-config.chaski.yaml`, `.env.example`.
- Verificación: `config:check` pasó y los endpoints consultaron PostgreSQL; migración/semilla sobrevivieron reinicios backend y PostgreSQL en H01.3.

### D013 · Acceso local temporal de invitado en modo solo lectura

- Fecha, hito y estado: 2026-11-29, H01.2–H01.3, temporal hasta H02.2.
- Problema y evidencia observada: el scaffold habilitaba `allow-all` y registraba Scaffolder antes de que existieran los roles de Chaski.
- Decisión: la política temporal devuelve ALLOW solo para permisos cuyo atributo `action` sea `read` y DENY para el resto; Scaffolder no se registra. El frontend Auth usa guest mientras se prepara OIDC local.
- Consecuencias y riesgos reales: guest permite consultar el catálogo durante H01/H02.1, pero no crear ni ejecutar operaciones; se reemplazará en H02.2. El perfil sigue limitado a loopback.
- Archivos/contratos afectados: `packages/backend/src/modules/chaski-read-only-policy.ts`, `packages/backend/src/index.ts`, `packages/app/src/App.tsx`.
- Verificación: smoke obtiene identidad guest, lee las entidades esperadas y consulta `catalog.entity.create`; lectura ALLOW y creación DENY.

### D014 · OIDC y RBAC efectivos, generación local previa a GitHub

- Fecha: 2026-11-30, S005. Sustituye D013 en el arranque actual.
- Política por nombres explícitos; atributos enviados por el cliente no otorgan permisos. Acciones Scaffolder restringidas al generador propio y tareas condicionadas al autor. El generador vuelve a comprobar membership y existencia de owner/sistema en catálogo.
- Login resuelve únicamente Users existentes con annotation OIDC. `prompt: login` permite cambiar de cuenta al volver a entrar; logout revoca refresh OIDC y elimina cookie, sin prometer revocación instantánea de JWT emitidos.
- Primera acción Chaski permanece como módulo pequeño en `packages/backend/src/modules/chaski-generate.ts`, registrado por extensión Scaffolder; podrá extraerse a su workspace al incorporar bootstrap H04. No se introduce otro backend.
- Generados bajo `chaski/runtime/generated/<task-id>` con checkpoint Scaffolder y salida local explícita. La generación no es publicación, gate ni deploy. Lockfile independiente del workload por ser artefacto exportable, manteniendo Yarn 4.13.0.
- Toolchain workload verificada: Node 24.22.0, Fastify 5.12.8, TypeScript 5.9.3, Vitest/coverage-v8 5.1.2, Vite 8.4.0; Helm 3.19.0 mediante contenedor. Imágenes con versión fijada, sin `latest`.
- GitHub preflight solo lee API oficial; no infiere capacidad de crear/proteger repos de un login correcto. GitHub permanece deshabilitado hasta configurar B004 y validar H04 real.
