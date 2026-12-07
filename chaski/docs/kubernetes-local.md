# Kubernetes local de Chaski

H08.1 usa Docker Desktop Linux, PowerShell 7.3+, kubectl 1.34, Node y kind 0.31.0. El config fija el nodo Kubernetes 1.34.3 por digest. Preparación para Windows AMD64 desde la raíz del repo.

```powershell
$dir = New-Item -ItemType Directory -Force chaski/runtime/kind
$asset = 'https://github.com/kubernetes-sigs/kind/releases/download/v0.31.0/kind-windows-amd64'
$kind = Join-Path $dir.FullName 'kind.exe'
Invoke-WebRequest $asset -OutFile $kind
$expected = ((Invoke-RestMethod "$asset.sha256sum").Trim() -split '\s+')[0]
if ((Get-FileHash $kind).Hash -ne $expected) { throw 'Checksum inválido' }
& $kind create cluster --name chaski-lab --kubeconfig chaski/runtime/kind/admin.yaml --config chaski/infra/kind/cluster.yaml --wait 180s
```

El API server escucha en loopback. El kubeconfig contiene credenciales administrativas y queda bajo `chaski/runtime/`, ignorado por Git. El script además comprueba que el puerto en ese kubeconfig corresponde al nodo Docker etiquetado `chaski-lab`. El perfil crea los tres namespaces y limita la identidad del reconciliador a recursos de despliegue de dev. El smoke verifica el rol mediante impersonación administrativa. H08.2 usa un token temporal de esa cuenta para la reconciliación real.

Obtener el ZIP y recibo directamente de la API local con OIDC. En la ejecución S027 se usó el job aprobado de la demo v2.

```powershell
$job = 'e8b6b0ea-9124-41bc-83d1-2bae8440f563'
$sha = 'a34322acab25dd6d729dc143cdee072782629f7b'
node chaski/scripts/verify-runner-run.mjs before "$job@$sha"
$base = "chaski/evidence/dev-sessions/H06-H07-S025/$job"
& ./chaski/scripts/kind-smoke.ps1 -Archive "$base.zip" -Receipt "$base.json" -Image chaski-local/chaski-demo-items-v2:a34322acab25
```

El smoke usa el recibo local como ancla de integridad. Comprueba el gate `PASS`, el SHA y el ID Docker antes de importar. Si el ID aprobado es un índice OCI, compara el destino importado por containerd y sigue el manifiesto de la plataforma hasta la configuración que ejecuta el pod. El chart usa un tag derivado del digest y `imagePullPolicy: Never`. La respuesta HTTP valida la salud. El SHA se verifica mediante la etiqueta OCI y la cadena de digests.

Para acceder al servicio desde el host, mantener este comando abierto y consultar `http://127.0.0.1:18080/health/ready` desde otra terminal.

```powershell
kubectl --kubeconfig chaski/runtime/kind/admin.yaml --context kind-chaski-lab -n chaski-dev port-forward --address 127.0.0.1 service/chaski-h08-smoke 18080:80
```

## Estado deseado y reconciliación

Sobre el clúster existente y con las variables del ejemplo anterior, ejecutar desde PowerShell.

```powershell
& ./chaski/scripts/kind-smoke.ps1 -Archive "$base.zip" -Receipt "$base.json" -Image chaski-local/chaski-demo-items-v2:a34322acab25 -PublishDesiredState
& ./chaski/scripts/kind-reconciler-credential.ps1
& ./chaski/scripts/kind-reconcile.ps1
```

La publicación comprueba el recibo contra la API con OIDC, protege el ZIP mediante hold y escribe `release.json` y `workload.yaml` en un commit de dev. El bare `chaski/runtime/gitops/desired.git` y su copia de trabajo están separados del checkout que ejecuta pruebas. Repetir la publicación del mismo contenido conserva el commit. El hold se conserva si falla una operación posterior y permite reintentar sin perder evidencia.

El reconciliador toma una instantánea de la referencia Git, compara el estado con Kubernetes y aplica el manifiesto con su propio administrador de campos. Git tiene prioridad para los campos declarados del workload. Los recursos fuera del manifiesto quedan fuera de la reconciliación. Ejecutar `kind-reconcile.ps1 -Watch` para observar commits y drift cada 15 segundos. En Windows el comando usa `diff.exe` del PATH o el incluido en Git for Windows. Renovar la credencial de una hora con `kind-reconciler-credential.ps1` si expira. Su configuración queda en `chaski/runtime/kind/reconciler.json`.

