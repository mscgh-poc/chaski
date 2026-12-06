# Plan de trabajo restante

Trabajar en bloques pequeños sobre ramas `feat/`, `fix/` o `docs/`, respetando AGENTS.md (PR a `main`, sin prefijo `codex/`). Actualizar Markdown en paralelo. No elevar estados hasta reunir evidencia de aceptación.

## Prioridad 1: recorridos independientes y regresiones

- **H06–H07:** ejecutar typecheck, suite backend y pruebas del portal; arrancar runner local gratuito y comprobar un job REAL_LOCAL que produce status para SHA exacto, artefactos nativos, ZIP/recibo y verificación de hashes tras reinicio PostgreSQL.
- **H10:** smoke OIDC para creación/aplicación del fix; confirmar rama, PR borrador sin automerge, límites y permisos. Para modelo real se necesita Ollama/modelo local; la fixture no cierra la parte de inferencia.
- **H11:** usar repos demo existentes para campaña de dos repos; probar idempotencia y resultado parcial. Rotar credencial de workload y demostrar aceptación nueva/rechazo vieja sin escribir valores a logs.
- **H12.3:** reparar `chaski/scripts/gateway-smoke.ps1`. Capturar stderr y `$LASTEXITCODE` de Docker sin que PowerShell convierta rechazo esperado en excepción; verificar config válida, config inválida rechazada y rollback restaurado. Luego probar requests HTTP a las rutas del gateway, no solo `nginx -t`.
- **H12 integrado:** generar Function/API desde Scaffolder, registrar entidades, validar gate por arquetipo (incluido `NOT_APPLICABLE` con razón) y hacer llamada HTTP a la API a través de Nginx.
- **H13:** contrastar API/panel/CSV con la misma consulta; comprobar permisos y procedencia REAL_LOCAL. Explicitar `NO_DATA` donde la base aún no tiene despliegues de QA.

## Prioridad 2: recorrido condicionado por revisión humana

PR #2 de `mscgh-poc/chaski-demo-items-v2` quedó listo para revisión según S035. El usuario/revisor debe aprobarlo. Tras merge, comprobar en orden: evento de merge y SHA resultante; job `pipeline.merge`; gate y evidencia ligados a ese SHA; despliegue dev HEALTHY con digest coincidente; health monitor/rollback según criterios; preflight/promoción QA. No autoaprobar, auto fusionar ni usar el SHA previo al merge como sustituto.

## Prioridad 3: H14 y entrega

- Implementar `chaski:verify` como orquestador honesto: cada check indica ejecutado/omitido/bloqueado, comando, código de salida y evidencia. Error de herramienta debe fallar, nunca producir éxito por defecto.
- Resolver T27 en checkout/directorio aislado sin borrar ni resetear el workspace del usuario.
- Preparar matriz requisito → prueba → evidencia → origen → estado.
- Medir AS-IS y TO-BE en la misma máquina, tarea y condiciones, mínimo tres repeticiones por modo cuando sea viable. Publicar valores crudos, dispersión y límites; no usar cifras referenciales como mediciones.
- Crear archivo de evidencia final con manifiesto/hash reproducible. Excluir `.env`, secretos, volúmenes, `node_modules`, logs crudos sensibles y copias upstream innecesarias; verificar el artefacto antes de entregarlo.
- Finalizar manual developer/operator, decisiones, arquitectura, instalación, recuperación y limitaciones; reflejar qué quedó REAL_LOCAL, SIMULATED y no ejecutado.
