# Reglas operativas para la IA

> Política vigente D021 (AGENTS.md): priorizar Free Tier y ejecución local gratuita real para H06/H07. El runner Docker local no se registra en GitHub. Mantener SIMULATED como complemento etiquetado; nunca sustituye una ejecución real disponible ni publica gate real. No instalar Sonar ni runner propio en GitHub.

## Jerarquía y alcance

La instrucción explícita del usuario manda. El código y su lockfile determinan compatibilidad técnica. Este plan define el producto; [INFORME_BASE](referencias/INFORME_BASE.md) explica su origen. Ante conflicto, documenta la decisión, no inventes una equivalencia. El plan adapta cloud a local; no reproduce Azure ni una plataforma empresarial de alta disponibilidad.

Avanza por unidades comprobables consecutivas mientras exista trabajo autorizado e independiente; no pares al cerrar una subtarea. Usa los estados PENDIENTE, EN_CURSO, HECHO, PARCIAL, BLOQUEADO OMITIDO_POR_ALCANCE y OMITIDO_POR_PERFIL. Solo HECHO cuenta como cumplido. OMITIDO_POR_PERFIL solo se usa para opciones que el plan ya declara opcionales y exige registrar el perfil. OMITIDO_POR_ALCANCE requiere una decisión explícita; no se usa por falta de tiempo de la IA.

## Antes y después

- Política permanente del usuario: priorizar Free Tier y herramientas libres/locales en todos los hitos. No proponer pago si existe alternativa gratuita funcional. Nuevos `mscgh-poc/chaski-demo-*` públicos por defecto; conservar la visibilidad de `mscgh-poc/chaski` y de operaciones históricas al reintentar.
- Mantener código, configuración, pruebas y todos los Markdown relacionados sincronizados durante cada cambio, no al final. Las limitaciones se registran con evidencia real y alternativa gratuita; no simular funcionalidades ni depender de servicios de pago. Fixtures de pruebas no son funcionalidad ni evidencia real.

- Inspecciona el estado Git sin modificar cambios del usuario. No uses `reset --hard`, limpiezas globales, reescrituras de historial ni borrado de volúmenes.
- Usa prefijos de trabajo como `feat/`, `fix/` y `docs/` según AGENTS.md. El asistente se abstiene de atribuirse coautoría en cualquier contribución.
- Crea una rama de trabajo propia si corresponde y el árbol lo permite, preservando cambios existentes. No hagas commits/push automáticos ajenos al alcance solicitado.
- Identifica instrucciones `AGENTS.md` de las rutas que vas a tocar. Respeta los estándares existentes.
- Lee primero los archivos más cercanos al problema. No compiles todo el framework como primera respuesta a una modificación de un plugin.
- No cambies de package manager ni regeneres el lockfile completo para solucionar un error local.
- No añadas dependencias pesadas sin necesidad demostrable. No añadas `latest` a imágenes o herramientas que afecten reproducibilidad.
- No uses comandos shell compuestos con texto ingresado por usuarios; usa argumentos separados y validación.
- Actualiza la documentación operativa junto a cada comando nuevo. En Windows indica si el bloque es Bash/WSL2 o PowerShell. No mezcles sintaxis de CMD con PowerShell.

## Definición de terminado de una subtarea

1. Comportamiento implementado, conectado al flujo real y sin botones ficticios.
2. Prueba positiva y negativa cuando la función decide permisos, gates, reintentos o despliegues.
3. Persistencia real si la tarea gestiona estado; reinicio comprobado en el hito correspondiente.
4. Ningún secreto en frontend, logs, repositorio o evidencia.
5. Comandos de reproducción documentados y ejecutados cuando el entorno lo permite.
6. Estado y siguiente paso escritos. No confundir «código creado» con «función probada».

## Qué no hacer

No iniciar H10 para evitar cerrar H06. No crear dashboards con números fijos para simular datos reales. No implementar simultáneamente Redis, RabbitMQ y Kafka. No instalar Argo CD, Vault, Grafana y SonarQube por defecto desde el primer hito. No eliminar las pruebas del upstream ni prometer ejecutarlas todas. No desactivar autenticación global por comodidad. No usar un token de GitHub como identidad del usuario del portal.

## Bloqueos y continuidad

Bloqueos legítimos: owner/token ausentes, permisos insuficientes, Docker sin acceso, imágenes no descargables, memoria insuficiente, incompatibilidad comprobada del checkout. Registra mensaje redactado, intento, efecto y solución. Una política deny-all por herramienta ausente es más honesta que fabricar un aprobado. Trabaja en pruebas con fixtures declaradas si son independientes, manteniendo pendiente la validación real.

## Evidencia de sesión

Guardar en `chaski/evidence/dev-sessions/<id>/` los logs necesarios, sin secretos ni volúmenes completos. Registrar versión/commit, comandos y fecha. Estos archivos se excluyen de Git por defecto; sí se versiona un resumen pequeño en `prompts/estado/SESIONES.md`. Las evidencias de producto siguen H07.
