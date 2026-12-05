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

El API server escucha en loopback. El kubeconfig contiene credenciales administrativas y queda bajo `chaski/runtime/`, ignorado por Git. El script además comprueba que el puerto en ese kubeconfig corresponde al nodo Docker etiquetado `chaski-lab`. El perfil crea los tres namespaces y limita la identidad del reconciliador a recursos de despliegue de dev. El smoke verifica el rol mediante impersonación administrativa. H08.2 debe usar una credencial de esa cuenta para el reconciliador.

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

El smoke despliega solo en dev. El repositorio de estado deseado, el reconciliador de Git y la prueba de drift corresponden a H08.2.
