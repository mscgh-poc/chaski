# Experiencia del portal

> Política vigente D017: el usuario prioriza una demo económica con simulaciones explícitas (SIMULATED), sin Sonar ni runner propio en GitHub. Esta decisión sustituye las restricciones anteriores contra simulación y los requisitos de scanners/runner reales del perfil demo. Se conservan las integraciones reales gratuitas; una simulación nunca aprueba un gate real ni autoriza despliegues reales. Consultar estado/DECISIONES.md y AGENTS.md.

## Diseño

Chaski debe sentirse como un portal integrado a Backstage. Reutilizar componentes accesibles del sistema de UI del checkout. Marca «Chaski», navegación clara, texto en español y tokens visuales consistentes. No introducir Tailwind/Bootstrap ni otra librería de UI solo para duplicar componentes existentes.

## Pantallas

| Pantalla | Contenido real | Acciones |
|---|---|---|
| Inicio | Mis servicios, runs recientes, acciones pendientes y capacidades disponibles | Crear servicio, abrir catálogo, revisar aprobación |
| Catálogo | Componentes, APIs, recursos, owner y relaciones | Filtros por owner, tipo, entorno y salud |
| Crear | Scaffolder con microservicio, Function y API; requisitos de cada uno | Validar, previsualizar y ejecutar |
| Entidad | Overview, CI/Seguridad, Despliegues, Evidencias, Docs | Acciones según permisos y estado |
| Run | SHA, política, jobs, tiempos, findings, gate y logs redactados | Reintentar fallo técnico o solicitar Fix |
| Fix | Hallazgo, contexto permitido, provider, diff, explicación, guardrails y reanálisis | Solicitar; abrir PR; nunca «autoaprobar» |
| Despliegues | Deseado/observado, digest, ambiente, salud e historial | Desplegar dev, solicitar promoción y rollback |
| Operaciones | Campañas por repos, rotaciones y planes IaC | Previsualizar, ejecutar plan y ver fallos parciales |
| Evidencias | Bundle, manifest, hashes, herramientas y sujetos | Descargar y verificar integridad |
| Métricas | Cuatro métricas, ventana, origen, muestra y desglose | Filtrar entorno y repositorio |
| Administración | Providers, configuración no secreta, estado de protección y DLQ | Reintentos autorizados y diagnóstico |

## Estados visuales obligatorios

Loading, vacío, error, sin permiso, token ausente, integración deshabilitada, conexión caída, pendiente y éxito. No mostrar tarjetas con porcentajes constantes. Un botón no disponible explica su requisito: «Falta DAST del digest actual» o «Tu rol no puede aprobar». Ninguna acción depende solamente de ocultar el botón: el backend verifica otra vez.

Etiquetas persistentes REAL LOCAL, GITHUB REAL o FIXTURE DE PRUEBA. Los fixtures solo aparecen en herramientas de pruebas aisladas, nunca como ejecución funcional. No implementar pantallas de simulación cloud ni usar un badge «verde» para un stub. Las capacidades pendientes muestran NO_EJECUTADO o bloqueo real y una alternativa gratuita cuando exista; no aportan métricas reales.

## Flujos de aceptación de interfaz

1. Developer crea `chaski-demo-pedidos`, ve validación del nombre y owner, el resumen y una tarea Scaffolder con fases. Resultado: URL real del repo y entidad, o error con fase recuperable.
2. Ve un PR fallido: identifica job, causa, regla, archivo y SHA; abre reporte sin copiar comandos de consola.
3. Solicita Fix: entiende si es modelo local o fixture, ve diff y reanálisis. El enlace al PR solo aparece si existe.
4. Operator solicita QA/prod-local: recibe requisito faltante o solicitud pendiente. Approver diferente decide sobre el digest exacto.
5. Rollback: ve la versión anterior elegible y el cambio de estado hasta salud verificada; no cambia el badge a saludable antes del resultado real.
6. Viewer intenta POST manual: 403 aunque haya adivinado la ruta.

## Accesibilidad y rendimiento

Navegable con teclado, foco visible, labels de formulario, errores vinculados al campo, contraste y estados que no dependan solo del color. Paginación y límites para logs/tabla; no cargar todo el historial. Polling de UI con cancelación al salir y backoff ante error. Nunca utilizar captura de pantalla como único formato de evidencia técnica.
