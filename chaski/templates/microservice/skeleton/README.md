# Servicio local Chaski

Generado con Chaski. Node 24 y Yarn 4.13.0. La publicación opcional crea un
repositorio público `chaski-demo-*` y lo registra en el catálogo. Usa solo datos
de demostración sin secretos. Generación/publicación no equivalen a despliegue
ni a aprobación de calidad. Las herramientas de este servicio se ejecutan localmente.

Desde este directorio, en PowerShell o Bash: `corepack yarn install --immutable`,
`corepack yarn lint`, `corepack yarn test`, `corepack yarn build`, `corepack yarn start`.
HTTP: puerto 8080; GET `/health/live`, `/health/ready`, `/items` y POST `/items`
con JSON `{ "id": "demo", "name": "Demo" }`. Un ID duplicado devuelve 409;
datos inválidos devuelven 400. Los items son de demostración en memoria y se
pierden al reiniciar; no representan almacenamiento persistente.

`docker build -t chaski-service:local .` construye la imagen con usuario no root.
La etapa final aplica parches de `musl`/`zlib` y no incluye npm, corepack ni yarn
(plantilla `microservice-v2`).
`docker run --rm -p 127.0.0.1:8081:8080 chaski-service:local` permite probarla.
`helm lint helm` y `helm template demo helm` validan los manifiestos sin desplegar.
El chart referencia `chaski-demo-credentials`, que debe crear el operador local;
no contiene credenciales. HPA e Ingress están desactivados por defecto.

La cobertura mide la lógica HTTP (`src/app.ts`); el launcher de proceso se
comprueba al arrancar la imagen. Pipeline local en `chaski-pipeline.yaml`;
no hay workflows hospedados activados ni gate aprobado por generar archivos.

Las respuestas incluyen `X-Content-Type-Options: nosniff`. Las pruebas HTTP cubren el encabezado tanto en salud como en una respuesta 404.
