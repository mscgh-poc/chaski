# H12 · Segundo y tercer arquetipo: Functions y APIOps

> **Estado (2026-12-06 · S038): HECHO** (3 templates Scaffolder publicados/catalogados incluyendo entidad `API` OpenAPI y `function`, `NOT_APPLICABLE` con razón en `gate.ts`, Azurite HTTP+Queue, Spectral/oasdiff 6/6 y Gateway Nginx HTTP `/v1/`, `/v2/` y rollback).

> Política vigente D021: priorizar Free Tier y herramientas locales gratuitas. Los resultados SIMULATED se mantienen etiquetados y nunca autorizan cambios reales.

**Dependencias:** H11; plantilla y gates H03–09.  
**Contexto mínimo:** este archivo, `prompts/estado/ESTADO.md`, reglas de trabajo y las secciones pertinentes de 01_PRODUCTO_Y_TRAZABILIDAD.md · 03_ENTORNO_LOCAL.md · 05_SEGURIDAD_Y_GATES.md.

## Objetivo y subtareas

**Avance 2026-12-02 — H12.2 PARCIAL:** base ejecutable en
`chaski/templates/apiops/skeleton`: OpenAPI versionado, Spectral/oasdiff por digest,
política de major explícito y API HTTP real con pruebas. Comandos PowerShell en su
README. No está registrada como Template ni conectada al gate/publicación del portal.
H12.1 y H12.3 siguen pendientes. Resultado y límites también en
[el informe solicitado](../../bloqueante/RESUMEN_H07_H11.md#avance-h12).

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

Continuar por unidades verificables mientras exista trabajo autorizado e independiente (AGENTS.md vigente). Guardar evidencia de la comprobación y actualizar estado, decisiones y bloqueos. Indicar el siguiente ID concreto. Si una aceptación depende de credenciales o hardware ausentes, marcarla pendiente; no fabricar un resultado ni completar otro hito para ocultar el bloqueo.

## Verificación local del 4 de diciembre de 2026

La Function procesó un mensaje HTTP con Azurite 3.33.0 y confirmó el borrado en la cola. Nginx 1.27.3 validó la configuración, rechazó la variante inválida y aceptó el archivo restaurado. La prueba del Gateway comprueba la configuración, no tráfico de aplicaciones.
