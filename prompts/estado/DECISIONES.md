# Registro de decisiones

Las decisiones iniciales D001–D009 están definidas por este plan. La implementación debe confirmar compatibilidad y registrar cualquier cambio con evidencia. No reemplazar decisiones anteriores sin historial.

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
