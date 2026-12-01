# Guía de demostración y entrega académica

> Política vigente D017: el usuario prioriza una demo económica con simulaciones explícitas (SIMULATED), sin Sonar ni runner propio en GitHub. Esta decisión sustituye las restricciones anteriores contra simulación y los requisitos de scanners/runner reales del perfil demo. Se conservan las integraciones reales gratuitas; una simulación nunca aprueba un gate real ni autoriza despliegues reales. Consultar estado/DECISIONES.md y AGENTS.md.

## Mensaje del producto

«Chaski estandariza la creación y entrega de servicios mediante Backstage. Ejecuta los controles en una computadora local, conserva la evidencia por commit y permite una propuesta de remediación que vuelve a pasar los controles antes de la revisión humana».

No decir que todo Backstage fue desarrollado por el equipo. Explicar qué se reutilizó y qué se implementó: plugins Chaski, motor/outbox, runner, políticas, evidencias, reconciliación, Fix, operaciones y métricas.

## Preparación

- Registrar versión del proyecto, capacidades del equipo, perfiles activos y versiones de herramientas.
- Revisar `chaski:doctor`, servicios, token GitHub, owners permitidos y cuentas locales.
- Descargar imágenes, bases CVE y modelo antes de la clase; registrar timestamps y no ocultar caché caliente.
- Preparar dos versiones del servicio, una sana y una con fallo deliberado, ambas en repos demo autorizados.
- Conservar evidencia de escaneos largos ya ejecutados. Si se usa una ejecución previa, mostrar su fecha/SHA y decirlo; no presentarla como ejecución en vivo.
- No proyectar `.env`, secretos, consola con tokens ni pantalla de credenciales.

## Recorrido sugerido, adaptable a la duración del curso

| Paso | Acción | Qué demuestra | Evidencia visible |
|---|---|---|---|
| 1 | Login y catálogo | Identidad, ownership y autoservicio | Usuario y relaciones del servicio |
| 2 | Crear servicio | Template ejecutable y repo real | Task Scaffolder, URL GitHub y SHA |
| 3 | Abrir PR con fallo controlado | Evento real y CI local | Evento correlacionado y jobs |
| 4 | Revisar gate fallido | Control determinístico | Regla, test/coverage, política y status |
| 5 | Solicitar Fix | Cambio limitado y reanálisis | Provider, diff, rama/PR y nuevo run |
| 6 | Revisar merge y deploy dev | Nuevo SHA validado y GitOps | Commit deseado, digest y pod saludable |
| 7 | Ver DAST y promoción | Validación runtime y separación de roles | Reporte, solicitud y aprobación |
| 8 | Provocar degradación demo | Detección y recuperación | Incidente, commit rollback y respuesta sana |
| 9 | Operaciones y otros arquetipos | Extensibilidad y mantenimiento | Campaña, rotación, Function y gateway |
| 10 | Evidencias y métricas | Trazabilidad y evaluación | ZIP verificado y muestras reales |

Un flujo en vivo puede tardar más que la exposición. Usar pasos previamente ejecutados como evidencia histórica explícita, sin animaciones que aparenten scans activos. Mostrar al menos un control negativo y su bloqueo real.

## Cómo describir los límites reales

«El workload sí corre en Kubernetes local. No hemos creado un clúster AKS».  
«La Function procesa mensajes con runtime local y Azurite; no probamos escalado administrado de Azure».  
«Esta prueba del flujo Fix usa un provider fixture con parche prefijado; no es inferencia de un modelo».  
«Estos datos pertenecen a `prod-local`, un ambiente de laboratorio».

Usar solo las frases que correspondan al estado real. Los fixtures son pruebas aisladas, no la demo funcional. Las referencias a proveedores cloud son conceptuales: no implementar simulaciones ni usarlas para desbloquear gates. Si una alternativa gratuita local no funciona, registrar el bloqueo con evidencia.

## Comparación AS-IS / TO-BE reproducible

Tarea común: crear el mismo microservicio con pruebas, Dockerfile, catálogo y configuración de entrega. Comparar creación manual documentada con uso de template sobre la misma máquina y condiciones de red/caché. Al menos tres repeticiones por modalidad cuando sea posible. Registrar inicio/fin, pasos humanos, errores y resultado funcional equivalente.

| Métrica | AS-IS medido | TO-BE medido | Interpretación |
|---|---|---|---|
| Tiempo de bootstrap | Pendiente | Pendiente | Duración, no promesa de 3 minutos |
| Pasos manuales | Pendiente | Pendiente | Pasos definidos previamente |
| Configuraciones inconsistentes | Pendiente | Pendiente | Incumplimientos de checklist común |
| Tiempo desde fallo hasta corrección validada | Pendiente | Pendiente | Incluir revisión; separar tiempos del modelo y scans |
| Tiempo de recuperación | Pendiente | Pendiente | Detección + reversión + salud estable |

Fórmula de mejora de tiempo: `(tiempo_manual - tiempo_automatizado) / tiempo_manual * 100`, solo con denominador positivo y muestras comparables. Si no hay medición manual, presentar resultados del prototipo y declarar comparación pendiente. Los «3–5 días» del PDF son contexto referencial, no baseline medido del equipo.

## Paquete final que la IA debe producir al implementar

README reproducible, manual de desarrollador, manual de operador, arquitectura final con decisiones, matriz de requisitos, reporte de pruebas, resultados medidos, limitaciones y distinción de fixtures frente a ejecuciones reales, y un ZIP de evidencia con verificador/hash. Mantener estos Markdown junto con cada cambio de implementación. No incluir node_modules, volúmenes, credenciales ni código upstream completo en el ZIP de evidencias.

La aprobación final del trabajo corresponde al docente; este plan organiza la implementación y sus pruebas, no garantiza una calificación.
