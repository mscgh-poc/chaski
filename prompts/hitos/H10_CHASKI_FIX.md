# H10 · Remediación asistida y reanálisis en bucle cerrado

> **Estado (2026-12-06 · S038): HECHO** (probado en vivo con Ollama `llama3.2:latest` `REAL_LOCAL`, `fixture` `SIMULATED`, guardrail `400 REJECTED_BY_GUARDRAILS`, PR borrador `#2` en `chaski/fix/cf713799` sin automerge, reanálisis completo por runner local `0a823e04` y escalado `409 FIX_ESCALATED`).

**Avance 2026-12-02 — PARCIAL:** propuestas fixture y adaptador Ollama local opcional,
límites de contexto/respuesta/diff, rutas restringidas y UI de revisión implementados.
Sin modelo local comprobado, aplicación del parche, PR o reanálisis. RF13 no cumplido.
Ver [guía actual](../../chaski/docs/fix-operaciones.md) e [informe](../../bloqueante/RESUMEN_H07_H11.md).

**Dependencias:** H09.  
**Contexto mínimo:** este archivo, `prompts/estado/ESTADO.md`, reglas de trabajo y las secciones pertinentes de 05_SEGURIDAD_Y_GATES.md · 04_CONTRATOS_Y_DATOS.md · 07_PRUEBAS_Y_EVIDENCIAS.md.

## Objetivo y subtareas

Implementar propuesta de parche acotada, verificada y revisable. La IA del producto es distinta de la IA que está desarrollando Chaski.

### H10.1 · Contexto y providers

Definir interfaz FixProvider con entrada validada y salida estructurada: explicación, unified diff y riesgos. Provider `ollama` para modelo local, sin herramientas shell ni acceso directo al repositorio completo. Timeouts, tamaño máximo de contexto, modelo/version y respuesta inválida. Provider `fixture` separado para tests/demo determinista; la UI lo etiqueta y sus resultados no certifican remediación IA real. Falta de modelo deja provider disabled o bloqueado, no llama a una API cloud automáticamente.

### H10.2 · Guardrails antes de aplicar

Parser de diff robusto y validación de paths, extensiones, 50 líneas agregadas+eliminadas, 3 archivos, límite de bytes, symlinks, binarios, renombres y cambios a tests/políticas/CI. Verificar que la propuesta tiene relación con el hallazgo y no desactiva el control. La explicación del LLM no reemplaza las reglas determinísticas. Pruebas con instrucciones maliciosas embebidas en comentarios/logs deben conservar restricciones.

### H10.3 · Rama, PR y reanálisis

Crear worktree aislado del SHA fallido; aplicar parche sin force ni sobrescritura de otra rama. Publicar rama `chaski/fix/<run-id>` y PR real mediante adapter del backend. Target: rama original si la operación corresponde a reparación de un PR, dejando vínculo con PR original; nunca merge automático. Reejecutar suite completa por nuevo SHA, deduplicando con poller. Un intento fallido se escala y no se reactiva por su propio gate.failed.

### H10.4 · Demostración completa

Usar error pequeño reproducible del servicio, por ejemplo validación incorrecta que rompe una prueba y una regla de seguridad acotada. Ver diff, límites, tests antes/después y PR pendiente humano. Probar ruta prohibida, exceso de líneas, base cambiada, respuesta inválida y fallo del nuevo análisis. Separar evidencia real del LLM local y tests con fixture.

## Criterios de aceptación del hito

- Propuesta permitida se aplica en rama aislada y nuevo SHA obtiene análisis completo.
- Modelo no recibe token ni puede editar CI/políticas; T19–21 pasan.
- No hay autoaprobación, automerge ni bucle ilimitado.
- Provider real y fixture se distinguen en todos los reportes.
- Sin prueba con modelo local, RF13 queda PARCIAL y la limitación aparece en demo final.

## Cierre de cada sesión

Continuar por unidades verificables mientras exista trabajo autorizado e independiente (AGENTS.md vigente). Guardar evidencia de la comprobación y actualizar estado, decisiones y bloqueos. Indicar el siguiente ID concreto. Si una aceptación depende de credenciales o hardware ausentes, marcarla pendiente; no fabricar un resultado ni completar otro hito para ocultar el bloqueo.
