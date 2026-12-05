# H09 · DAST, promoción y recuperación operativa

**Avance 2026-12-02:** API/UI demo D017 implementan promociones bloqueadas sin DAST
sintético aprobado, aprobación distinta/expirable/por sujeto y tres fallos con estado
terminal de rollback/escalado. Todo SIMULATED; no hay ZAP, sondas HTTP ni recuperación
real. Criterios reales pendientes en [informe H07–H11](../../bloqueante/RESUMEN_H07_H11.md).

**Dependencias:** H08.  
**Contexto mínimo:** este archivo, `prompts/estado/ESTADO.md`, reglas de trabajo y las secciones pertinentes de 05_SEGURIDAD_Y_GATES.md · 06_EXPERIENCIA_PORTAL.md · 07_PRUEBAS_Y_EVIDENCIAS.md.

## Objetivo y subtareas

Cerrar la primera entrega vertical: verificación en ejecución, control de promoción y retorno a una versión estable.

### H09.1 · DAST aislado

Después de `dev.deployed`, ejecutar ZAP Baseline (pasivo) y API Scan (activo) contra instancia/namespace temporal controlado del mismo artefacto. Resolver ruta desde contenedor ZAP hasta servicio real. Cargar OpenAPI validado y contexto de autenticación de prueba cuando corresponda, sin credenciales productivas. Bloquear destinos/redirects fuera de allowlist y limpiar recursos efímeros al finalizar incluso con error. Probar cabecera insegura y un caso detectable controlado; Baseline solo no demuestra ausencia de inyecciones ni autorización correcta.

S031 comprobó una revisión HTTP pasiva y repetible sobre el digest real de dev. Detectó la ausencia de nosniff y agregó el encabezado en la plantilla. S032 desplegó el digest corregido del SHA d17381f, con gate real PASS. Las tres rutas dieron HTTP 200 y CHECKS_CLEAR. El reporte conserva promotionEligible: false y la promoción real a QA sigue pendiente. [Guía local](../../chaski/docs/kubernetes-local.md).

### H09.2 · Promoción y aprobaciones

Implementar dev→qa con gate+DAST válidos y qa→prod-local con aprobación de otra identidad. Vincular solicitud a digest, policyDigest, configuración objetivo y expiración. Rechazar aprobación vieja tras cambio del sujeto. Reutilizar artefacto por digest. DAST debe repetirse si cambios de configuración relevante invalidan la observación. Prod-local usa rollout Kubernetes monitorizado, sin afirmar que ya existe canary/blue-green avanzado.

S033 agregó la consulta autenticada de requisitos de QA. Verifica identidad, SHA, digest y evidencia del gate y señala los controles ausentes. El diagnóstico pasivo conserva su alcance y la promoción real sigue pendiente.

### H09.3 · Salud y rollback

Sondas periódicas con umbral inicial de 3 fallos consecutivos cada 10 segundos, warmup y cooldown configurables. Emitir incidente una vez, revertir desired state mediante commit al último digest saludable validado y esperar recuperación. Auto-rollback como máximo una vez por incidente; si no hay versión anterior o vuelve a fallar, escalar. No hacer rollback de datos DB automáticamente. Medir detección, reconciliación y recuperación por separado.

S030 verificó H09.3 en dev local con dos releases aprobados. Tras tres sondas fallidas el monitor restauró el digest anterior por Git y HTTP volvió a responder en 14,5 s desde la detección. La ausencia de versión anterior y el límite de un intento por commit se verificaron con pruebas de política. S034 conectó el diario al portal y comprobó sus permisos con sesiones OIDC reales. [Guía local](../../chaski/docs/kubernetes-local.md).

Entregables: reportes DAST, flujo de aprobación, políticas de salud, rollback manual y automático trazables.

## Criterios de aceptación del hito

- DAST inseguro impide QA; scanner no ejecutado tampoco habilita promoción.
- Solicitud y aprobación proceden de identidades distintas y exacto digest.
- Una versión fallida regresa a versión previa sana con evidencia HTTP real.
- Sin versión previa, se muestra incidente escalado y no un bucle de rollback.
- T15–18 pasan. El tiempo <2 min del informe se reporta como medido o no alcanzado.

## Cierre de cada sesión

Continuar por unidades verificables mientras exista trabajo autorizado e independiente (AGENTS.md vigente). Guardar evidencia de la comprobación y actualizar estado, decisiones y bloqueos. Indicar el siguiente ID concreto. Si una aceptación depende de credenciales o hardware ausentes, marcarla pendiente; no fabricar un resultado ni completar otro hito para ocultar el bloqueo.
