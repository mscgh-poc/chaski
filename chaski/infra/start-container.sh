#!/bin/sh
set -eu
# Preserve the existing public OIDC issuer localhost:8080 inside this namespace.
socat TCP-LISTEN:${KEYCLOAK_PORT:-8080},bind=127.0.0.1,reuseaddr,fork TCP:keycloak:8080 &
exec node chaski/scripts/dev.mjs
