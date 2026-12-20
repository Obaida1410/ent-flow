# Deploying ENT Flow v2.6

The whole system runs as **one server**: the backend serves the API and the
built website on the same address. The `Dockerfile` in this folder builds it.

## Same usernames and passwords every time

Logins never change on their own any more:

* `npm run seed` reuses the passwords already in `backend/data/demo-credentials.txt`.
* On the hosting server, the passwords come from the `DEMO_ACCOUNTS` setting.
  When the server starts with an empty database (first deploy, or a host
  without a disk) it creates the clinic with exactly those logins.

Get your line (on your computer, in the `backend` folder):

```
npm run accounts
```

It prints one line like `DEMO_ACCOUNTS=admin:Ent-...,dr.mohammed:Ent-...`.
Paste the value into the host's environment settings. Keep it private:
anyone with it can sign in.

## Settings on the host

| Setting | Value |
|---|---|
| `JWT_SECRET` | a long random string (required). Make one: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `DEMO_ACCOUNTS` | the line from `npm run accounts` |
| `GEMINI_API_KEY` | your AI key (optional; without it the AI parts use templates) |
| `CLINIC_NAME` | your clinic name |

Already set by the Dockerfile: `NODE_ENV=production`, `PORT=4000`,
`DATA_DIR=/data`, `TRUST_PROXY=1`, `SEED_DEMO_ON_EMPTY=true`.

## Keep the data: add a disk

Everything (database, uploads, OCR files) is stored in `/data`. Attach a
persistent disk / volume mounted at **`/data`**. Without one the data is
wiped on every restart (the logins still come back the same, but patients
and visits added on the server are lost).

## Railway (simple, has volumes)

1. Put this folder on GitHub (the `.gitignore` already leaves out `.env` and `data`).
2. railway.app → New project → Deploy from GitHub repo → pick it. It finds the `Dockerfile`.
3. Variables: add the settings above.
4. Settings → Volumes → add a volume mounted at `/data`.
5. Settings → Networking → Generate domain. Open it and sign in.

## Website on Vercel / v0 (live setup)

The live clinic uses Railway for the backend and Vercel for the website:

* Website: https://ent-flow-clinic.vercel.app (Vercel project `ent-flow-clinic`)
* Backend: https://backend-production-19ac3533.up.railway.app (Railway project `ent-flow-clinic`, service `backend`, volume at `/data`)

`frontend/vercel.json` forwards every `/api/...` request to the Railway
address, so the browser only talks to the Vercel address and sign-in cookies
keep working. If the Railway address changes, edit it there and redeploy:
`npx vercel deploy --prod` in the `frontend` folder. Backend updates:
`npx @railway/cli up` in this folder (`.railwayignore` keeps the upload small).

## Render

1. New → Web Service → your GitHub repo → Runtime: Docker.
2. Environment: add the settings above.
3. Disks → add a disk, mount path `/data` (needs a paid instance; the free one has no disk).

## Your own server / VPS

```
docker build -t ent-flow .
docker run -d --name ent-flow -p 80:4000 -v ent-flow-data:/data --env-file backend/.env --restart unless-stopped ent-flow
```

Put it behind HTTPS (for example Caddy or Nginx with Let's Encrypt): sign-in
cookies are marked secure in production and need HTTPS.

## Moving your current data to the server

To start the server with the patients you already have, copy
`backend/data/ent-flow.db` and `backend/data/demo-credentials.txt` into the
server's `/data` disk before the first start (or while it is stopped).
