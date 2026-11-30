# Roadmap y orden de trabajo

Este plan tiene **15 hitos (H00–H14)**. Son entregas técnicas, no los hitos administrativos de otro curso. No se asignan fechas sin conocer dedicación y capacidad del equipo. Cada subtarea es una sesión manejable; si excede el contexto disponible, se subdivide conservando sus criterios.

| Hito | Entrega | Dependencias |
|---|---|---|
| [H00](hitos/H00_DIAGNOSTICO.md) | Diagnóstico del checkout y plan de integración | Ninguna |
| [H01](hitos/H01_BASE_LOCAL.md) | Arranque local reproducible y esqueleto Chaski | H00 |
| [H02](hitos/H02_CATALOGO_Y_ROLES.md) | Catálogo, identidad local y autorización | H01 |
| [H03](hitos/H03_TEMPLATE_MICROSERVICIO.md) | Primer Golden Path: microservicio local | H02 |
| [H04](hitos/H04_GITHUB_REAL.md) | Publicación real en GitHub y recuperación de bootstrap | H03 |
| [H05](hitos/H05_ENGINE_EVENTOS.md) | Motor durable de eventos y detección de PR | H04 (adapter); H01–02 |
| [H06](hitos/H06_GUARD_PIPELINE.md) | Runner local, análisis reales y quality gate | H05 y H03 |
| [H07](hitos/H07_EVIDENCIAS.md) | Evidencia íntegra, auditoría y exportación | H06 |
| [H08](hitos/H08_DEPLOY_GITOPS.md) | Despliegue real en Kubernetes local y reconciliación | H07 |
| [H09](hitos/H09_DAST_PROMOCION_ROLLBACK.md) | DAST, promoción y recuperación operativa | H08 |
| [H10](hitos/H10_CHASKI_FIX.md) | Remediación asistida y reanálisis en bucle cerrado | H09 |
| [H11](hitos/H11_OPERACIONES.md) | Golden Path de mantenimiento y políticas IaC | H10 (flujo completo), H09 para operaciones |
| [H12](hitos/H12_FUNCTIONS_Y_APIOPS.md) | Segundo y tercer arquetipo: Functions y APIOps | H11; plantilla y gates H03–09 |
| [H13](hitos/H13_METRICAS.md) | Métricas del informe con datos trazables | H12; eventos de H05–11 |
| [H14](hitos/H14_CIERRE_Y_DEMO.md) | Pruebas integrales, documentación y entrega final | H00–H13 con parciales explicitados |

## Entregas demostrables

1. H00–H02: portal local, catálogo e identidades.
2. H03–H05: autoservicio real y eventos de GitHub.
3. H06–H07: validaciones y evidencia verificable.
4. H08–H09: despliegue local seguro y recuperación. **Primera entrega vertical completa.**
5. H10–H12: remediación, mantenimiento y tres arquetipos.
6. H13–H14: métricas, comparación y entrega académica.

## Dependencias que no se deben saltar

Roles antes de habilitar mutaciones; template funcional antes de publicación; identidad del commit antes del gate; gate+evidencia antes de despliegue; DAST antes de QA; aprobación independiente antes de prod-local; guardrails y reanálisis antes de llamar a Fix verificado.

La secuencia es deliberadamente lineal para una IA trabajando por partes. Si hay un bloqueo externo se pueden completar pruebas/contratos independientes del mismo hito, pero el estado no cambia a HECHO hasta la verificación real. No iniciar varios agentes ni ramas de implementación a la vez por defecto.

## Núcleo y opciones

SonarQube local, Gatekeeper admission, Argo CD, blue/green y TLS rotación son perfiles/extensiones documentadas; el núcleo usa Semgrep, OPA/Conftest, reconciliador propio, rolling update y rotación de credencial demo. Ollama es el camino real de Fix: fixture permite desarrollar el flujo, pero no cumple por sí solo RF13. GitHub real y los tres arquetipos forman parte del objetivo del trabajo.

## Reanudación

Al terminar, la IA escribe el ID siguiente en [ESTADO](estado/ESTADO.md). En una sesión nueva se leen estado, reglas, hito activo y referencias concretas; no todos los documentos. Si la sesión se corta, primero comprobar Git y evidencia del último trabajo, sin volver a implementar lo ya hecho.
