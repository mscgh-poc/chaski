# H04 · Publicación real en GitHub y recuperación de bootstrap

**Dependencias:** H03.  
**Contexto mínimo:** este archivo, `prompts/estado/ESTADO.md`, reglas de trabajo y las secciones pertinentes de 03_ENTORNO_LOCAL.md · 04_CONTRATOS_Y_DATOS.md · 05_SEGURIDAD_Y_GATES.md.

## Objetivo y subtareas

Completar autoservicio: formulario → repositorio real → catálogo. Integración saliente; no requiere nube para alojar Chaski.

Política vigente: nuevos repositorios `mscgh-poc/chaski-demo-*` públicos por defecto para usar GitHub Free. No cambiar la visibilidad de `mscgh-poc/chaski` ni convertir operaciones anteriores al reintentarlas. Buscar alternativas gratuitas ante limitaciones; no proponer planes de pago.

### H04.1 · Preflight y adapter

Implementar comprobación backend de token/owner/prefijo, capacidad de crear repos, contenidos, PR y commit statuses según el tipo de credencial elegido. No asumir que cualquier PAT puede crear un repo de organización o escribir workflows. Documentar los permisos mínimos por operación y verificar respuesta real. No imprimir el token. Si faltan owner/token, mantener integración deshabilitada y validar solo adapter con fixtures claramente marcadas.

### H04.2 · Bootstrap idempotente

Reutilizar acciones GitHub de Scaffolder compatibles. Publicar skeleton, crear rama principal y registrar entidad con URL correcta. Conservar operationId y fases durables. Ante timeout después de crear repo, consultar existencia y ownership antes de reintentar. Si el repo ya existía fuera de esta operación, 409; no sobrescribirlo. Recuperar fallo de catálogo sin borrar repo. Guardar URL real, SHA y templateVersion.

### H04.3 · Protección y validación real

Configurar protección de rama/Ruleset para contexto estable `chaski/quality-gate` y revisión humana cuando la cuenta/plan/permisos lo permitan. No afirmar enforcement antes de leer y verificar la configuración. No hacer el check requerido hasta que pueda publicarse: H06 completará su emisor; mientras tanto mostrar protección en configuración pendiente y no fusionar PR demo.

Crear un repositorio demo dentro del owner/prefijo autorizados usando el formulario, y comprobar archivo de catálogo y ejecución local del código publicado. Permisos insuficientes se muestran como capacidad no disponible; no habilitar merge desde Chaski para rodear esa carencia.

## Criterios de aceptación del hito

- Repo y entidad existen realmente y están vinculados a una sola operación.
- Repetir idempotency key no crea otro repositorio.
- Un fallo de registro se reanuda sin pérdida del repo.
- El estado de protección distingue VERIFIED, UNAVAILABLE y PENDING.
- Sin validación GitHub real este hito queda PARCIAL, aunque tests del adapter pasen.

## Cierre de cada sesión

Continuar por unidades verificables mientras exista trabajo autorizado e independiente (AGENTS.md vigente). Guardar evidencia de la comprobación y actualizar estado, decisiones y bloqueos. Indicar el siguiente ID concreto. Si una aceptación depende de credenciales o hardware ausentes, marcarla pendiente; no fabricar un resultado ni completar otro hito para ocultar el bloqueo.
