# Setup — Cloudflare auto-deploy

Repo: [AmanRavan/hands-on-with-ui-different-element](https://github.com/AmanRavan/hands-on-with-ui-different-element)

Live: [https://hands-on-with-ui-different-element.aman-officialwork.workers.dev/](https://hands-on-with-ui-different-element.aman-officialwork.workers.dev/)

This is a **single-file static site** (`index.html`). No `npm run build`.

## Auto-deploy on every `git push` (GitHub Actions → Workers)

Workflow: [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml)

On every push to `main`, GitHub runs `wrangler deploy` to:

`https://hands-on-with-ui-different-element.aman-officialwork.workers.dev/`

### One-time secrets (required)

1. Cloudflare → **My Profile** → **API Tokens** → **Create Token**
2. Use template **Edit Cloudflare Workers** (Workers Scripts: Edit)
3. Copy the token
4. GitHub repo → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**

| Secret name | Value |
|---|---|
| `CLOUDFLARE_API_TOKEN` | the token from step 3 |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare dashboard → Workers → Account ID (right sidebar) |

After secrets are set, any push to `main` (or **Actions → Deploy to Cloudflare Workers → Run workflow**) updates the live Worker.

### After you change the site

```bash
git add -A
git commit -m "Describe the change"
git push origin main
```

Watch the run under the repo **Actions** tab.

## Optional — Cloudflare Pages (Connect Git)

If you also want a `*.pages.dev` URL:

1. [Workers & Pages](https://dash.cloudflare.com/) → **Create** → **Pages** → **Connect to Git**
2. Repo `hands-on-with-ui-different-element`
3. Framework **None**, build command empty, output `/`

## Local deploy

```bash
npx wrangler login
npx wrangler deploy
```
