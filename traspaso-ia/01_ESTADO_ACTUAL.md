# Estado actual

Fecha de revisión del traspaso: 2026-12-06. Repositorio `mscgh-poc/chaski`; rama `main`; commit local/remoto `ee9c58b`. En la última comprobación, el árbol estaba limpio y sincronizado con `origin/main`. Verificarlo de nuevo antes de trabajar.

| Hito | Estado del tablero | Resumen verificable |
|---|---|---|
| H00–H05 | HECHO | Diagnóstico, entorno local, identidad/RBAC, Scaffolder, GitHub/catalogación y motor de eventos según tablero/historial. |
| H06 | EN_CURSO | Runner local y scanners reales existen; H06.4 tiene artefactos/status implementados y registros reales anteriores. Falta revalidación del gate/status sobre el SHA final fusionado. H06.5 fuera de alcance por D017/D021. |
| H07 | EN_CURSO | ZIP de evidencia REAL_LOCAL, hashes, reportes nativos, auditoría y migraciones. Falta comprobar extremo a extremo con ejecución real posterior a integración. |
| H08 | PARCIAL | Git local/kind, reconciliación y trabajador están implementados; falta recorrido merge aprobado → SHA final → gate → despliegue HEALTHY. |
| H09 | PARCIAL | Recuperación y pruebas HTTP pasivas de dev registradas. Promoción QA real y recorrido completo aún pendientes. |
| H10 | PARCIAL | Provider fixture/Ollama, aplicación acotada de diff y PR borrador implementados. Falta probar el endpoint en vivo; Ollama solo si se requiere inferencia real. |
| H11 | PARCIAL | Campaña secuencial, rotación local y OPA/Conftest implementados. Smoke OPA 13/13 pasó en S037; probar campañas/rotación reales y credenciales vieja/nueva. |
| H12 | PARCIAL | Tres templates, Function HTTP+Azurite, API OpenAPI/Spectral/oasdiff, NOT_APPLICABLE y gateway Nginx. Function y seis checks APIops pasaron en S037. Gateway inválido es rechazado, pero su smoke PowerShell presenta tratamiento confuso de stderr/exit code; revisar y repetir. |
| H13 | PARCIAL | API de métricas/export CSV/JSON y panel implementados; existen consultas reales anteriores. Hace falta cohorte suficiente de despliegues/promociones para aceptación de métricas. |
| H14 | PENDIENTE | T27 integral, verificador reproducible, comparación AS-IS/TO-BE y paquete académico de evidencias sin secretos. |

## Evidencia de la última validación local

Después de activar Docker y reconstruir Backstage en S037: PostgreSQL, Keycloak y Backstage saludables; UI y health backend HTTP 200. Backend: 78 aprobadas, 3 omitidas; 18 suites pasaron y el runner reportó una suite skipped. Conftest: 13/13. Function HTTP activada por un mensaje de Azurite Queue. APIOps: seis checks. Nginx rechazó configuración inválida como se esperaba, pero el wrapper PowerShell aún requiere corregir el manejo del stderr para certificar el smoke completo.

Estas validaciones cubren unidades; no equivalen a cierre de todos los hitos. No se ejecutó el E2E que necesita fusionar el PR de demo.
