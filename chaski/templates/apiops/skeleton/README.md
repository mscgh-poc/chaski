# Base APIOps local · H12.2 PARCIAL

Contrato OpenAPI 3.0.3 y API Node sin dependencias, Spectral 6.15.0 y oasdiff
1.41.0 fijados por digest. Es una base ejecutable, todavía no un Template registrado
en Scaffolder. No genera repos ni registra entidades automáticamente.

Desde la raíz de Chaski, en Windows PowerShell con Docker Desktop Linux:

```powershell
& ./chaski/templates/apiops/skeleton/Test-Contract.ps1
docker compose -f chaski/templates/apiops/skeleton/compose.yaml run --rm node
```

La primera descarga de imágenes necesita Internet; los controles corren con red
deshabilitada, checkout de solo lectura y sin credenciales. No crea servicios,
volúmenes ni puertos persistentes; no modifica el Compose principal.

`baseline/openapi.json` es la base versionada revisable. `openapi.json` es la revisión.
Spectral valida ambos y sus ejemplos; oasdiff bloquea incompatibilidades incluso si
solo se aumenta `info.version`. Cualquier error de herramienta bloquea el control.
No actualizar la base para ocultar incompatibilidades: debe corresponder al contrato
publicado y revisarse junto con el cambio. Aún no se obtiene desde Git remoto.

Un major nuevo requiere `-NewMajor` y rutas `/vN/`; devuelve
`NEW_MAJOR_REQUIRES_REVIEW`, nunca aprobado automáticamente. Su publicación paralela
y la conservación de la versión anterior requieren el gateway pendiente de H12.3.

Pruebas de fixtures reales (no scans de producto):

```powershell
& ./chaski/scripts/apiops-smoke.ps1
```

Se comprueba contrato compatible, borrado de operación incompatible, ejemplo inválido,
política de nueva versión y respuesta HTTP real contra el ejemplo. El test HTTP está
limitado a esta API de referencia, no es un validador genérico de implementaciones.
No hay quality-gate GitHub, SAST/SCA/DAST ni despliegue derivados de estas pruebas.

Pendiente: Template, owner/catálogo/API Docs, publicación y pipeline por arquetipo;
Functions/Azurite H12.1 y Nginx validado/rollback H12.3. No se requiere Azure de pago.

Referencias: [Spectral](https://github.com/stoplightio/spectral),
[oasdiff CLI](https://www.oasdiff.com/docs/getting-started).
