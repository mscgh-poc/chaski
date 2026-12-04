package main

import rego.v1

# H11.3: Políticas IaC locales con Conftest/OPA (validación estática, no admission controller).

allowed_namespaces := {"chaski-dev", "chaski-qa", "chaski-prod-local"}

is_workload if {
  input.kind == "Deployment"
}

is_workload if {
  input.kind == "Pod"
}

pod_spec := input.spec if {
  input.kind == "Pod"
}

pod_spec := input.spec.template.spec if {
  input.kind == "Deployment"
}

all_containers contains c if {
  some c in pod_spec.containers
}

all_containers contains c if {
  some c in object.get(pod_spec, "initContainers", [])
}

all_containers contains c if {
  some c in object.get(pod_spec, "ephemeralContainers", [])
}

deny contains msg if {
  is_workload
  not input.metadata.labels["app.kubernetes.io/name"]
  msg := sprintf("%s/%s debe definir label app.kubernetes.io/name", [input.kind, object.get(input.metadata, "name", "unnamed")])
}

deny contains msg if {
  is_workload
  ns := object.get(input.metadata, "namespace", "")
  ns != ""
  not allowed_namespaces[ns]
  msg := sprintf("%s usa namespace no permitido: %s", [input.kind, ns])
}

deny contains msg if {
  is_workload
  pod_spec.hostNetwork == true
  msg := sprintf("%s no puede usar hostNetwork", [input.kind])
}

deny contains msg if {
  is_workload
  pod_spec.hostPID == true
  msg := sprintf("%s no puede usar hostPID", [input.kind])
}

deny contains msg if {
  is_workload
  some vol in object.get(pod_spec, "volumes", [])
  vol.hostPath
  msg := sprintf("%s prohíbe volumen hostPath (%s)", [input.kind, vol.name])
}

deny contains msg if {
  is_workload
  some c in all_containers
  sec := object.get(c, "securityContext", {})
  sec.privileged == true
  msg := sprintf("Contenedor %s no puede ejecutarse como privileged", [c.name])
}

deny contains msg if {
  is_workload
  some c in all_containers
  pod_sec := object.get(pod_spec, "securityContext", {})
  sec := object.get(c, "securityContext", {})
  not sec.runAsNonRoot == true
  not pod_sec.runAsNonRoot == true
  msg := sprintf("Contenedor %s requiere runAsNonRoot: true", [c.name])
}

deny contains msg if {
  is_workload
  some c in all_containers
  sec := object.get(c, "securityContext", {})
  not sec.readOnlyRootFilesystem == true
  msg := sprintf("Contenedor %s requiere readOnlyRootFilesystem: true", [c.name])
}

deny contains msg if {
  is_workload
  some c in all_containers
  sec := object.get(c, "securityContext", {})
  not sec.allowPrivilegeEscalation == false
  msg := sprintf("Contenedor %s requiere allowPrivilegeEscalation: false", [c.name])
}

deny contains msg if {
  is_workload
  some c in all_containers
  res := object.get(c, "resources", {})
  not res.limits.cpu
  msg := sprintf("Contenedor %s requiere resources.limits.cpu", [c.name])
}

deny contains msg if {
  is_workload
  some c in all_containers
  res := object.get(c, "resources", {})
  not res.limits.memory
  msg := sprintf("Contenedor %s requiere resources.limits.memory", [c.name])
}

deny contains msg if {
  is_workload
  some c in all_containers
  res := object.get(c, "resources", {})
  not res.requests.cpu
  msg := sprintf("Contenedor %s requiere resources.requests.cpu", [c.name])
}

deny contains msg if {
  is_workload
  some c in all_containers
  res := object.get(c, "resources", {})
  not res.requests.memory
  msg := sprintf("Contenedor %s requiere resources.requests.memory", [c.name])
}
