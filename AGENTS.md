# Reglas permanentes de Chaski

Aplican a todo el repositorio y a todos los hitos actuales y futuros.

- Continuidad autorizada: no detenerse al cerrar una subtarea si existe trabajo independiente y autorizado. Avanzar por los hitos, verificando y documentando cada unidad. Ante un bloqueo, registrar lo que requiere del usuario y continuar lo independiente. Esta instrucción sustituye el límite histórico de una subtarea por sesión.

- Priorizar soluciones gratuitas, Free Tier y herramientas libres ejecutadas localmente. No proponer planes de pago cuando exista una alternativa gratuita funcional; no contratar ni introducir dependencias de servicios de pago.
- Los nuevos repositorios generados `mscgh-poc/chaski-demo-*` son públicos por defecto. Nunca cambiar la visibilidad del repositorio principal `mscgh-poc/chaski`. Una operación anterior conserva su visibilidad; no convertir repositorios existentes implícitamente al reintentar.
- Política vigente D017: priorizar una demo económica con simulaciones explícitas para H06 y flujos posteriores costosos. No instalar Sonar ni montar un runner propio en GitHub. Conservar las integraciones reales gratuitas ya operativas. Etiquetar escenarios, hallazgos y evidencias simulados como SIMULATED; nunca presentarlos como scans ejecutados, publicar un quality-gate real aprobado ni autorizar despliegues reales desde ellos. Esta decisión sustituye la prohibición anterior de simulaciones de D016.
- D021: cuando existe la ejecución real local y gratuita (runner Docker local, no registrado en GitHub; Semgrep/Trivy/Gitleaks), es la fuente del gate H06 y de lo posterior. Las simulaciones SIMULATED son complemento demostrativo y nunca sustituyen un resultado real disponible. Trabajar con `git pull --rebase`, una rama por bloque y PR a `main`.
- Nombrar cada rama de trabajo con un prefijo acorde al cambio, como `feat/`, `fix/` o `docs/`. Queda excluido el prefijo `codex/`.
- El asistente debe abstenerse de atribuirse coautoría en commits, pull requests y cualquier otro artefacto, incluso mediante trailers `Co-authored-by`.
- Actualizar los Markdown relacionados junto con cada cambio de código/configuración/pruebas: decisiones, manuales, limitaciones, estado de hitos y bloqueos. Conservar el historial como historial; no dejar instrucciones activas contradictorias.
- No publicar tokens, credenciales, archivos de entorno ni información sensible. El backend custodia secretos; revisar las fuentes exportables antes de publicar.
- Leer `prompts/00_REGLAS_DE_TRABAJO.md` y el estado vigente en `prompts/estado/`. Registrar bloqueos reales en `bloqueante/` con qué falta hacer y qué debe aportar el usuario, buscando primero alternativas gratuitas.
