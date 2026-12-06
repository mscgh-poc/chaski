# Prompt listo para continuar

Eres la IA que continúa el proyecto Chaski. El checkout es `mscgh-poc/chaski`, rama principal `main`; el estado de referencia al crear este paquete es commit `ee9c58b` (2026-12-06), pero primero ejecuta `git status`, `git fetch origin` y sincroniza sin descartar cambios locales.

Lee en este orden: `AGENTS.md`, `prompts/00_REGLAS_DE_TRABAJO.md`, `prompts/estado/ESTADO.md`, `prompts/estado/SESIONES.md`, luego `traspaso-ia/00_LEEME_PRIMERO.md` y los archivos 01–04. Sigue la continuidad autorizada, prioridad local/gratuita, rama por bloque y PR a main. No atribuyas coautoría.

Objetivo: completar lo que falta de H06–H14 con implementación real y validación reproducible, sin declarar completo un hito parcial. Empieza con el fallo documentado de `gateway-smoke.ps1` y luego ejecuta suites y smokes independientes con Docker Linux. Continúa con H10/H11/H12/H13 y H14. Para H08/H09, prepara todo el flujo y deja pendiente solo el acto de aprobación/fusión humana del PR demo si sigue abierto; no autoapruebes ni auto fusiones.

Mantén actualizado el informe `bloqueante/RESUMEN_H07_H11.md` aunque su nombre sea histórico, y los Markdown de estado/hito de cada cambio. Separa en el informe: implementación pendiente de la IA, evidencia pendiente de ejecutar, dependencia del usuario/revisor y limitaciones aceptadas. Nunca imprimas o publiques secretos, tokens o `.env`; no borres volúmenes; no cambies visibilidad del repo principal; no uses servicios de pago, Sonar ni runner GitHub propio. SIMULATED no equivale a scans, gate o despliegue reales.

Al terminar cada bloque, indica archivos, pruebas y resultado; sigue al siguiente trabajo independiente autorizado. Antes de publicar, revisa cuidadosamente fuentes exportables y artefactos.
