# H06 · Runner local, análisis reales y quality gate

> Política vigente D017: el usuario prioriza una demo económica con simulaciones explícitas (SIMULATED), sin Sonar ni runner propio en GitHub. Esta decisión sustituye las restricciones anteriores contra simulación y los requisitos de scanners/runner reales del perfil demo. Se conservan las integraciones reales gratuitas; una simulación nunca aprueba un gate real ni autoriza despliegues reales. Consultar estado/DECISIONES.md y AGENTS.md.

**Dependencias:** H05 y H03.  
**Contexto mínimo:** este archivo, `prompts/estado/ESTADO.md`, reglas de trabajo y las secciones pertinentes de 05_SEGURIDAD_Y_GATES.md · 07_PRUEBAS_Y_EVIDENCIAS.md · 04_CONTRATOS_Y_DATOS.md.

## Objetivo y subtareas

Ejecutar validaciones reales del servicio generado y consolidarlas con una política reproducible. Es un hito grande dividido en cinco sesiones mínimas.

### H06.1 · Runner y aislamiento

Implementar protocolo claim/heartbeat/result con autenticación propia, leases y fencing. Checkout por SHA autorizado, workspace por run, límites CPU/memoria/tiempo y cancelación. El contenedor de tests no recibe Docker socket, home, PAT ni credenciales de deploy. Concurrency inicial 1; la arquitectura permite jobs independientes sin exigir paralelismo en hardware limitado.

### H06.2 · Build, lint y pruebas

Ejecutar comandos del skeleton permitido; producir JUnit y cobertura verificables. Distinguir compilación fallida, tests fallidos, cero tests, cobertura insuficiente y error técnico. Registrar duración/exit code. Generar imagen del commit exacto y guardar digest para el resto del pipeline. Pruebas de repos desconocidos/forks externos se rechazan.

### H06.3 · Escáneres y normalización

Ejecutar Semgrep con reglas versionadas, Trivy sobre dependencias/imagen/IaC y Gitleaks sobre historial alcanzable. No usar shallow clone que omita la historia mientras se afirma cobertura completa. Generar CycloneDX, formatos nativos y SARIF donde corresponda. Aplicar mapeo de severidad explícito y fixtures pequeñas que disparen cada control. Redactar secretos sintéticos al mostrarlos.

### H06.4 · Gate y GitHub status

Evaluar política única con SHA+policyDigest+artifactDigest, publicar estado pending/success/failure/error en `chaski/quality-gate`. Un run antiguo no actualiza otro SHA. Missing scanner o parseo inválido es ERROR. Probar rama protegida bloqueada con fallo y habilitada con éxito cuando la protección está disponible; si no, declarar esa limitación. No confundir acceso de administrador que bypassa reglas con enforcement universal.

### H06.5 · Sonar opcional y presentación

Agregar perfil SonarQube local si recursos lo permiten, sin depender de análisis PR/branch que la edición instalada no soporte. Analizar el código soportado en la modalidad disponible y registrar alcance. Su ausencia es una diferencia de perfil explícita, no un falso resultado Sonar. Completar vista por job, hallazgo y regla. Documentar herramientas reales, versiones y memoria observada.

## Criterios de aceptación del hito

- Servicio sano pasa y genera evidencia; casos negativos fallan por la razón correcta.
- ERROR/timeout/missing report no producen verde ni despliegue autorizado.
- Se puede explicar cada decisión del gate desde archivos y políticas versionadas.
- Status GitHub refiere al commit correcto; T07–10 pasan.
- H06.5 puede marcarse OMITIDO_POR_PERFIL según la decisión opcional prevista, con Sonar visible como no ejecutado; no afecta controles obligatorios.

## Cierre de cada sesión

Resolver solo una subtarea (salvo H00). Guardar evidencia de la comprobación y actualizar estado, decisiones y bloqueos. Indicar el siguiente ID concreto. Si una aceptación depende de credenciales o hardware ausentes, marcarla pendiente; no fabricar un resultado ni completar otro hito para ocultar el bloqueo.
