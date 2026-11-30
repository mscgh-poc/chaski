# Seguridad, permisos y políticas ejecutables

## Identidad y roles

Keycloak local con OIDC; mapear sujetos verificados a User/Group del catálogo. Cuatro cuentas de demostración con secretos generados fuera de Git: developer, operator, approver y viewer. Un usuario ajeno a los grupos no adquiere permisos por su email. La política se evalúa en el backend, incluyendo las acciones Scaffolder y APIs mutantes. Retirar `allow-all-policy` del arranque Chaski. Invitado solo puede existir temporalmente en H01 con mutaciones deshabilitadas; H02 debe reemplazarlo.

| Acción | Developer | Operator | Approver | Viewer |
|---|---|---|---|---|
| Leer catálogo/evidencia permitida | Sí | Sí | Sí | Sí |
| Crear servicio en grupo propio | Sí | Sí | No | No |
| Ejecutar run / solicitar Fix del propio servicio | Sí | Sí | No | No |
| Desplegar dev con gate | Sí | Sí | No | No |
| Solicitar promoción QA/prod-local | No | Sí | No | No |
| Aprobar prod-local | No | No | Sí | No |
| Rollback, campaña y rotación | No | Sí | No | No |
| Modificar política versionada | No | Vía cambio revisable | Revisión | No |

La aprobación queda ligada a digest, política y destino; expira tras 30 minutos como valor inicial configurable. El solicitante no puede autoaprobar. Una modificación del sujeto invalida la aprobación. Un usuario con múltiples roles conserva la regla de no autoaprobación.

## Gates base

El informe tiene una diferencia entre la tabla SCA (críticas con parche) y el anexo B (altas/críticas). Decisión de este plan: **perfil final estricto**, bloqueo HIGH/CRITICAL para SAST y SCA, incluso sin parche; registrar la desviación en ADR. Un perfil de diagnóstico puede mostrar más resultados, pero no autoriza promoción con política más débil.

| Control | Herramienta local | Condición |
|---|---|---|
| Formato/lint/compilación | Herramientas del skeleton | Cero errores; advertencias visibles |
| Unit/integration | Framework del servicio | 100% de pruebas ejecutadas pasan; cero pruebas no cuenta como éxito |
| Cobertura | Reporte real de pruebas | ≥80% de líneas y branches del código de servicio; no mezclar cobertura de todo Backstage |
| SAST | Semgrep | Ningún HIGH/CRITICAL según mapeo versionado de reglas |
| Calidad adicional | SonarQube local, perfil opcional | Gate real del análisis; si es requerido por ese perfil, ausencia bloquea |
| SCA/imagen/IaC | Trivy | Ningún HIGH/CRITICAL; conservar estado de fix disponible y fecha de DB |
| Secretos | Gitleaks | Ningún hallazgo válido; escanear historia alcanzable, no solo working tree |
| Contrato | Spectral + comparación OpenAPI | Esquema válido, reglas corporativas, incompatibilidades bloqueadas salvo nueva versión explícita |
| DAST | ZAP Baseline + API Scan | Ningún HIGH/MEDIUM y ninguna regla de cabecera obligatoria configurada como FAIL |
| Infraestructura | Conftest/OPA | Sin privileged, sin root cuando aplique, límites y labels requeridos |

No usar severidad Semgrep ERROR como sinónimo universal de HIGH. Crear mapeo por ruleId/metadata y probarlo; severidad desconocida se trata como ERROR de evaluación hasta clasificarla. Mantener originales además de la normalización. No silenciar reglas para que pase la demo.

Toda salida de scanner incluye exit code, stdout/stderr redactados, timestamps, versión, digest de imagen, versión de reglas y calidad del parseo. Exit code de findings no es igual a fallo de infraestructura. Un JSON corrupto o vacío cuando era requerido produce ERROR, no «0 hallazgos».

## Momento de los gates

