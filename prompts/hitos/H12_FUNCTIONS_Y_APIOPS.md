# H12 · Segundo y tercer arquetipo: Functions y APIOps

> Política vigente D017: el usuario prioriza una demo económica con simulaciones explícitas (SIMULATED), sin Sonar ni runner propio en GitHub. Esta decisión sustituye las restricciones anteriores contra simulación y los requisitos de scanners/runner reales del perfil demo. Se conservan las integraciones reales gratuitas; una simulación nunca aprueba un gate real ni autoriza despliegues reales. Consultar estado/DECISIONES.md y AGENTS.md.

**Dependencias:** H11; plantilla y gates H03–09.  
**Contexto mínimo:** este archivo, `prompts/estado/ESTADO.md`, reglas de trabajo y las secciones pertinentes de 01_PRODUCTO_Y_TRAZABILIDAD.md · 03_ENTORNO_LOCAL.md · 05_SEGURIDAD_Y_GATES.md.

## Objetivo y subtareas

Demostrar que Chaski es extensible y que los tres arquetipos del informe tienen un recorrido concreto.

### H12.1 · Function local

Plantilla Azure Functions con runtime local compatible, TypeScript, trigger HTTP y trigger Storage Queue mediante Azurite. Repositorio/catálogo/owner/DevContainer/pruebas/pipeline igual de trazables que microservicio. Elegir versión de runtime soportada y probar ejecución local; no asumir que todas las bindings Azure funcionan con Azurite. Event Hubs, escalado administrado y facturación cloud se documentan solo como referencias conceptuales; no se implementan simulaciones ni dependencias de servicios de pago.

### H12.2 · Contrato APIOps

Plantilla OpenAPI con Spectral, ejemplos válidos, contrato versionado y oasdiff o herramienta equivalente fijada para detectar breaking changes contra la versión base. Generar docs API en Backstage. Skeleton de API de referencia para probar que implementación y contrato coinciden. La política distingue cambios compatibles, incompatibles y nueva versión explícita; no «acepta todo porque es una demo».

### H12.3 · Gateway y recorridos

Nginx local con configuración versionada derivada de una plantilla controlada; validar config antes de recargar y conservar versión anterior. Endpoint público local enruta a API real. No convertir campos OpenAPI arbitrarios en comandos/paths Nginx. Probar contrato incompatible bloqueado, contrato compatible publicado y rollback de configuración. Gateway administrado Azure solo se documenta como referencia conceptual; no implementar adaptador simulado ni depender de servicios de pago.

Entregables: dos templates nuevos, imágenes/configuración local, tests por arquetipo y ejemplos de evidencia.

## Criterios de aceptación del hito

- Tres templates visibles con prerrequisitos y capacidades correctas.
- Function HTTP responde y un mensaje real en Azurite activa procesamiento.
- APIOps valida contrato, bloquea breaking change y enruta por gateway real.
- T25 pasa con evidencia de cada arquetipo, sin resultados inventados.
- Gate NOT_APPLICABLE se usa solo con razón: por ejemplo no exigir imagen de servicio a un repo puramente contractual.

## Cierre de cada sesión

Resolver solo una subtarea (salvo H00). Guardar evidencia de la comprobación y actualizar estado, decisiones y bloqueos. Indicar el siguiente ID concreto. Si una aceptación depende de credenciales o hardware ausentes, marcarla pendiente; no fabricar un resultado ni completar otro hito para ocultar el bloqueo.
