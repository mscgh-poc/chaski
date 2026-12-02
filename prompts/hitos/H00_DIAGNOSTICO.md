# H00 · Diagnóstico del checkout y plan de integración

**Dependencias:** Ninguna.  
**Contexto mínimo:** este archivo, `prompts/estado/ESTADO.md`, reglas de trabajo y las secciones pertinentes de 02_ARQUITECTURA.md · 03_ENTORNO_LOCAL.md.

## Objetivo y subtareas

Identificar exactamente la base de código, el sistema de plugins y las capacidades del equipo. Esta es la única sesión que realiza todo el hito; no implementar módulos de producto todavía.

### H00.1 · Inspeccionar sin modificar

Leer instrucciones aplicables, `git status --short`, remotes redactados, SHA/branch, `package.json`, lockfile, workspaces y archivos de configuración. Registrar si es upstream completo, fork o aplicación consumidora. Inspeccionar el frontend real y el arranque backend; identificar APIs legacy/nuevas, plugins habilitados y dependencias que exigen servicios externos.

### H00.2 · Comprobar entorno y alcance

Ejecutar consultas de versión: Node, Yarn, Git, Docker, Compose, WSL/Linux, kind/kubectl/Helm si existen. Medir RAM/disco disponibles sin instalar herramientas ni levantar toda la pila. Comprobar solo presencia de variables de entorno, nunca imprimir valores. El owner GitHub puede quedar pendiente hasta H04. Identificar puertos ocupados sin detener procesos.

### H00.3 · Registrar integración concreta

Crear `chaski/docs/diagnostico-inicial.md` con SHA, nombres de workspaces, versiones exactas, sistema de frontend, backend, rutas de extensión, comando de inicio válido y bloqueos. Definir cómo se seleccionará el perfil Chaski para que plugins de ejemplo cloud no impidan arrancar. Registrar decisiones en `prompts/estado/DECISIONES.md`. Diseñar el comando `chaski:doctor` que se implementará en H01.

No ejecutar `create-app` dentro de la raíz ni actualizar todo Backstage. Si hay incompatibilidad del checkout, proponer resolución acotada con evidencia; nunca cambiar de versión de framework de forma silenciosa.

## Criterios de aceptación del hito

- Diagnóstico distingue hechos observados de recomendaciones; incluye SHA y rutas reales.
- Hay un mapa preciso frontend/backend y un modo de arranque previsto.
- El estado indica H01.1 como siguiente tarea o un bloqueo concreto.
- No se modificó lógica de negocio ni se borraron cambios del usuario.

## Cierre de cada sesión

Continuar por unidades verificables mientras exista trabajo autorizado e independiente (AGENTS.md vigente). Guardar evidencia de la comprobación y actualizar estado, decisiones y bloqueos. Indicar el siguiente ID concreto. Si una aceptación depende de credenciales o hardware ausentes, marcarla pendiente; no fabricar un resultado ni completar otro hito para ocultar el bloqueo.
