# H11 · Golden Path de mantenimiento y políticas IaC

> Política vigente D017: el usuario prioriza una demo económica con simulaciones explícitas (SIMULATED), sin Sonar ni runner propio en GitHub. Esta decisión sustituye las restricciones anteriores contra simulación y los requisitos de scanners/runner reales del perfil demo. Se conservan las integraciones reales gratuitas; una simulación nunca aprueba un gate real ni autoriza despliegues reales. Consultar estado/DECISIONES.md y AGENTS.md.

**Dependencias:** H10 (flujo completo), H09 para operaciones.  
**Contexto mínimo:** este archivo, `prompts/estado/ESTADO.md`, reglas de trabajo y las secciones pertinentes de 05_SEGURIDAD_Y_GATES.md · 04_CONTRATOS_Y_DATOS.md.

## Objetivo y subtareas

Llevar operaciones del informe a acciones reales, acotadas y auditadas dentro del laboratorio local.

### H11.1 · Campaña de actualización

Seleccionar repos gestionados afectados por dependencia/imagen usando hallazgos existentes. Crear plan con snapshot de targets, versiones, diff esperado y dry-run. Operador confirma el plan; cambios generan una rama/PR por repo con reanálisis, sin merge masivo automático. Concurrency=1, idempotencia y resultados parciales por repo. La actualización determinista de manifest+lockfile es flujo de mantenimiento revisable, no una forma de evitar límites del agente Fix.

### H11.2 · Rotación de credencial local

Implementar rotación de una credencial del servicio demo (no del PAT ni de cuentas personales). Guardar secreto fuera de Git, actualizar Kubernetes Secret desde un controlador autorizado y verificar que nueva credencial funciona y anterior deja de hacerlo. Registrar solo IDs/versiones/hashes no reversibles; nunca valor. Si la aplicación necesita rollout para cargarla, hacerlo explícito y medir interrupción. No declarar hot reload sin demostrarlo. Rotación TLS queda como extensión local gratuita; Key Vault Azure se documenta como referencia conceptual, sin simulación.

### H11.3 · IaC y políticas

Versionar Compose/kind/Helm y validar manifiestos con Conftest/OPA: privileged prohibido, recursos y labels requeridos, usuarios y volúmenes permitidos. Probar aceptación/rechazo reales. Gatekeeper admission puede ser extensión: no llamar a Conftest un admission controller. Terraform/Bicep cloud pueden entregarse como ejemplos comentados y validación estática si hay CLI, sin aplicar recursos cloud.

Entregables: pantalla de operaciones, plan/ejecución de campaña, flujo de rotación demo y políticas versionadas.

## Criterios de aceptación del hito

- Campaña sobre al menos dos repos demo genera resultados separados y no hace merge.
- Repetir campaña no duplica PR para la misma actualización.
- Credencial vieja falla y nueva funciona; no hay secreto en Git/evidencia.
- Manifiesto inseguro se bloquea por política antes de aplicar.
- T22–24 pasan; las referencias conceptuales Azure no se presentan como funciones implementadas ni como simulaciones ejecutables. Usar alternativas locales gratuitas reales.

## Cierre de cada sesión

Resolver solo una subtarea (salvo H00). Guardar evidencia de la comprobación y actualizar estado, decisiones y bloqueos. Indicar el siguiente ID concreto. Si una aceptación depende de credenciales o hardware ausentes, marcarla pendiente; no fabricar un resultado ni completar otro hito para ocultar el bloqueo.
