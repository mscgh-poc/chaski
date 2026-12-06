# H14 · Pruebas integrales, documentación y entrega final

**Dependencias:** H00–H13 con parciales explicitados.  
**Contexto mínimo:** este archivo, `prompts/estado/ESTADO.md`, reglas de trabajo y las secciones pertinentes de 07_PRUEBAS_Y_EVIDENCIAS.md · 09_GUIA_DEMO_Y_ENTREGA.md.

## Objetivo y subtareas

Cerrar el trabajo como producto demostrable y documentado, con correspondencia entre promesas y resultados.

### H14.1 · Validación integral

Ejecutar la matriz de pruebas pendiente, E2E de roles y recorridos. Resolver defectos del flujo crítico. Comprobar instalación desde instrucciones en checkout limpio o directorio de validación aislado, sin borrar el workspace del usuario. Medir consumo/tiempos por perfil. Verificar ausencia de secretos y referencias a servicios cloud requeridos. Implementar `chaski:verify` como resumen real de checks ejecutados, no un script que siempre termina 0.

### H14.2 · Demo y comparación

Implementar preparación idempotente de demo y guía de cada paso con evidencia esperada. Medir creación manual versus template sobre la misma tarea, máquina, condiciones de caché y varias repeticiones. No comparar minutos reales con los 3–5 días referenciales del informe como si fueran medición de una empresa. Exportar evidencia completa con hashes y resultados negativos incluidos.

### H14.3 · Cierre documental

Completar README de arranque, manual developer/operator, arquitectura final, ADR, variables, pruebas, recuperación, limitaciones y matriz RF/RNF→evidencia. Distinguir HECHO/PARCIAL/BLOQUEADO/OPCIONAL no ejecutado. Preparar ZIP final de evidencia académica sin secretos, volúmenes ni node_modules. Conservar licencia/avisos de Backstage y declarar contribución propia. No publicar el ZIP ni hacer push remoto sin instrucción correspondiente.

Entregables: guía de demo, reporte de pruebas, resultados AS-IS/TO-BE medidos, evidencias verificables y estado final honesto.

## Criterios de aceptación del hito

- Se reproduce el Golden Path completo con evidencias reales y fallos controlados.
- Matriz funcional indica qué se implementó, qué se simuló y qué quedó pendiente.
- No se declara proyecto completo si RF obligatorio carece de validación.
- Comandos, versiones y reset/stop acotados están documentados.
- T27 pasa o el impedimento se describe con precisión en la entrega.

## Cierre de cada sesión

Continuar por unidades verificables mientras exista trabajo autorizado e independiente (AGENTS.md vigente). Guardar evidencia de la comprobación y actualizar estado, decisiones y bloqueos. Indicar el siguiente ID concreto. Si una aceptación depende de credenciales o hardware ausentes, marcarla pendiente; no fabricar un resultado ni completar otro hito para ocultar el bloqueo.

## Estado tras incorporar main · 2026-12-06

H14 sigue PENDIENTE. Main contiene S025–S035 (runner/evidencia, kind, recuperación, tres arquetipos y métricas), pero no hay evidencia de esta sesión para el recorrido integral merge→gate del SHA final→dev HEALTHY→QA. Tampoco están completados T27, las tres repeticiones AS-IS/TO-BE ni el ZIP final. El detalle ejecutable está en [el informe de pendientes](../../bloqueante/RESUMEN_H07_H11.md).
