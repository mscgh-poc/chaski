# Protección de ramas con GitHub Free

## Decisión vigente

El usuario autorizó demos `chaski-demo-*` públicas por defecto y priorizó Free Tier
para todo Chaski. Se usa `mscgh-poc/chaski-demo-items-free`, con publicación y
protección reales: **VERIFIED**, GET HTTP 200, 2026-11-30. B005 queda resuelto con
esta alternativa gratuita. El repositorio principal conserva su
visibilidad. La demo privada anterior se conserva como evidencia histórica.

## Qué se implementa

`chaski:github:protect-demo` verifica el repo/operación públicos, crea una regla
solo si no existe, exige revisión humana y comprueba la configuración por GET.
No sobrescribe reglas existentes. La evidencia local registra VERIFIED,
UNAVAILABLE o PENDING; no infiere enforcement de un PUT exitoso.
En la demo pública `chaski-demo-items-v2`, GitHub exige `chaski/quality-gate` y una aprobación humana. El script `github-protect-demo.mjs --require-quality-gate` configura estos requisitos al crear una regla en una demo autorizada. Una regla existente se consulta sin reescribirla.

Comprobado: una aprobación obligatoria, descarte de aprobaciones obsoletas,
administradores sujetos a la regla, force-push y borrado bloqueados. Evidencia:
`chaski/evidence/dev-sessions/H04-free/protection.json`. La CLI funciona; su
consulta por operación en el portal verifica la regla existente. No necesitas aportar
otro token ni contratar nada para este resultado.

## Si aparece un bloqueo de permisos

Si la API devuelve 403 en la demo pública, revisar Administration write del token
y restricciones de la organización. La solución es ajustar permisos para esa demo
o configurar gratuitamente la regla en Settings → Branches y repetir la lectura.
No enviar tokens por chat ni contratar planes. Si una regla existente no cumple,
revisar su configuración sin debilitar controles para lograr un resultado verde.

## Registro histórico

La demo privada `chaski-demo-items-h04` devolvió HTTP 403 por disponibilidad del
plan. Esa limitación no justifica proponer pago: ahora existe autorización para
usar una nueva demo pública. Las instrucciones anteriores sobre contratar un plan
quedan sustituidas por D016.

[Disponibilidad oficial en repos públicos Free](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches).
