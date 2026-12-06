# H11 · Golden Path de mantenimiento y políticas IaC

> **Estado (2026-12-06 · S038): HECHO** (campaña secuencial 2 repos + replay idempotente + fallo parcial T22, rotación local `chaski/runtime/secrets/` v1→v3 con nueva aceptada/anterior rechazada sin fuga de secretos y Conftest/OPA 13/13 con `iac-policy-smoke.ps1` código 0).

**Avance 2026-12-02 — PARCIAL:** plan de campaña persistente/auditado/idempotente y
validador estático local de manifiestos con UI implementados. Plan no ejecutable;
faltan PRs, rotación real y OPA/Conftest. El validador nativo no se denomina admission.
Ver [guía actual](../../chaski/docs/fix-operaciones.md) e [informe](../../bloqueante/RESUMEN_H07_H11.md).

> Política vigente D021: priorizar Free Tier y herramientas locales gratuitas. H06/H07 usan resultados reales locales cuando están disponibles; los datos SIMULATED nunca autorizan operaciones reales.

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

Continuar por unidades verificables mientras exista trabajo autorizado e independiente (AGENTS.md vigente). Guardar evidencia de la comprobación y actualizar estado, decisiones y bloqueos. Indicar el siguiente ID concreto. Si una aceptación depende de credenciales o hardware ausentes, marcarla pendiente; no fabricar un resultado ni completar otro hito para ocultar el bloqueo.

## Verificación local del 4 de diciembre de 2026

Conftest 0.56.0 ejecutó las 13 reglas sobre el Deployment válido. El caso negativo devolvió las denegaciones esperadas de hostNetwork, hostPath, privileged y allowPrivilegeEscalation.
