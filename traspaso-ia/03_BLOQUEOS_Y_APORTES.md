# Bloqueos, dependencias y qué aportar

Separar bloqueos externos de trabajo que corresponde al agente. En la última sesión Docker ya estaba disponible y respondió; confirmar su estado al iniciar cada continuación.

## Requiere una persona (usuario/revisor)

1. **Revisión/fusión del PR #2** en `mscgh-poc/chaski-demo-items-v2`, si sigue abierto. La revisión independiente de código y la aprobación deben hacerlas personas autorizadas. La IA no debe autoaprobar ni fusionar. Sin ese evento no se puede validar el E2E merge→deploy.
2. **Ollama** solo si se exige inferencia de modelo real para H10: tener Ollama local y un modelo ya disponible. No pagar por un proveedor ni enviar credenciales al chat. Si no se instala, dejar esa prueba como no ejecutada y describir el uso del fixture.
3. Si cambian credenciales locales o realm: restaurar configuración en `.env` local y Keycloak; nunca copiar los secretos al paquete de traspaso.

## No son bloqueos del usuario

- Smoke gateway PowerShell: corregir wrapper y probar el retorno de `docker run`.
- Implementar `chaski:verify`, T27, matriz, medición y ZIP H14.
- Ejecutar suites/smokes independientes y reparar regresiones.
- Integrar templates, catálogo, gate, tráfico Nginx y métricas dentro de datos disponibles.
- Mantener docs sincronizados con cada cambio.

## Restricciones permanentes

- Soluciones Free Tier/locales; no Sonar ni runner registrado/propio en GitHub.
- Ejecución real local gratuita es fuente de gate cuando disponible; SIMULATED siempre rotulado y nunca autoriza gate/deploy real.
- Nuevos repos `chaski-demo-*` públicos por defecto. Nunca modificar visibilidad de `mscgh-poc/chaski` ni la de repos existentes implícitamente.
- No borrar volúmenes ni usar `docker compose down -v`.
- No exponer tokens/credenciales ni subir `.env`.
