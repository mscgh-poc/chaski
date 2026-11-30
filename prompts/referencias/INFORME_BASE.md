# Informe base y adaptación razonada

## Documento recibido

**Archivo:** `Informe_Chaski_Propuesta_Automatizacion_2026-2.pdf`, 18 páginas según extracción y paginación del documento.  
**Curso:** Automatización y Control de Software. **Institución:** UNMSM, Facultad de Ingeniería de Sistemas e Informática, E.P. Ingeniería de Software.  
**Docente:** Gamarra Moreno, Juan.  
**Integrantes del informe:** Cristóbal Rojas, Mihael Jhire (23200329); Solis Cunza, Miguel Alonso; Montes Ramos, Carol Sofia; Montes Ramos, Cristhian; Arroyo Tapia, Luis; Aldana Chavez, David.

Título del informe: «Chaski: Plataforma interna para desarrolladores (IDP) y entrega continua segura con gobernanza DevSecOps y remediación asistida por inteligencia artificial».

Esta es una síntesis de requisitos para que el paquete pueda usarse sin volver a adjuntar el PDF. No pretende sustituir la redacción académica completa ni afirmar que el informe describe un sistema ya implementado.

## Objetivos extraídos

- O1: arquitectura EDA y autoservicio de repositorios con plantillas.
- O2: rutas doradas para desarrollador y para mantenimiento/DevOps.
- O3: protección de ramas, gates y políticas de despliegue/aprobación.
- O4: unitarias, SAST, SCA, secretos y DAST.
- O5: agente de corrección con límites y reanálisis automático.
- O6: evidencias, SBOM, SARIF, bitácoras y métricas DORA.

## Módulos del informe → implementación

| Informe | Implementación en este plan |
|---|---|
| Chaski Portal | App Backstage + plugin Chaski, Catalog y TechDocs |
| Chaski Engine | Servicios backend, PostgreSQL outbox y handlers |
| Chaski Template | Scaffolder + skeletons + módulo de acciones |
| Chaski Guard | Política central + runner + normalización de resultados |
| Chaski Fix | Provider local, guardrails, rama/PR y reanálisis |
| Chaski Deploy | Repositorio desired-state Git, reconciliador y kind |
| Chaski Metrics (sección 4.4.7) | Consultas trazables y dashboard del plugin |

## Requisitos que se conservaron

Tres arquetipos: contenedores/Helm, Azure Functions y APIOps. Catálogo extensible a PostgreSQL/Redis/frontends en el futuro. Golden Path de desarrollo: onboarding, repo, desarrollo/PR, validación, remediación y entrega a dev. Golden Path de operaciones: IaC, campañas de parches, rotación, políticas y rollback. Eventos del anexo A, pipeline del anexo B y ciclo de Fix del anexo C están mapeados en los documentos técnicos.

Las restricciones explícitas de Fix incluyen no tocar CI y no exceder 50 líneas. Se conserva el límite y se endurece mediante suma de agregadas+eliminadas y validación de rutas. Reanálisis fallido escala a humano. Cobertura mínima del servicio: 80%. La revisión humana sigue siendo obligatoria antes de integrar/promover donde corresponda.

## Cambios por la instrucción actual del usuario

| Aspecto | Informe | Adaptación y razón |
|---|---|---|
| Hosting | Ecosistema cloud | Todos los servicios de plataforma/workload se ejecutan localmente |
| Base del portal | Portal conceptual | Backstage es la base explícitamente elegida |
| Eventos Git | Webhooks seguros | Polling real para no necesitar callback público; webhook local opcional |
| CI | Workflows reutilizables | Runner local obligatorio y contrato reutilizable; workflows exportables opcionales |
| Azure | AKS, Functions, Key Vault, identidades | Equivalentes locales gratuitos reales; capacidades administradas solo como referencia conceptual según D016, sin simulaciones |
| Fix aplica en rama activa | Cambio directo al PR | Rama de reparación aislada y PR revisable; evita pisar trabajo |
| SCA | Tabla: críticas con parche; anexo: altas/críticas | Perfil estricto bloquea HIGH/CRITICAL; decisión visible |
| Evidencia inmutable | Inmutabilidad conceptual | Sellado + hashes verificables; reconocer límite de administrador local |
| DORA lead time | Primer commit de rama a producción | Separar esa medición del lead time por commit incorporado |
| Rollback <2 min / bootstrap <3 min | Metas propuestas | Objetivos medidos con equipo/caché identificados, sin garantía |

## Aspectos del informe que no deben sobredimensionarse

La tabla AS-IS/TO-BE describe un escenario arquetípico y tiempos de referencia. No aporta un dataset empresarial de diagnóstico. No usar esos valores como observaciones reales ni prometer mejoras porcentuales antes de medir.

DAST Baseline es inspección pasiva y no acredita por sí solo detección de inyecciones/autorización. API Scan activo se usa sobre objetivos locales controlados; pruebas de autorización específicas siguen siendo necesarias. OPA en pipeline no equivale a Gatekeeper de admisión. Un workload en kind no equivale a AKS administrado. Estos límites mejoran la precisión de la exposición sin quitar la intención del informe.
