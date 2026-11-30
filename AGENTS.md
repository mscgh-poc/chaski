# Reglas permanentes de Chaski

Aplican a todo el repositorio y a todos los hitos actuales y futuros.

- Continuidad autorizada: no detenerse al cerrar una subtarea si existe trabajo independiente y autorizado. Avanzar por los hitos, verificando y documentando cada unidad. Ante un bloqueo, registrar lo que requiere del usuario y continuar lo independiente. Esta instrucción sustituye el límite histórico de una subtarea por sesión.

- Priorizar soluciones gratuitas, Free Tier y herramientas libres ejecutadas localmente. No proponer planes de pago cuando exista una alternativa gratuita funcional; no contratar ni introducir dependencias de servicios de pago.
- Los nuevos repositorios generados `mscgh-poc/chaski-demo-*` son públicos por defecto. Nunca cambiar la visibilidad del repositorio principal `mscgh-poc/chaski`. Una operación anterior conserva su visibilidad; no convertir repositorios existentes implícitamente al reintentar.
- Implementar y comprobar funcionalidad real. Los fixtures son pruebas aisladas identificadas como tales, nunca reemplazan servicios, ejecuciones o evidencias reales. No simular capacidades cloud ni resultados de calidad.
- Actualizar los Markdown relacionados junto con cada cambio de código/configuración/pruebas: decisiones, manuales, limitaciones, estado de hitos y bloqueos. Conservar el historial como historial; no dejar instrucciones activas contradictorias.
- No publicar tokens, credenciales, archivos de entorno ni información sensible. El backend custodia secretos; revisar las fuentes exportables antes de publicar.
- Leer `prompts/00_REGLAS_DE_TRABAJO.md` y el estado vigente en `prompts/estado/`. Registrar bloqueos reales en `bloqueante/` con qué falta hacer y qué debe aportar el usuario, buscando primero alternativas gratuitas.
