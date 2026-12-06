# H07 · Evidencia íntegra, auditoría y exportación

> **Estado (2026-12-06 · S038): HECHO** (ZIPs `REAL_LOCAL` verificados con `verify-runner-run.mjs` antes/después de reiniciar PostgreSQL y Backstage, alteración de byte rechazada, hold idempotente, auditoría encadenada y bloqueo `viewer` 404).

S026 comprobó un hold idempotente con OIDC sobre el ZIP de un candidato de release real. S028 vinculó el ZIP real con el release local de dev y aplicó el hold al publicarlo en Git. H08.3 incorpora el flujo disparado por merge.

## Actualización del 4 de diciembre de 2026

S025: cuatro paquetes reales incluyen el SHA y sus reportes; recibos y ZIP iguales tras reiniciar Backstage. Verificación externa positiva, alteración local rechazada y cadena de 11 registros válida. Retención sobre releases reales pendiente.

> Política vigente D021: H07 consume primero bundles de ejecuciones reales locales y gratuitas de H06. Mantener SIMULATED explícito para los escenarios de demostración; no atribuirles resultados reales ni usarlos para gate o despliegue. Consultar estado/DECISIONES.md y AGENTS.md.

**Dependencias:** H06.  
**Contexto mínimo:** este archivo, `prompts/estado/ESTADO.md`, reglas de trabajo y las secciones pertinentes de 07_PRUEBAS_Y_EVIDENCIAS.md · 04_CONTRATOS_Y_DATOS.md.

## Objetivo y subtareas

Convertir salidas de jobs en evidencia consultable y verificable. La plataforma registra qué hizo y con qué resultados.

### H07.1 · Almacenamiento y manifiesto

Implementar repositorio de evidencias en disco con IDs opacos, rutas internas normalizadas, escritura temporal y sellado atómico. Manifest incluye lista de archivos, tamaño, SHA-256, origen, commit, herramienta, política y tiempos. El propio manifest tiene hash almacenado fuera del ZIP en el registro DB. El hash del ZIP se registra después de crearlo; evitar auto-referencia circular dentro de sí mismo.

### H07.2 · Auditoría y control de acceso

Auditoría append-only a nivel de aplicación, cadena de hashes y secuencia transaccional. Registrar creación repo, gate, Fix, aprobación, deploy y rollback. Autorización para listar/descargar; proteger traversal, symlinks, nombres ZIP maliciosos y lecturas de otros directorios. No permitir sobrescribir un bundle sellado desde la API; correcciones crean una nueva versión enlazada.

### H07.3 · Exportación y verificador

Crear ZIP según estructura definida, summary legible y comando verificador. UI con manifest, origen, fecha y descarga. Probar alteración de un archivo y rechazo de usuario no autorizado. Reiniciar plataforma y verificar recuperación. Establecer retención configurable sin borrar evidencia usada en releases protegidos; purga acotada y explícita.

**Avance 2026-12-01:** implementado en rama el bundle `REAL_LOCAL` para jobs completados del runner, ZIP determinístico con hash en DB, auditoría encadenada y descarga con verificación de hashes/permisos. Existe ruta de recuperación autenticada para sellado fallido. Retención real usa holds y purga explícita, auditada, y comparte el plan con SIMULATED; no existe borrado automático. Pendiente aplicar migración y verificar reinicio/descarga/retención con runs reales.

Entregables: bundle real de un run sano y uno fallido, verificador, auditoría y pruebas.

## Criterios de aceptación del hito

- Bundle corresponde al run/SHA y contiene reportes reales, no solo capturas.
- Modificar un byte produce error de integridad.
- Descarga no permite leer `.env` ni rutas arbitrarias.
- La UI no llama WORM a un volumen local; explica el alcance de hashes.
- T11–12 pasan y el bundle persiste tras reinicio.

## Cierre de cada sesión

Avanzar por las subtareas comprobables consecutivas mientras exista trabajo autorizado e independiente. Guardar evidencia de la comprobación y actualizar estado, decisiones y bloqueos. Si una aceptación depende de servicios ausentes, registrar qué hace falta y continuar lo independiente; no fabricar un resultado ni completar otro hito para ocultar el bloqueo.