Para probar drift, escalar `deployment/chaski-h08-smoke` a dos réplicas con el kubeconfig administrativo. El reconciliador restaura una réplica desde el commit. `chaski/runtime/gitops/observed.jsonl` registra el commit observado, si se aplicaron cambios, el SHA, el digest y el resultado de readiness. La prueba usa el workload fijo de dev. El bare es una fuente confiable local, con escritura reservada al proceso de publicación y a quienes administran ese directorio.

## Despliegue tras merge

Iniciar el runner habitual en una terminal. En otra, con H08.1 preparado, ejecutar el trabajador del host. Backstage debe incluir la migración `20261212000000_dev_deployment.js`.

```powershell
& ./chaski/scripts/kind-reconciler-credential.ps1
node chaski/scripts/dev-deployment.mjs --watch
```

El trabajador usa OIDC de operador para reclamar el despliegue. El backend verifica que `main` de la demo pública `mscgh-poc/chaski-demo-items-v2` apunta al SHA resultante de un PR realmente fusionado a `main`. Exige un job exitoso `pipeline.merge` para ese SHA y un ZIP `REAL_LOCAL` con decisión `PASS`. El runner normal construye y analiza esa imagen desde el SHA de merge. El trabajador protege el ZIP, publica el estado deseado en Git y comprueba readiness de Kubernetes e integridad del digest.

El panel de eventos muestra `REQUESTED`, `RECONCILING`, `VERIFYING` y `HEALTHY` para despliegues visibles por ownership. El enlace de salud usa el port-forward local documentado arriba. Con una ejecución sin `--watch` se comprueba una vez y se obtiene `NO_RELEASE` si no hay un merge elegible. Renovar la credencial temporal de kind cada hora según la sección anterior.

Cada ejecución tiene un límite de cinco minutos. Ante fallo o interrupción, si Git sigue apuntando al commit de ese intento y existe una observación saludable anterior, publica un commit con los recursos previos. Cuando falta un anterior o el estado deseado avanzó, conserva los recursos y el historial para diagnóstico. El flujo respeta la revisión humana de la demo. La prueba con un merge real sigue pendiente de aprobar y fusionar un PR de esa demo.

## Monitor de salud de dev

```powershell
& ./chaski/scripts/kind-reconciler-credential.ps1
& ./chaski/scripts/kind-monitor-dev.ps1 -Watch
```

Por defecto la sonda consulta `/health/ready` por el proxy del API server de kind cada 10 segundos. Considera tres fallos consecutivos tras un warmup de 30 segundos y usa 60 segundos de cooldown después de un incidente. Las opciones correspondientes son `-IntervalSeconds`, `-FailureThreshold`, `-WarmupSeconds` y `-CooldownSeconds`. Sin `-Watch` realiza una lectura y conserva el estado de conteo.

El monitor observa un release que el reconciliador ya registró como saludable. Ante el umbral de fallos, busca una versión observada como saludable con otro digest. Registra un único intento por commit. La restauración usa la credencial temporal del reconciliador y publica un commit nuevo si el estado deseado sigue apuntando al despliegue fallido. Registra `ESCALATED` si falta una versión anterior, la recuperación no se confirma o el intento se interrumpe. El diario `chaski/runtime/gitops/dev-health.json` conserva el incidente y los tiempos de detección, reconciliación y recuperación.

La prueba S030 redujo a cero las réplicas de la demo en kind. Tras tres fallos espaciados diez segundos, se recuperó HTTP con SHA `243b732` en 14,5 segundos desde la detección. La prueba controla una interrupción del servicio local. Desde S034, el panel Eventos y trabajos muestra los incidentes de dev, con estado, SHA, commit GitOps y tiempo de recuperación cuando consta en el diario. El backend lee el diario y el historial de observaciones del host montados en runtime. Solo muestra incidentes cuyo SHA y digest coinciden con evidencia real aprobada de un repositorio visible para la identidad.

## Revisión HTTP pasiva de dev

```powershell
& ./chaski/scripts/kind-http-baseline.ps1
& ./chaski/scripts/kind-http-policy.test.ps1
```

El script toma el release observado en Git y confirma el digest del pod listo. Abre un puerto efímero en loopback hacia ese pod y consulta por GET `/health/live`, `/health/ready` y `/items`. Comprueba estado HTTP, tipo de contenido, `X-Content-Type-Options` y el JSON de salud. Mantiene las redirecciones desactivadas y cierra el port-forward al terminar. El reporte local bajo `chaski/evidence/dev-sessions/H09-http/` identifica SHA, digest, commit de GitOps y evidencia del gate. Guarda hallazgos y códigos HTTP. La salida incluye el SHA-256 del reporte.

