# H13 · Métricas del informe con datos trazables

## Actualización del 6 de diciembre de 2026 (S038)

En S038 se validaron en vivo con OIDC `operator` y `viewer`: aislamiento estricto `REAL_LOCAL` vs `SIMULATED`, consistencia JSON/CSV (`4` filas), `NO_DATA` en `prod-local` sin inventar `0%`, e indicador auxiliar `pipelineMedianSeconds: 62.7` calculado desde los jobs reales del runner local. H13 queda `PARCIAL` únicamente por falta de cohorte real de despliegues `prod-local` dependiente de H08/H09.

## Actualización del 4 de diciembre de 2026

S025: cuatro métricas consistentes entre CSV y JSON REAL_LOCAL. Mediana operativa de pipelines terminados (excluye contratos, otras ventanas y SIMULATED) de 48,79 s, reproducida en PostgreSQL para 11 jobs. Falta una muestra de despliegues reales para las métricas de entrega.

**Avance 2026-12-02 — PARCIAL:** motor puro y consultas (`plugins/chaski-backend/src/metrics.ts`), API `GET /metrics` y `GET /metrics/export` (CSV/JSON), pruebas unitarias que verifican el caso numérico exacto de este documento (frecuencia `1.5`, CFR `50%`, lead time `20 min`, recuperación `10 min`, `NO_DATA`, cohorte provisional e incidentes abiertos) y panel `MetricsPanel.tsx` («Métricas de entrega del laboratorio») implementados en rama `chaski/h06-h13-avance`. Pendiente validación en vivo en el portal con Docker Desktop activo.

> Política vigente D021: priorizar Free Tier y herramientas locales gratuitas; no mezclar métricas SIMULATED con resultados reales de H06/H07.

**Dependencias:** H12; eventos de H05–11.  
**Contexto mínimo:** este archivo, `prompts/estado/ESTADO.md`, reglas de trabajo y las secciones pertinentes de 04_CONTRATOS_Y_DATOS.md · 07_PRUEBAS_Y_EVIDENCIAS.md.

## Objetivo y subtareas

Mostrar las cuatro métricas solicitadas con definición explícita, tamaño de muestra y origen. No afirmar que los entornos locales representan rendimiento de producción real.

### H13.1 · Definiciones y correlación

Por defecto ventana de 7 días UTC, filtro `prod-local`, origin REAL_LOCAL, únicos deploymentId y commit SHA. Marcar panel «Métricas de entrega del laboratorio». Las cuatro métricas históricas del informe se mantienen para trazabilidad académica; no afirmar que representan todas las definiciones actuales de DORA.

- Frecuencia: despliegues exitosos del entorno objetivo en ventana / días de ventana. Mostrar conteo y despliegues/día.
- Lead time: mediana de `deployment.healthyAt - commit.committedAt` por cambio incorporado por primera vez al entorno. Registrar commits incluidos y excluir duplicados. Si no se conoce el commit, valor no disponible. Conservar aparte el indicador del informe «primer commit de rama → saludable» con etiqueta distinta para no confundirlos; squash/rebase se documenta.
- Change failure rate: despliegues distintos de la ventana que causaron un incidente atribuible o rollback / despliegues totales elegibles de esa ventana ×100. Definir ventana de observación de incidentes (inicial: 24 h); resultados recientes son provisionales.
- Tiempo de recuperación: mediana `restoredAt - detectedAt` de incidentes recuperados; incidentes abiertos se muestran aparte como tiempo transcurrido, no como 0 ni se descartan silenciosamente.

### H13.2 · Cálculo y API

Consultas sobre eventos/deployments/incidents persistidos, con índices y paginación. Mantener timestamps de ocurrencia separados de ingestión: latencia de polling no es tiempo real del commit. Excluir fixtures de métricas reales; no implementar vistas ni proveedores de simulación cloud. Probar una colección pequeña cuyo resultado se calcula manualmente y después conectar registros reales.

### H13.3 · Dashboard y exportación

Cuatro tarjetas con unidad, período, entorno, origen, muestra y tabla que permita rastrear registros. Sin muestras: «Sin datos», no 0%, no ranking élite. Agregar indicadores auxiliares: duración pipeline, demora de polling, Fix verificados/solicitados y aprovisionamiento; no etiquetarlos DORA. Exportar CSV/JSON sin información secreta y guardar definición/version del cálculo.

## Criterios de aceptación del hito

- Resultados coinciden con cálculo manual de datos de prueba y eventos reales separados.
- Duplicados no inflan frecuencia, fallos ni muestras; T26 pasa.
- Se muestran casos sin datos, incidentes abiertos y cohortes provisionales.
- Cada valor puede rastrearse a sus deployments/commits/incidents.
- No hay cifras hardcodeadas presentadas como medición real.

## Cierre de cada sesión

Continuar por unidades verificables mientras exista trabajo autorizado e independiente (AGENTS.md vigente). Guardar evidencia de la comprobación y actualizar estado, decisiones y bloqueos. Indicar el siguiente ID concreto. Si una aceptación depende de credenciales o hardware ausentes, marcarla pendiente; no fabricar un resultado ni completar otro hito para ocultar el bloqueo.

## Caso numérico de prueba (datos sintéticos, no resultados del proyecto)

Ventana exacta de 2 días: 4 cambios llegaron a aplicarse a prod-local; 3 terminaron saludables y 1 falló tras aplicar. Un despliegue inicialmente saludable produjo después otro incidente. Los 2 incidentes corresponden a despliegues distintos y ocurrieron dentro de la ventana de observación. Frecuencia esperada: 3 / 2 = 1,5 despliegues exitosos/día. Change failure rate esperado: 2 / 4 = 50%. Si los cambios incorporados con éxito tienen lead times de 10, 20 y 40 minutos, mediana = 20 minutos. Si ambos incidentes recuperados duran 5 y 15 minutos, mediana = 10 minutos.

Para el denominador de CFR, contar cambios efectivamente aplicados al entorno, incluso si fallan tras aplicar; excluir solicitudes rechazadas antes de mutar y duplicados. La frecuencia cuenta únicamente despliegues exitosos. Un rollback no se cuenta como nuevo cambio de feature en esta convención: se registra como acción de recuperación. Explicar esta definición en la UI y en exportaciones.
