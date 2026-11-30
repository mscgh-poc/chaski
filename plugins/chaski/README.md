# Chaski frontend plugin

The plugin owns the `/` landing page and reads `GET /api/chaski/capabilities`
through Backstage discovery. It displays live backend/database status and an
error when the API is unavailable; it never substitutes sample status data.

The catalog remains available at `/catalog`.
