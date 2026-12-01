# Entorno local y configuración

> Política vigente D017: el usuario prioriza una demo económica con simulaciones explícitas (SIMULATED), sin Sonar ni runner propio en GitHub. Esta decisión sustituye las restricciones anteriores contra simulación y los requisitos de scanners/runner reales del perfil demo. Se conservan las integraciones reales gratuitas; una simulación nunca aprueba un gate real ni autoriza despliegues reales. Consultar estado/DECISIONES.md y AGENTS.md.

## Sistema de trabajo

En Windows, usar WSL2 con una distribución Linux y Docker Desktop integrado con ella. Guardar el clon dentro del filesystem Linux para evitar penalizaciones de I/O. Ejecutar los comandos Bash desde WSL2, no desde CMD. Mac/Linux pueden usar el mismo diseño ajustando Docker, puertos y arquitectura de imágenes.

H00 registra RAM/CPU/disco disponibles, arquitectura, Docker, Node y Yarn. Como presupuesto orientativo de planificación: núcleo con 12–16 GB de RAM disponibles para la pila; perfil con SonarQube, modelo local y Kubernetes concurrentes puede necesitar 24–32 GB o más. **No son mínimos garantizados ni mediciones del equipo del usuario.** Ejecutar escaneos en serie, descargar previamente imágenes y medir picos. Nunca convertir falta de RAM en un falso resultado de seguridad.

No fijar Node desde este documento. Usar `engines`, `.nvmrc`/equivalente, `packageManager` y `yarn.lock` del checkout. H00 registra versiones exactas. Instalar versiones compatibles de kind, kubectl, Helm, Docker Compose y escáneres con checksums/digests cuando estén disponibles.

## Perfiles

| Perfil | Procesos activos | Momento |
|---|---|---|
| `base` | Backstage app/backend + PostgreSQL | H01 |
| `identity` | Keycloak local | H02; obligatorio para validar roles |
| `quality` | Runner + escáneres efímeros | H06 |
| `k8s` | kind + workloads, reconciliador | H08 |
| `sonar` | SonarQube local y recursos propios | Complemento H06 |
| `llm` | Ollama con modelo previamente descargado | H10 real |
| `functions` | Functions runtime y Azurite | H12 |
| `apiops` | Nginx, API de referencia y validadores | H12 |

El inicio por defecto no levanta todos los perfiles. Registrar combinaciones probadas y modo ahorro de memoria. La demo completa puede activar perfiles por tramo, dejando evidencias y resultados persistidos.

## Puertos de referencia

| Servicio | Puerto host sugerido | Exposición |
|---|---:|---|
| Portal Backstage | 3000 | Solo loopback |
| Backend Backstage | 7007 | Solo loopback |
| PostgreSQL | 5432 si se necesita host | Loopback; red interna entre contenedores |
| Keycloak | 8080 | Loopback |
| SonarQube opcional | 9000 | Loopback |
| Ollama opcional | 11434 | Loopback |
| Functions local | 7071 | Loopback |
| Gateway APIOps | 8088 | Loopback |
| Azurite | 10000–10002 | Loopback o red del perfil |
| Workloads de kind | Asignados y registrados | Port-forward/puertos controlados |

Resolver conflictos sin cerrar procesos ajenos. Registrar la URL concreta del servicio desplegado y cómo llega ZAP a ella. Dentro de un contenedor `localhost` apunta a ese contenedor; no asumir que equivale al host. Para OIDC, issuer, callback y URLs desde host/backend deben ser coherentes; probar redirección, no solo un healthcheck.

## Variables a implementar en `.env.example`

Estas son convenciones de Chaski, no variables nativas que Backstage leerá automáticamente. Los scripts y `app-config.chaski.yaml` deben mapearlas de forma explícita; Backstage no debe depender de un `.env` cargado por casualidad.

