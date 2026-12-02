# H03 · Primer Golden Path: microservicio local

**Dependencias:** H02.  
**Contexto mínimo:** este archivo, `prompts/estado/ESTADO.md`, reglas de trabajo y las secciones pertinentes de 01_PRODUCTO_Y_TRAZABILIDAD.md · 05_SEGURIDAD_Y_GATES.md.

## Objetivo y subtareas

Crear una plantilla completa que produce software ejecutable, antes de integrar creación remota.

### H03.1 · Skeleton funcional

Definir un microservicio Node/TypeScript/Fastify con `/health/live`, `/health/ready`, endpoint de negocio sencillo `/items`, OpenAPI, pruebas y cobertura. Dockerfile multi-stage, usuario no root, lockfile, `.dockerignore`, `.gitignore`, documentación, DevContainer y `catalog-info.yaml`. Elegir versiones compatibles en H03 y registrarlas; no heredar Node de Backstage sin comprobar soporte del workload.

### H03.2 · Plantilla Scaffolder

Formulario: nombre de servicio, descripción, grupo owner, sistema, visibilidad y runtime permitido. Validar slugs, longitud, prefijo y ownership en backend; no confiar en el formulario. Usar pasos con IDs camelCase y acciones instaladas verificadas en `/create/actions` cuando esa ruta exista. Generar skeleton en workspace temporal. En este hito no simular publicación GitHub como éxito: mostrar «generado localmente; publicación pendiente H04».

### H03.3 · Artefactos y pruebas del template

Agregar chart Helm: Deployment/Service, probes, requests/limits, securityContext, ConfigMap, Secret referenciado, HPA/Ingress opcionales explícitamente desactivados hasta tener sus dependencias. No incluir claves de Key Vault falsas. Validar sustitución de variables, ausencia de placeholders pendientes, `helm lint/template`, build, pruebas, cobertura y arranque de imagen. La plantilla publica un contrato de pipeline local; workflows GitHub alojados no se activan por defecto.

Entregables: template y skeleton versionados, prueba de generación y un servicio local compilado realmente.

## Criterios de aceptación del hito

- Una instancia generada instala, compila, prueba y responde HTTP.
- Pruebas y cobertura ≥80% del servicio; nombre inválido rechazado.
- Dockerfile/Helm contienen las restricciones básicas definidas.
- No aparece token, contraseña real ni código de plataforma en el skeleton.
- Repetir generación produce estructura equivalente salvo IDs/fechas declarados.

## Cierre de cada sesión

Continuar por unidades verificables mientras exista trabajo autorizado e independiente (AGENTS.md vigente). Guardar evidencia de la comprobación y actualizar estado, decisiones y bloqueos. Indicar el siguiente ID concreto. Si una aceptación depende de credenciales o hardware ausentes, marcarla pendiente; no fabricar un resultado ni completar otro hito para ocultar el bloqueo.
