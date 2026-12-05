# Evidencias de producto — H07 en desarrollo

Actualización H07: el listado REAL_LOCAL entrega `{items}` como espera el portal.
`GET /api/chaski/evidence/runs/:id/receipt` y el botón **Descargar recibo** entregan
manifestHash/zipHash externos tras verificar integridad, con el mismo alcance que ZIP.
Permite usar `verify-evidence.mjs zip archivo.zip recibo.json` sin conexión al backend.
No se sustituye un digest ausente por un digest sintético.

Política D017: se podrán sellar bundles de escenarios simulados, siempre con
origen SIMULATED en manifiesto, resumen, UI y exportación. Un hash verifica los
bytes y no prueba ejecución real de scanners. La implementación integra este
origen en el flujo demo, sin cambiar evidencia histórica.

El módulo evidence implementa directorios con UUID, escritura temporal y rename
atómico, manifiestos con tamaño/SHA-256 y verificación contra un hash externo.
Rechaza rutas arbitrarias, symlinks y archivos excesivos. Sus pruebas aisladas
comprueban alteración de bytes y traversal; no son bundles de calidad reales.

Integrado para simulaciones: hash del manifiesto en PostgreSQL, auditoría
encadenada con secuencia/lock transaccional, acceso por alcance del repositorio
y descarga del manifiesto desde UI tras verificación. Los bundles incluyen
report.json y summary.txt marcados SIMULATED. No se publican estados GitHub.
GET `/api/chaski/simulations/<runId>/evidence` devuelve el manifiesto/hash;
rechaza acceso ajeno con 404 y alteraciones con 409. No acepta rutas de archivos.
Implementado H07: ZIP completo y determinista (manifest.json, report.json y
summary.txt), hash del ZIP en DB fuera del ZIP, verificador externo de archivos
y cadena de auditoría, retención explícita y protección de evidencias mediante holds.
La comprobación de recuperación real está en curso. No se afirma almacenamiento WORM.
Si falla la transacción después de sellar, puede quedar un directorio huérfano
sin registro accesible; su limpieza deberá integrarse a la retención explícita.

## Exportar y verificar (PowerShell o Bash)

En el laboratorio, descarga primero **ZIP** y luego **manifiesto**. Este último
incluye zipHash y manifestHash como recibo externo. Conserva ese recibo en un lugar
de confianza: alguien con control de DB/disco podría reescribir hashes y archivos.

```text
node chaski/scripts/verify-evidence.mjs zip SIMULATED-run.zip SIMULATED-run-manifest.json
node chaski/scripts/verify-evidence.mjs audit auditoria.json
```

El verificador no extrae ZIP ni ejecuta contenido y no requiere token. Rechaza
bytes alterados, archivos ausentes/extra, rutas inseguras y cadenas truncadas frente
a su cabecera. GET `/api/chaski/evidence/audit` entrega un snapshot consistente
solo al operador; la cadena ya incluye sellado de bundles REAL_LOCAL y creación/purga
de simulaciones. El status GitHub y las descargas no se registran como eventos aún;
acciones de despliegue/Fix tampoco existen.

## Retención explícita

GET `/api/chaski/evidence/retention?days=30` lista candidatos SIMULATED y REAL_LOCAL;
days entre 1 y 3650. Para `REAL_LOCAL`, `POST /api/chaski/evidence/runs/<jobId>/hold`
con `{ "reason": "release:referencia" }` crea protección auditada y
`POST /api/chaski/evidence/runs/<jobId>/purge` con `{ "days": 30 }` purga solo
ese bundle vencido y sin hold. Ambas acciones requieren operador.
La protección no se puede retirar mediante la API; no se ejecuta purga automática.
POST `/api/chaski/simulations/<id>/hold` con `{ "reason": "release:referencia" }`
protege evidencia; no hay endpoint para retirar esa protección.
POST `/api/chaski/simulations/<id>/purge` con `{ "days": 30 }` purga únicamente
ese bundle vencido y sin hold. Solo operador; no hay purga automática. Las futuras
releases deberán crear un hold antes de usar evidencia. No se borran DB, recibos
ni auditoría: las lecturas del bundle purgado devuelven 410. Reintentar purga es
idempotente. Se validan rutas absolutas bajo la raíz y se rechazan enlaces.

## Evidencia real del runner

El backend genera bundles `REAL_LOCAL` de jobs de
pipeline terminados, con resultados estructurados (sin copiar stdout/stderr crudos),
digest de imagen, resultado del gate, ZIP reproducible y hashes persistidos en
`runner_evidence`. El sellado registra también un evento en la misma cadena de
auditoría. El panel REAL_LOCAL en el portal lista bundles y permite descargar ZIP
o recuperar el sellado. `GET /api/chaski/evidence/runs` lista solo ejecuciones visibles para la
identidad; `GET /api/chaski/evidence/runs/:id/archive` verifica hashes antes de
descargar. `POST /api/chaski/evidence/runs/:id/recover` permite al dueño del repo u
operador reintentar el sellado idempotente. La migración se comprobó en PostgreSQL. Los holds y la purga son explícitos.

Con la pila activa, desde PowerShell, usar `node chaski/scripts/verify-runner-run.mjs before <jobId>@<sha>` y repetir con `after` tras `docker compose restart backstage` y la recuperación de OIDC. Se pueden pasar varios pares en una ejecución. El comando descarga el ZIP y el recibo, comprueba los hashes con el verificador independiente, rechaza un byte alterado y contrasta los bytes y el recibo después del reinicio. La copia local queda en `chaski/evidence/dev-sessions/H06-H07-S025/`, ignorada por Git.

El operador puede proteger el ZIP de un candidato de release mediante `POST /api/chaski/evidence/runs/:id/hold` con una razón que incluya su SHA. Repetir la solicitud mantiene un único hold y una entrada de auditoría. La asociación automática a releases reales depende del flujo de despliegue real.

El release GitOps local de H08.2 guarda el ID del run y el hash de su manifiesto. Al publicar en dev verifica el recibo con OIDC y protege el ZIP mediante un hold idempotente antes de escribir el commit de release.