| Variable | Propósito | Requisito |
|---|---|---|
| `CHASKI_MODE=local` | Restringir providers y destinos | Obligatoria |
| `CHASKI_ENV=development` | Configuración de plataforma | Obligatoria |
| `CHASKI_DATA_DIR` | Datos persistentes | Ruta absoluta validada |
| `CHASKI_EVIDENCE_DIR` | Evidencias | Ruta absoluta validada |
| `CHASKI_FRONTEND_PORT`, `CHASKI_BACKEND_PORT` | Puertos loopback de Backstage | Se pueden cambiar para evitar listeners ajenos |
| `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | DB backend | Secretos fuera de Git |
| `CHASKI_GITHUB_ENABLED=false` | Habilitar integración | Activar para validación H04 real |
| `GITHUB_TOKEN` | Crear repos/PR/status desde backend | Nunca frontend ni contenedor de tests |
| `GITHUB_OWNER` | Cuenta/organización destino | Dato que debe aportar el usuario |
| `CHASKI_REPO_PREFIX=chaski-demo-` | Limitar mutaciones | Validado en servidor |
| Visibilidad `public` | Política de nuevos repos demo, fijada en template/reserva; no variable de entorno | Free Tier; no cambia la visibilidad de `mscgh-poc/chaski` ni de operaciones anteriores |
| `CHASKI_GITHUB_POLL_SECONDS=45` | Frecuencia de sincronización | Backoff ante rate limit |
| `CHASKI_WEBHOOK_SECRET` | HMAC entrada opcional | No requerido para polling |
| `AUTH_OIDC_CLIENT_ID`, `AUTH_OIDC_CLIENT_SECRET`, `AUTH_OIDC_METADATA_URL` | Keycloak local | Backend; resolver identidades de catálogo |
| `CHASKI_RUNNER_TOKEN` | Autenticación runner/plataforma | Alcance de runner, no usuario humano |
| `CHASKI_RUNNER_CONCURRENCY=1` | Máximo jobs simultáneos | Ajustar tras medir |
| `CHASKI_KUBE_CONTEXT` | Contexto kind autorizado | Rechazar otros contextos |
| `CHASKI_FIX_PROVIDER=disabled` | `disabled`, `ollama`, `fixture` | No fallback automático |
| `CHASKI_OLLAMA_URL`, `CHASKI_OLLAMA_MODEL` | Modelo local | Registrar versión/digest |
| `CHASKI_SONAR_ENABLED=false`, `SONAR_HOST_URL`, `SONAR_TOKEN` | Sonar local | Backend/runner de escaneo controlado |
| Proveedores Azure del informe | Referencia conceptual, sin provider simulado | Implementar alternativas gratuitas/locales; no aprovisionar cloud |

`*.local.yaml`, `.env`, kubeconfigs, credenciales, archivos de sesión y runtime deben quedar ignorados. Evitar `printenv`, volcados de configuración completos y comandos con el token en la URL. La interfaz solo muestra «configurado / no configurado / permiso insuficiente», no su valor.

## Contrato de comandos que debe construir la IA

No existen todavía: cada hito implementa los suyos en scripts del proyecto, con ayuda, errores y códigos de salida. Comandos propuestos desde la raíz:

```bash
# Bash / WSL2 o PowerShell · después de implementarlos
node .yarn/releases/yarn-4.13.0.cjs run chaski:doctor      # H01: prerrequisitos redactados
node .yarn/releases/yarn-4.13.0.cjs run chaski:infra:up    # H01: PostgreSQL local
node .yarn/releases/yarn-4.13.0.cjs run chaski:dev         # H01: app/backend correctos
yarn chaski:seed                    # H02: catálogo e identidades, idempotente
yarn chaski:runner                  # H06: proceso worker controlado
yarn chaski:kind:up                 # H08: clúster local autorizado
yarn chaski:verify                  # H14: checks del perfil activo
yarn chaski:demo                    # H14: guía y preparación de escenarios
yarn chaski:stop                    # H14: detener solo recursos de Chaski
```

El doctor no instala ni borra por sí solo. `infra:up` no destruye volúmenes. Un reset explícito admite solo namespaces/directorios etiquetados Chaski, con previsualización; nunca `docker system prune`, limpieza global ni `down -v` por defecto.

## Internet y modo desconectado

Se requiere conectividad para preparar paquetes/imágenes, actualizar bases de CVE y operar GitHub. Guardar fecha de la base CVE; decidir un máximo inicial de 7 días, configurable y visible. Una base ausente o vencida produce ERROR o BLOQUEADO según política, nunca «sin vulnerabilidades». Los casos offline con fixture se separan de los resultados reales y no habilitan promociones reales.

## Configuración opcional sin bloquear el perfil base

Cargar configuraciones de GitHub, Sonar, Functions y Ollama solo al habilitar sus perfiles. No dejar interpolaciones obligatorias de tokens ausentes en el YAML base: una integración deshabilitada no debe impedir iniciar Backstage. Registrar versiones de imágenes en un inventario; no incluir credenciales en valores por defecto.
