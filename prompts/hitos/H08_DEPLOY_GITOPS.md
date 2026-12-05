# H08 · Despliegue real en Kubernetes local y reconciliación

**Avance 2026-12-02:** perfil demostrativo D017 implementado en `deliveryDemo.ts`
y el portal, con persistencia/revisión/idempotencia/auditoría. Es SIMULATED y no ejecuta
GitOps ni Kubernetes. Los criterios reales de abajo siguen pendientes; consultar
[pendientes H07–H11](../../bloqueante/RESUMEN_H07_H11.md).

**Dependencias:** H07.  
**Contexto mínimo:** este archivo, `prompts/estado/ESTADO.md`, reglas de trabajo y las secciones pertinentes de 02_ARQUITECTURA.md · 04_CONTRATOS_Y_DATOS.md · 05_SEGURIDAD_Y_GATES.md.

## Objetivo y subtareas

Pasar del pipeline a un servicio ejecutándose en kind, mediante estado deseado versionado en Git.

### H08.1 · Clúster y artefactos

Crear clúster kind con nombre exclusivo Chaski y namespaces `chaski-dev`, `chaski-qa`, `chaski-prod-local`. Validar kubecontext allowlisted, RBAC del reconciliador y ausencia de acceso a clústeres ajenos. Implementar mecanismo probado de imagen local por digest (carga kind o registry local); registrar diferencia entre digest de imagen y digest de índice multiarch si aplica. Configurar service discovery/port-forward reproducible.

S027 verificó H08.1 en kind, incluidos namespaces, RBAC, despliegue HTTP y correspondencia del índice OCI aprobado con la configuración del pod. [Guía local](../../chaski/docs/kubernetes-local.md).

### H08.2 · Desired state y reconciliador

Crear repositorio Git bare local y copia de trabajo de estado deseado. Un despliegue autorizado escribe un commit con release, digest, manifests y contexto del gate. El reconciliador observa cambios, aplica recursos, verifica readiness y registra commit observado. Detecta drift y reconcilia con política explícita. Aislar checkout de GitOps de los checkouts que ejecutan pruebas.

S028 verificó H08.2 para el workload fijo de dev. El commit local incluye la evidencia protegida. La cuenta del reconciliador corrigió drift de réplicas y registró el commit observado.

### H08.3 · Merge a dev

Al detectar PR merged, resolver SHA resultante, validarlo y obtener imagen/evidencia propias antes del deploy. En este hito solo dev. Mostrar estado REQUESTED/RECONCILING/VERIFYING/HEALTHY y URL real. Implementar timeout, cancelación acotada y limpieza de recurso parcial sin borrar otros servicios. Registrar anterior estable para uso futuro.

S029 implementó el trabajador de dev, transiciones persistentes y restauración acotada. El caso vivo sin merge devuelve NO_RELEASE. El flujo positivo desde un merge requiere una revisión independiente en la demo protegida. El SHA se muestra en el portal y se contrasta con la imagen en kind. S035 dejó el PR #2 de la demo v2 listo para esa revisión, con gate PASS sobre el SHA a3d4a40.

Entregables: infraestructura kind, chart aplicado, repositorio desired-state, reconciliador, vista de despliegue y servicio HTTP real.

## Criterios de aceptación del hito

- Deployment y Service existen en kind; el servicio responde y muestra versión/SHA.
- Digest desplegado coincide con el validado; no se reconstruye en promoción.
- Gate ausente/fallido o contexto Kubernetes ajeno se rechaza antes de mutar.
- Drift manual de un recurso demo se detecta y se corrige desde Git.
- T13–14 pasan; no se usa Azure ni un registry cloud.

## Cierre de cada sesión

Continuar por unidades verificables mientras exista trabajo autorizado e independiente (AGENTS.md vigente). Guardar evidencia de la comprobación y actualizar estado, decisiones y bloqueos. Indicar el siguiente ID concreto. Si una aceptación depende de credenciales o hardware ausentes, marcarla pendiente; no fabricar un resultado ni completar otro hito para ocultar el bloqueo.
