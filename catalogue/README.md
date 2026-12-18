# The catalogue

Fourteen's own copy of [wger](https://github.com/wger-project/wger)'s catalogue: its exercises,
their pictures and videos, its muscles and kit, and its foods with their values per 100 g
([PRD-005](../docs/prd/PRD-005-THE-CATALOGUE.md)). It is filled from wger.de and kept in step with
wger's own commands, so the coaches and Fourteen's server can ask it as often as they need and
wger.de is asked once a week (exercises) and once a month (foods).

It runs wger's published image unchanged (AGPL-3.0; a change to wger's code would be published),
with [Caddy](https://caddyserver.com) in front to serve the pictures and videos. It holds nothing
about any person: no sign-up, no guests, no one signs in.

## Files

| File           | What it does                                                                                           |
| -------------- | ------------------------------------------------------------------------------------------------------ |
| `Dockerfile`   | wger's image and Caddy's, both pinned by digest                                                        |
| `start.sh`     | wger's start-up steps, the accounts made safe, then wger, Caddy and the keeper                         |
| `accounts.py`  | every admin account's password made unusable; the coaches' tool account and its token                  |
| `keeper.sh`    | fills the copy and keeps it in step: exercises weekly, foods monthly; when each was last done is kept  |
| `Caddyfile`    | `/media/` and `/static/` from disk, the rest to wger; the public port refuses a token, 8081 is private |
| `railway.json` | Railway's build and health check (`/api/v2/version/`)                                                  |

## On Railway

Service **catalogue**, root directory `catalogue/`, config file `catalogue/railway.json`, with its
own Postgres (**Postgres-catalogue**) and a volume mounted at `/home/wger/media` (the pictures,
the videos and the keeper's record). A public `https` domain. Its settings, by name:

| Setting                                                                                          | Value                                                                              |
| ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| `DJANGO_DB_ENGINE`                                                                               | `django.db.backends.postgresql`                                                    |
| `DJANGO_DB_DATABASE`, `DJANGO_DB_USER`, `DJANGO_DB_PASSWORD`, `DJANGO_DB_HOST`, `DJANGO_DB_PORT` | references to Postgres-catalogue's own                                             |
| `SECRET_KEY`                                                                                     | made by Railway (`secret(50)`)                                                     |
| `CATALOGUE_TOOL_TOKEN`                                                                           | made by Railway, 40 hex characters: the coaches' tool account's token              |
| `SITE_URL`, `CSRF_TRUSTED_ORIGINS`                                                               | the public `https` address                                                         |
| `MEDIA_URL`, `STATIC_URL`                                                                        | the public address plus `/media/` and `/static/`, so every link works from outside |
| `X_FORWARDED_PROTO_HEADER_SET`                                                                   | `True`                                                                             |
| `DJANGO_DEBUG`                                                                                   | `False`                                                                            |
| `ALLOW_REGISTRATION`, `ALLOW_GUEST_USERS`, `ALLOW_UPLOAD_VIDEOS`                                 | `False`                                                                            |
| `USE_CELERY`                                                                                     | `False` (the keeper does the syncs)                                                |
| `DOWNLOAD_INGREDIENTS_FROM`                                                                      | `None`                                                                             |
| `WGER_INSTANCE`                                                                                  | `https://wger.de`                                                                  |
| `GUNICORN_CMD_ARGS`                                                                              | `--workers 2 --threads 2 --worker-class gthread --timeout 240`                     |

Service **catalogue-mcp** runs wger's MCP server (`ghcr.io/wger-project/mcp-server:2.7.1@sha256:bc8622e3f7a07fe4ba27236d3e2d843f231083be673b41a562b229fdca211a63`) with
`MCP_TRANSPORT=http`, `MCP_AUTH=static_token`, `MCP_STATIC_TOKEN` made by Railway,
`WGER_BASE_URL` the catalogue's private address on its private port (`http://catalogue.railway.internal:8081`; the public port refuses any token), `WGER_API_KEY` a reference to the catalogue's
`CATALOGUE_TOOL_TOKEN`, `MCP_TOOLS=exercises,equipment,nutrition` and `MCP_PUBLIC_URL` its own
public `https` address. The coaches reach it at that address plus `/mcp` (PRD-005 section 7).

## Checking it

- In step: `GET /api/v2/exercise/?limit=1` gives the same `count` here and on wger.de.
- The keeper's lines in the service's logs: `catalogue: exercises done`, `catalogue: foods done`.
- A sync by hand, from the service's shell: `python3 manage.py sync-exercises`,
  `python3 manage.py download-exercise-images`, `python3 manage.py sync-ingredients-bulk --set-mode update`.

## Credits

The catalogue's entries keep their own licences and credits from wger (CC-BY-SA 3 and 4, CC-BY 4,
CC0); the food data is from wger and Open Food Facts, under the ODbL.
