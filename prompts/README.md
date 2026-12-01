# CHASKI · Plan de construcción incremental de un IDP local

> Política vigente D017: el usuario prioriza una demo económica con simulaciones explícitas (SIMULATED), sin Sonar ni runner propio en GitHub. Esta decisión sustituye las restricciones anteriores contra simulación y los requisitos de scanners/runner reales del perfil demo. Se conservan las integraciones reales gratuitas; una simulación nunca aprueba un gate real ni autoriza despliegues reales. Consultar estado/DECISIONES.md y AGENTS.md.

**Trabajo final:** Automatización y Control de Software · UNMSM · 2026-2.  
**Base:** Backstage de código abierto. **Fecha del plan:** 29 de noviembre de 2026.  
**Entregable:** especificaciones e instrucciones para implementar; no contiene una plataforma ya implementada ni pruebas ejecutadas.

## Cómo usar este paquete

Política vigente para todos los hitos: [AGENTS.md](../AGENTS.md), Free Tier primero, demos públicas por defecto, implementación real y documentación sincronizada con cada cambio. El progreso real está en [ESTADO.md](estado/ESTADO.md); las declaraciones iniciales de este plan no sustituyen ese registro.

1. Descomprime el ZIP en la raíz de tu clon/fork de `backstage/backstage`. El ZIP contiene directamente `prompts/`; evita `prompts/prompts/`.
2. Abre esa raíz en tu editor con IA. La ubicación de este archivo debe ser `<raiz-backstage>/prompts/README.md`.
3. Copia el contenido de [PROMPT.MD](PROMPT.MD) y envíalo a la IA. También puedes decir: «Lee `prompts/PROMPT.MD` y ejecútalo».
4. La primera sesión hace **H00 completo**, registra el diagnóstico y termina. Las siguientes ejecutan **una sola subtarea** por sesión para mantener un contexto manejable.
5. Para continuar: «Continúa Chaski con la siguiente subtarea pendiente según `prompts/estado/ESTADO.md`. Aplica `prompts/PROMPT.MD`».
6. Para indicar una parte concreta: «Ejecuta H06.2; verifica sus dependencias y actualiza el estado». No saltes dependencias sin registrar el bloqueo.

No necesitas copiar todos los documentos al chat. La IA debe leerlos desde el proyecto según el contexto mínimo de cada hito. Ningún token real debe pegarse en estos Markdown.

## Resultado esperado

Un portal Chaski basado en Backstage desde el que se puede crear un servicio, publicar su repositorio en GitHub, detectar PR, ejecutar validaciones locales, bloquear entregas inseguras, conservar evidencias, proponer una corrección acotada, reanalizarla y desplegar versiones en Kubernetes local. Incluye operaciones, dos arquetipos adicionales y métricas calculadas a partir de eventos.

## Lecturas por propósito

| Archivo | Para qué sirve |
|---|---|
| [PROMPT.MD](PROMPT.MD) | Instrucción maestra para la IA que implementa |
| [00_REGLAS_DE_TRABAJO.md](00_REGLAS_DE_TRABAJO.md) | Alcance por sesión, seguridad y definición de terminado |
| [01_PRODUCTO_Y_TRAZABILIDAD.md](01_PRODUCTO_Y_TRAZABILIDAD.md) | Funciones, prioridades y correspondencia con el informe |
| [02_ARQUITECTURA.md](02_ARQUITECTURA.md) | Frontend/backend, runner, datos y organización del código |
| [03_ENTORNO_LOCAL.md](03_ENTORNO_LOCAL.md) | WSL2, servicios, puertos, perfiles y variables |
| [04_CONTRATOS_Y_DATOS.md](04_CONTRATOS_Y_DATOS.md) | Eventos, estados, API y persistencia |
| [05_SEGURIDAD_Y_GATES.md](05_SEGURIDAD_Y_GATES.md) | Roles, permisos, políticas y guardrails |
| [06_EXPERIENCIA_PORTAL.md](06_EXPERIENCIA_PORTAL.md) | Pantallas, acciones, estados y accesibilidad |
| [07_PRUEBAS_Y_EVIDENCIAS.md](07_PRUEBAS_Y_EVIDENCIAS.md) | Escenarios, verificaciones y evidencia académica |
| [08_ROADMAP.md](08_ROADMAP.md) | Secuencia, dependencias y entregas demostrables |
| [09_GUIA_DEMO_Y_ENTREGA.md](09_GUIA_DEMO_Y_ENTREGA.md) | Demo final y evaluación AS-IS/TO-BE |
| [referencias/INFORME_BASE.md](referencias/INFORME_BASE.md) | Síntesis fiel del PDF y decisiones de adaptación |
| [referencias/FUENTES.md](referencias/FUENTES.md) | Documentación oficial consultada y límites de versión |
| [estado/ESTADO.md](estado/ESTADO.md) | Progreso persistente que debe mantener la IA |
| [estado/DECISIONES.md](estado/DECISIONES.md) | Decisiones técnicas, alternativas y consecuencias |
| [estado/BLOQUEOS.md](estado/BLOQUEOS.md) | Impedimentos reales sin falsos aprobados |
| [estado/SESIONES.md](estado/SESIONES.md) | Historial breve para retomar trabajo |

Los detalles de ejecución están en [hitos](08_ROADMAP.md). Todo empieza pendiente. Los comandos `chaski:*` mencionados son una **interfaz que la IA debe implementar**; no se afirma que ya existan.

## Qué significa «local»

Portal, backend, identidad, base de datos, runner, escáneres, evidencias, modelo local opcional y workloads corren en tu computadora. GitHub es la excepción externa autorizada para repositorios, PR y estados. Descargar dependencias, imágenes y bases de CVE requiere Internet en la preparación; no implica desplegar en nube. No se requiere Azure, AWS, Vercel, Railway, SonarCloud ni un runner alojado de GitHub Actions.

## Decisiones prácticas

- Mantener el clon de Backstage como raíz, tal como solicitaste; no crear otra aplicación sin justificar un bloqueo técnico.
- Ampliar Backstage con plugins propios; conservar su catálogo y Scaffolder.
- Un backend modular y un proceso runner. No seis microservicios independientes para seis nombres del informe.
- Un único clúster kind con ambientes `dev`, `qa` y `prod-local`; este último es demostración local, no producción empresarial.
- Primer servicio de referencia: Node.js + TypeScript + Fastify + pruebas. Sin imponer Java, Python y Node simultáneamente.
- Azure administrado se documenta como referencia conceptual; implementar Kubernetes, Functions HTTP/Storage Queue y gateway local con herramientas gratuitas, sin simular capacidades cloud.
- No prometer «inmutabilidad absoluta», «0 vulnerabilidades» ni mejoras de tiempo sin medirlas.
