# H07 · Evidencia íntegra, auditoría y exportación

> Política vigente D017: el usuario prioriza una demo económica con simulaciones explícitas (SIMULATED), sin Sonar ni runner propio en GitHub. Esta decisión sustituye las restricciones anteriores contra simulación y los requisitos de scanners/runner reales del perfil demo. Se conservan las integraciones reales gratuitas; una simulación nunca aprueba un gate real ni autoriza despliegues reales. Consultar estado/DECISIONES.md y AGENTS.md.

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

Entregables: bundle real de un run sano y uno fallido, verificador, auditoría y pruebas.

## Criterios de aceptación del hito

- Bundle corresponde al run/SHA y contiene reportes reales, no solo capturas.
- Modificar un byte produce error de integridad.
- Descarga no permite leer `.env` ni rutas arbitrarias.
- La UI no llama WORM a un volumen local; explica el alcance de hashes.
- T11–12 pasan y el bundle persiste tras reinicio.

## Cierre de cada sesión

Resolver solo una subtarea (salvo H00). Guardar evidencia de la comprobación y actualizar estado, decisiones y bloqueos. Indicar el siguiente ID concreto. Si una aceptación depende de credenciales o hardware ausentes, marcarla pendiente; no fabricar un resultado ni completar otro hito para ocultar el bloqueo.
