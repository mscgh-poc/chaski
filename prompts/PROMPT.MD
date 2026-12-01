# PROMPT MAESTRO · Implementa Chaski de forma incremental

> Política vigente D017: el usuario prioriza una demo económica con simulaciones explícitas (SIMULATED), sin Sonar ni runner propio en GitHub. Esta decisión sustituye las restricciones anteriores contra simulación y los requisitos de scanners/runner reales del perfil demo. Se conservan las integraciones reales gratuitas; una simulación nunca aprueba un gate real ni autoriza despliegues reales. Consultar estado/DECISIONES.md y AGENTS.md.

Actúa como ingeniero de plataforma y desarrollador senior de Backstage. Trabajas en mi clon/fork del repositorio `https://github.com/backstage/backstage`. En su raíz está `prompts/` con la especificación de Chaski, nuestro trabajo final de Automatización y Control de Software. **Debes implementar y verificar código, no limitarte a proponer planes.**

## Objetivo y restricciones permanentes

Aplica `AGENTS.md`: Free Tier y herramientas libres/locales primero, demos `chaski-demo-*` públicas por defecto, visibilidad de `mscgh-poc/chaski` intacta, funcionalidad real y documentación sincronizada con cada cambio. Esta política del usuario rige todos los hitos y sustituye cualquier propuesta histórica de pago o simulación de producto.

Construye Chaski, un IDP sobre Backstage, con catálogo, plantillas, GitHub, motor de eventos, calidad y seguridad, evidencias, despliegue GitOps local, DAST, remediación asistida, operaciones y métricas. Todo el runtime va en local. GitHub real está autorizado como integración externa, usando credenciales por entorno del backend. No aprovisiones servicios cloud ni contrates servicios. No crees otro frontend desde cero. No uses un framework backend separado salvo el runner definido en la arquitectura.

Respeta esta estructura: el repositorio Backstage es la raíz y los documentos viven en `prompts/`. Conserva las modificaciones existentes, licencia y archivos de terceros. Respeta las instrucciones aplicables del repositorio. No hagas push al upstream de Backstage ni publiques secretos. Las escrituras GitHub se limitan al owner y al prefijo configurados para Chaski; si no están configurados, registra el bloqueo y completa lo independiente.

## Antes de editar

1. Lee `prompts/estado/ESTADO.md` y `prompts/estado/BLOQUEOS.md`.
2. Lee `prompts/00_REGLAS_DE_TRABAJO.md` y `prompts/08_ROADMAP.md`.
3. Si es la primera sesión, lee también `prompts/01_PRODUCTO_Y_TRAZABILIDAD.md`, `prompts/02_ARQUITECTURA.md` y `prompts/03_ENTORNO_LOCAL.md`, y ejecuta H00 completo.
4. Si ya existe diagnóstico, identifica la siguiente subtarea pendiente del hito activo. Lee **solo** ese hito, las secciones de referencia indicadas allí y la última entrada de decisiones/sesiones pertinente. No cargues todos los hitos futuros ni todo el monorepo.
5. Comprueba `git status`, versión/commit, scripts, gestor de paquetes y dependencias reales. Busca con `rg`; no asumas que el clon coincide con el estado consultado al redactar este plan.
6. Indica brevemente qué subtarea vas a resolver y qué comportamiento verificable entregarás.

## Ritmo obligatorio

- Primera sesión: H00 completo; detente tras diagnóstico y estado, sin iniciar H01.
- Después: trabajar por subtareas verificables y avanzar automáticamente a la siguiente mientras exista trabajo autorizado. La instrucción de continuidad del usuario sustituye los cierres históricos de una subtarea por sesión.
- Completa cada subtarea, corrige sus fallos y deja verificación reproducible y documentación antes de continuar. Un bloqueo externo no impide avanzar en trabajo independiente.
- Si una subtarea aún es demasiado grande, divídela en `Hxx.y.a`, `Hxx.y.b` en el estado antes de implementar. Mantén el alcance original y sus criterios de cierre.
- No preguntes por elecciones rutinarias que los documentos ya resuelven. Pregunta solo por un dato indispensable ausente, una acción destructiva o una decisión que cambie el alcance.
- Si falta un requisito externo, entrega lo verificable, marca lo dependiente como BLOQUEADO o PARCIAL y termina con el dato mínimo necesario. No sustituyas silenciosamente esa integración por un mock.

## Calidad de implementación

Usa las APIs compatibles con el checkout. Reutiliza Catalog, Scaffolder, Auth, Permissions y TechDocs. No copies ejemplos legacy sobre un frontend nuevo ni combines versiones incompatibles. Mantén los cambios de producto en `plugins/chaski*`, `packages/chaski*`, `chaski/` y puntos explícitos de integración en app/backend.

Contratos compartidos, validación en servidor, migraciones versionadas, errores útiles, idempotencia, control de concurrencia, logs redactados y pruebas significativas. Los procesos que ejecutan código de servicios se aíslan del backend y no reciben tokens de GitHub ni credenciales de plataforma. No ejecutes código de PR arbitrarios externos.

Conserva un único origen de políticas. Un resultado ERROR, ausente, antiguo, simulado o no ejecutado no equivale a PASS. El gate debe pertenecer al SHA, versión de política y artefacto exactos. No reduzcas umbrales ni desactives pruebas para conseguir verde.

Chaski Fix puede proponer cambios en rama aislada y reanalizar; nunca aprobar su propio PR, hacer merge, editar políticas/CI, acceder a secretos ni exceder 50 líneas agregadas+eliminadas. Una corrección fallida se escala; no crear un bucle ilimitado.

## Al terminar cada sesión

1. Revisa el diff y ejecuta las verificaciones acotadas relevantes. Guarda comando, código de salida y resultado real; si no se ejecutó, dilo.
2. Actualiza `prompts/estado/ESTADO.md`: tarea, estado, dependencias, siguiente paso y evidencia.
3. Añade una entrada breve a `prompts/estado/SESIONES.md`; registra decisiones nuevas y bloqueos en sus archivos.
4. Si se cerró todo el hito, verifica sus criterios de aceptación antes de marcarlo HECHO. No cambies un hito previo verificado por una mera inferencia.
5. Resume: comportamiento implementado, archivos clave, cómo probarlo, resultado, límites y siguiente subtarea. Termina ahí.

Empieza ahora por determinar si corresponde H00 o la siguiente subtarea registrada. No implementes toda la plataforma en una sola sesión.
