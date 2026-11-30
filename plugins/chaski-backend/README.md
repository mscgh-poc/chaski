# Chaski backend plugin

Provides unauthenticated read-only `GET /health` and `GET /capabilities`
endpoints under `/api/chaski`. Both check the plugin database connection and
return only non-sensitive status. Startup applies the versioned migrations and
inserts the non-sensitive `profile` metadata row idempotently.

Configuration is validated with `config.schema.json`; its visibility is
backend-only and secret fields have no defaults.
