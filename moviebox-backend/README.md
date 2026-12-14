# NoirX MovieBox Backend Service

Standalone FastAPI adapter for the `walterwhite-69/Moviebox-API` provider.

## Why Separate From Vercel

Vercel's Python serverless runtime is unsuitable for running MovieBox reliably:
- `curl_cffi` relies on native `libcurl-impersonate` / BoringSSL binaries that bloat serverless bundles and risk build/runtime failures.
- Vercel Hobby caps function execution at 10s (30s Pro), whereas cold starts + token bootstrap + search + stream lookup + probing exceed serverless budgets.
- `MovieBoxEngine` stores `device_id`, `bearer_token`, and session state in a process-level singleton, which resets across stateless serverless containers.

Deploy the React + Vite frontend to **Vercel**, and deploy this `moviebox-backend/` service to **Railway**, **Render**, **Fly.io**, or Docker.

## Environment Variables

Backend (`moviebox-backend`):
- `ALLOWED_ORIGINS`: Comma-separated allowed frontend origins (e.g. `https://your-app.vercel.app`)
- `MOVIEBOX_TIMEOUT_SEC`: Upstream timeout in seconds (default `10`)
- `MOVIEBOX_PROBE_TIMEOUT_SEC`: Direct MP4 reachability probe timeout (default `5`)
- `MOVIEBOX_CACHE_TTL_SEC`: Non-sensitive metadata cache TTL (default `600`)
- `MOVIEBOX_CIRCUIT_COOLDOWN_SEC`: Cooldown after upstream block/failure (default `60`)

Frontend (Vercel):
- `VITE_API_URL`: Public URL of this deployed backend (e.g. `https://your-moviebox-backend.up.railway.app`)