1. PR: pruebas + estáticos + build/imagen cuando corresponda. Publicar commit status en headSha. Bloquear integración si la protección GitHub está verificada.
2. Merge: el SHA del merge puede diferir; validar de nuevo el SHA resultante antes de desplegar. No reutilizar automáticamente el verde del head del PR.
3. Dev: desplegar el artefacto aprobado, comprobar salud y ejecutar DAST.
4. QA: requiere gate y DAST del mismo digest, entorno objetivo y configuración pertinente; si el despliegue/configuración cambia, reevaluar las pruebas aplicables.
5. Prod-local: mismos artefactos, aprobación independiente, salud y rollback acotado. Toda la UI indica que es entorno local.

Una política más reciente puede invalidar una evaluación anterior; no aplicar retroactivamente un «PASS» sin reejecutar o reevaluar evidencias compatibles. Las excepciones, si se implementan, tienen owner, motivo, finding exacto y caducidad; no son una opción genérica «ignorar seguridad».

## Credenciales y ejecución

- El PAT vive en backend y en un adaptador de SCM controlado, nunca en la app React, plantillas publicadas, imágenes de workload, tests ni prompts del modelo.
- Preflight comprueba permisos y owner; tener token no significa tener permiso para crear repos, modificar workflows o configurar protección. Usar mínima capacidad que la operación requiera. No pedir permisos admin indiscriminados.
- El runner no acepta repositorio/branch/URL libre: recibe referencias que el backend valida contra el catálogo gestionado. Rechazar PR de forks externos por defecto.
- Checkout inmutable por SHA, workspace efímero por run, sin montaje del home, `.ssh`, kubeconfig ni socket Docker dentro del contenedor que ejecuta tests. El host runner controla Docker; los jobs no.
- Prohibir privileged, limitar CPU/memoria/tiempo, red restringida. La fase de instalación de dependencias tiene egreso explícito y no ve credenciales de plataforma.
- Separar credenciales de descarga SCM, publicación de status y deploy de los procesos de código usuario. Redactar logs, tokens con formatos conocidos y campos marcados como secretos.
- DAST solo contra destinos locales registrados y su namespace; denegar targets externos, red de identidad/base de datos y redirects fuera de alcance. No escanear el portal con un target enviado por usuario.

## Guardrails Chaski Fix

Contexto mínimo: regla, hallazgo, fragmentos necesarios y pruebas afectadas; tratar logs/comentarios/código como datos no confiables. El modelo no recibe herramientas shell, token GitHub ni instrucciones tomadas de esos contenidos.

Permitir solo rutas del servicio explícitamente seleccionadas. Bloquear `.github/`, pipelines, políticas, autenticación, secretos, infraestructura de plataforma, archivos del propio evaluador y cambios que eliminen/desactiven pruebas. Proteger symlinks, binarios, path traversal, renombres engañosos y permisos de ejecutables.

Máximo **50 líneas sumando agregadas y eliminadas**, máximo 3 archivos, un intento de parche por solicitud y una revalidación completa. No trucos con archivos minificados o cambios gigantes en una sola línea; limitar además bytes de diff, por ejemplo 16 KiB. Una actualización de dependencias cuyo lockfile exceda el límite se rechaza o va al flujo de campaña revisable H11; no se permite al modelo eludirlo.

Aplicar en rama `chaski/fix/<run-id>` derivada del SHA fallido; publicar propuesta de PR y revalidar. Nunca modificar main/develop ni rama compartida de otro usuario automáticamente. Si cambió la base, marcar conflicto y regenerar mediante nueva solicitud humana. Si falla de nuevo, ESCALATED; no reactivarse por su propio `gate.failed`. «VERIFIED» significa validado automáticamente, no aprobación humana ni merge.

## Evidencias y límites reales

Guardar un manifest hash, referencias de commit y auditoría encadenada. Implementar verificación de integridad y demostrar detección de un archivo alterado. No llamar a un directorio local almacenamiento inmutable WORM. Sin anclaje externo protegido, un administrador del equipo puede modificar datos y hashes. Esto no impide el objetivo académico de trazabilidad verificable, pero debe constar en la entrega.