El alcance es `READ_ONLY_HTTP_BASELINE` y conserva `promotionEligible: false`. S031 encontró que la imagen aprobada existente responde HTTP 200 en las tres rutas y carece de `nosniff`. La plantilla incorpora el encabezado en las respuestas nuevas. S032 verificó la corrección en una imagen nueva aprobada. El SHA `d17381fedac99c2dee5025dcd6dce59aa73ff15d` corresponde al digest `sha256:edb5fbf4f1066c9dcc8d567a7ff810f10b08a67c5212e296feb9acc32845a639`. El commit GitOps `9ce20cb` quedó HEALTHY y las tres rutas respondieron 200 con nosniff. El reporte marcó `CHECKS_CLEAR`.

## Verificar requisitos de promoción a QA

La consulta autenticada `GET /api/chaski/deployments/qa/:id/preflight` acepta el ID de un job visible para la identidad. Devuelve el SHA, el digest, el destino QA y los requisitos pendientes. Contrasta el evento de merge, el release saludable registrado en dev y la evidencia sellada del gate para el mismo SHA y digest.

`MERGE_REQUIRED` indica que el job carece de un evento real de merge. `DEV_RELEASE_NOT_HEALTHY` indica que falta un despliegue saludable registrado para ese job y digest. `VERIFIED_GATE_REQUIRED` indica que falta el gate aprobado y verificable. `PROMOTION_RUNTIME_EVIDENCE_REQUIRED` permanece mientras el perfil carezca de evidencia de ejecución apta para promoción.

S033 consultó con OIDC el job `b0c185ac-fb08-4ca4-bb1a-1ace6ba91d9f` de la sonda. El gate verificó su digest y la respuesta devolvió los tres requisitos restantes. Una identidad sin acceso recibió HTTP 404. La consulta es de solo lectura y el perfil actual devuelve `eligible: false`.

### PR de la demo para verificar H08.3

El [PR #2 de la demo v2](https://github.com/mscgh-poc/chaski-demo-items-v2/pull/2) contiene el encabezado, sus pruebas y los parches del runtime. Su rama es `fix/nosniff-demo`. El SHA `a3d4a40` pasó el gate real, el ZIP se verificó y GitHub indica que el PR está listo y requiere revisión. La rama principal de la demo mantiene el gate obligatorio y la revisión independiente.

Con el runner y el trabajador de dev en marcha según esta guía, un revisor independiente puede aprobar y fusionar el PR cuando GitHub confirme todos los requisitos. Después, comprobar en Eventos y trabajos un `pipeline.merge` sobre el SHA resultante de `main`. Para cerrar la prueba, ese mismo SHA debe aparecer en el despliegue HEALTHY y coincidir con el GitOps observado y el digest del pod. El PASS del SHA del PR sirve para revisarlo. El SHA resultante se evalúa por separado.

## DAST real (OWASP ZAP) y promoción a `qa` / `prod-local` (S039)

Con PowerShell 7.3+ (`pwsh`) y el clúster `kind-chaski-lab` activos:

```powershell
# 1. Ejecutar OWASP ZAP 2.16.1 (Baseline + API Scan) en red Docker interna aislada
pwsh -NoProfile -File chaski/scripts/zap-dast.ps1 -Image chaski-local/chaski-demo-items-v2:<sha12> -ExpectedDigest <sha256:...>

# 2. Comprobar detección negativa controlada (-NegativeFixture devuelve FAIL)
pwsh -NoProfile -File chaski/scripts/zap-dast.ps1 -Image chaski-local/chaski-demo-items-v2:<sha12> -NegativeFixture

# 3. Ejecutar el flujo completo OIDC + PostgreSQL + kind (DAST -> qa -> aprobación approver -> prod-local -> métricas H13)
node chaski/scripts/h09-promote-e2e.mjs --job <jobId> --sha <sha40> --digest <sha256:...> --policy-digest <policyHex64> --image chaski-local/chaski-demo-items-v2:<sha12> --dast-report <dast-summary.json> --dast-sha256 <reportSha256>
```

En S039 se verificó en vivo el merge del PR #2 (`cf68a2e0`), el job `pipeline.merge` `753ea22c` (`PASS`, digest `sha256:94ee5c45…`), `chaski-dev` `HEALTHY` (`67a9c652`), OWASP ZAP Baseline+API `PASS` (`94b42b5a…`) y negativo `FAIL` (`85697efb…`), `chaski-qa` `HEALTHY` (`446de220`) y `chaski-prod-local` `HEALTHY` (`82db71c7`) tras aprobación de identidad distinta `approver`.
