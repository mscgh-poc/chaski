# H06 · Runner local, análisis reales y quality gate

> **Estado (2026-12-06 · S038): HECHO** (`H06.1–H06.4` revalidados sobre `chaski-demo-cierre-ms`: `TESTS_FAILED` `ac2abb51` → `failure`, `PASSED` `30643b0d` → `success`, 14 reportes nativos; `H06.5` `OMITIDO_POR_PERFIL` por D017/D021).

S026 observó pending → success en el SHA a34322a y verificó el gate obligatorio y una aprobación en la rama principal de la demo v2. El SHA fallido figuró bloqueado. La sonda sigue en borrador con revisión requerida.

## Actualización del 4 de diciembre de 2026

S025: GitHub recibió ERROR por reporte ausente, FAIL por hallazgos HIGH, PASS tras parchear la imagen y FAIL por prueba fallida. Falta verificar pending y enforcement: la demo v2 carece de protección de main.

> Política vigente D021: el gate H06 se basa en la ejecución real local gratuita (runner Docker no registrado en GitHub, Semgrep/Trivy/Gitleaks). SIMULATED es solo complemento demostrativo. No instalar Sonar ni runner alojado/registrado en GitHub; un resultado simulado nunca sustituye una ejecución real disponible, publica gate real o autoriza despliegues.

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

**Avance 2026-12-01:** implementada en la rama `chaski/h06-h07-real-evidence` la conexión del resultado real a `gate.ts`, publicación explícita por POST autenticado, y endpoint para recuperación de sellado. Los reportes ausentes, truncados, de SHA diferente o escáner incompleto cierran en ERROR. Pendientes migración en backend activo y comprobación real de status success/failure por SHA antes de cerrar H06.4.

### H06.5 · Sonar opcional y presentación

Agregar perfil SonarQube local si recursos lo permiten, sin depender de análisis PR/branch que la edición instalada no soporte. Analizar el código soportado en la modalidad disponible y registrar alcance. Su ausencia es una diferencia de perfil explícita, no un falso resultado Sonar. Completar vista por job, hallazgo y regla. Documentar herramientas reales, versiones y memoria observada.

Por D017/D021, Sonar queda omitido: los recursos de desarrollo son limitados y las herramientas locales gratuitas actuales ya cubren la política acordada.

## Criterios de aceptación del hito

- Servicio sano pasa y genera evidencia; casos negativos fallan por la razón correcta.
- ERROR/timeout/missing report no producen verde ni despliegue autorizado.
- Se puede explicar cada decisión del gate desde archivos y políticas versionadas.
- Status GitHub refiere al commit correcto; T07–10 pasan.
- H06.5 puede marcarse OMITIDO_POR_PERFIL según la decisión opcional prevista, con Sonar visible como no ejecutado; no afecta controles obligatorios.

## Cierre de cada sesión

Avanzar por las subtareas comprobables consecutivas mientras exista trabajo autorizado e independiente. Guardar evidencia de la comprobación y actualizar estado, decisiones y bloqueos. Si una aceptación depende de servicios ausentes, registrar qué hace falta y continuar lo independiente; no fabricar un resultado ni completar otro hito para ocultar el bloqueo.
