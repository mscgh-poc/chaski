# Producto, requisitos y trazabilidad

> Política vigente D017: el usuario prioriza una demo económica con simulaciones explícitas (SIMULATED), sin Sonar ni runner propio en GitHub. Esta decisión sustituye las restricciones anteriores contra simulación y los requisitos de scanners/runner reales del perfil demo. Se conservan las integraciones reales gratuitas; una simulación nunca aprueba un gate real ni autoriza despliegues reales. Consultar estado/DECISIONES.md y AGENTS.md.

## Usuarios y objetivo

**Desarrollador:** crea un componente, consulta su dueño y documentación, abre un PR, ve por qué falla y solicita una propuesta de corrección.  
**Operador:** controla despliegues, políticas y campañas; rota credenciales locales y revierte una versión.  
**Aprobador:** revisa una promoción a `prod-local`, con separación respecto de quien la solicita.  
**Lector:** consulta catálogo y evidencias autorizadas sin mutar recursos.

Chaski reduce pasos repetitivos y hace demostrables las condiciones de control. Se evalúa un prototipo académico, no tiempos de una empresa ni una implementación certificada.

## Requisitos funcionales

| ID | Función observable | Entrega | Referencia del informe |
|---|---|---|---|
| RF01 | Portal Chaski integrado a Backstage y navegación coherente | H01 | 4.4.1 Portal |
| RF02 | Catálogo con owner, sistema, API, recursos y documentación | H02 | 4.4.2 |
| RF03 | Identidad local, roles y autorización en servidor | H02 | O3, 4.4.3–4.4.4 |
| RF04 | Crear microservicio desde plantilla validada | H03 | O1, arquetipo 1 |
| RF05 | Crear repo GitHub, publicar skeleton y registrar entidad | H04 | 4.4.3 paso 1 |
| RF06 | Detectar PR/commit/merge sin túnel y evitar duplicados | H05 | 4.3, anexo A |
| RF07 | Lint, pruebas, cobertura, SAST, SCA, secretos e IaC | H06 | O4, 4.4.6, anexo B |
| RF08 | Gate determinístico por SHA y estado visible en GitHub | H06 | O3, anexo B |
| RF09 | Evidencias descargables, SBOM, SARIF y auditoría verificable | H07 | O6, 2.3 |
| RF10 | Desplegar imagen validada en Kubernetes local con GitOps | H08 | O2, 4.4.3–4.4.4 |
| RF11 | DAST pasivo y activo en objetivo local aislado | H09 | 4.4.6 |
| RF12 | Promociones aprobadas, salud y rollback automático acotado | H09 | O2–O3, 4.4.4 |
| RF13 | Chaski Fix: diagnóstico, parche, rama aislada y reanálisis | H10 | O5, 4.4.5, anexo C |
| RF14 | Campaña de parches, rotación local y políticas IaC | H11 | 4.4.4 |
| RF15 | Azure Functions local HTTP/cola y APIOps con gateway local | H12 | arquetipos 2 y 3 |
| RF16 | Cuatro métricas del informe calculadas desde eventos | H13 | 4.4.7 |
| RF17 | Demo reproducible y comparación AS-IS/TO-BE medida | H14 | 2.3, 4.2 |

## Requisitos no funcionales y aceptación

| ID | Requisito | Cómo comprobarlo |
|---|---|---|
| RNF01 | Ejecución local sin suscripción cloud | Arrancar y completar ciclo usando solo servicios locales y GitHub |
| RNF02 | Reinicios sin pérdida de eventos aceptados | Reiniciar backend/runner entre aceptación y consumo; procesar una vez el efecto |
| RNF03 | Trazabilidad por commit y artefacto | Gate, evidencia, promoción y despliegue muestran SHA y digest coincidentes |
| RNF04 | Control de acceso en API | Peticiones directas no autorizadas devuelven 401/403 |
| RNF05 | Operaciones repetibles | Repetir misma solicitud devuelve operación previa, sin segundo repo/deploy |
| RNF06 | Fallo seguro | Scanner ausente/time-out nunca produce gate aprobado |
| RNF07 | Recursos acotados | Runner concurrency=1 inicial; medir memoria, tiempos y límites reales |
| RNF08 | Reproducibilidad | Versiones, lockfile, imágenes y políticas identificadas; instalación documentada |
| RNF09 | Transparencia | Etiquetas REAL_LOCAL, REAL_GITHUB, FIXTURE_TEST o NO_EJECUTADO; fixtures solo en pruebas, sin simulaciones de producto |
| RNF10 | UX útil | Cada fallo explica causa, evidencia y siguiente acción permitida |

## Alcance por nivel

- **Entrega vertical intermedia, H00–H09:** servicio → repo → PR → gate local → evidencia → deploy → DAST → promoción/rollback. Ya es una demo funcional; todavía no es el informe completo.
- **Entrega completa académica, H00–H14:** añade Fix, operaciones, tres arquetipos, métricas y mediciones.
- **Extensiones no obligatorias:** Argo CD, Gatekeeper admission, despliegue blue/green avanzado, autoscaling real medido, broker externo, Grafana/Prometheus, firma Sigstore, múltiples lenguajes.

## Correspondencia cloud/local

| Elemento previsto | Decisión | Evidencia y límite |
|---|---|---|
| AKS | Kubernetes real con kind | Mismos conceptos de Deployment/Service/Helm; no administración AKS |
| Azure Functions | Runtime local + Azurite | HTTP y Storage Queue reales; Event Hubs fuera del núcleo |
| API Management | Gateway Nginx local con OpenAPI y validación | Routing real gratuito; políticas administradas Azure solo como referencia conceptual |
| Key Vault / Managed Identity | Credencial de servicio demo y secreto Kubernetes local | Rotación real local; identidad federada Azure solo como referencia conceptual |
| OIDC de la nube | OIDC de usuarios con Keycloak local | No confundir login del portal con identidad de workload Azure |
| Storage cloud | Archivos locales + PostgreSQL + hashes | Evidencia de manipulación detectable; no WORM externo |
| GitHub Actions alojado | Runner Chaski local | CI real local; workflows exportables opcionales desactivados por defecto |
| SonarCloud | SonarQube local opcional por perfil | Semgrep obligatorio; no depender de planes cloud |
| Modelo LLM remoto | Ollama local como opción real | Si no existe modelo, RF13 bloqueado; fixtures solo para pruebas aisladas |
| Terraform/Bicep cloud | Plantillas ilustrativas y validación estática | Prohibido `apply`/deploy contra Azure |

No simular algo por el solo hecho de ser costoso de implementar. Primero intentar la alternativa local del plan; si no funciona, registrar bloqueo. Las cifras de «3 minutos» y «2 minutos» del informe son metas a medir, no datos obtenidos.
