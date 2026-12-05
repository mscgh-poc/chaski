function Get-ChaskiKindArguments {
  param(
    [ValidateSet('admin.yaml', 'reconciler.json')][string]$Config,
    [ValidateSet('kind-chaski-lab')][string]$Context = 'kind-chaski-lab'
  )
  $kubeconfig = (Resolve-Path "chaski/runtime/kind/$Config").Path
  $arguments = @('--kubeconfig', $kubeconfig, '--context', $Context)
  $server = kubectl @arguments config view --minify -o 'jsonpath={.clusters[0].cluster.server}'
  $node = 'chaski-lab-control-plane'
  $label = docker inspect $node --format '{{index .Config.Labels "io.x-k8s.kind.cluster"}}'
  $port = (docker port $node 6443/tcp).Trim()
  if ($label -cne 'chaski-lab' -or $server -notmatch '^https://127\.0\.0\.1:\d+$' -or $server -cne "https://$port") {
    throw 'El kubeconfig no apunta al nodo local de Chaski.'
  }
  return $arguments
}
