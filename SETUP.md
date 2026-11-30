# Setup — Cloudflare auto-deploy

Live: [https://hands-on-with-ui-different-element.aman-officialwork.workers.dev/](https://hands-on-with-ui-different-element.aman-officialwork.workers.dev/)

Admin: [https://hands-on-with-ui-different-element.aman-officialwork.workers.dev/admin](https://hands-on-with-ui-different-element.aman-officialwork.workers.dev/admin)

## Response logging

When someone finishes (Yes → date → place → confirm), the site POSTs to `/api/response`.

Stored in Cloudflare KV (`RESPONSES`): date, place, No escape count, time, country, user agent.

### Admin PIN

```bash
npx wrangler secret put ADMIN_PIN
```

Then open `/admin` and sign in with that PIN.

## Fix auto-deploy (GitHub Actions → Worker)

Cloudflare does **not** see git pushes until these GitHub secrets exist.

### 1. Create Cloudflare API token

1. Open https://dash.cloudflare.com/profile/api-tokens  
2. **Create Token** → template **Edit Cloudflare Workers**  
3. Continue → Create → **copy the token** (shown once)

### 2. Copy Account ID

Cloudflare dashboard → **Workers & Pages** → Account ID in the right sidebar  
(32-char hex string)

### 3. Add GitHub secrets

Repo → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**

| Name | Value |
|---|---|
| `CLOUDFLARE_API_TOKEN` | token from step 1 |
| `CLOUDFLARE_ACCOUNT_ID` | account id from step 2 |

Or from a terminal (after `gh auth login`):

```bash
gh secret set CLOUDFLARE_API_TOKEN -R AmanRavan/hands-on-with-ui-different-element
gh secret set CLOUDFLARE_ACCOUNT_ID -R AmanRavan/hands-on-with-ui-different-element
```

### 4. Re-run deploy

Repo → **Actions** → **Deploy to Cloudflare Workers** → **Re-run**,  
or push any commit to `main`.

After that, every `git push origin main` updates:

`https://hands-on-with-ui-different-element.aman-officialwork.workers.dev/`

## Optional — Cloudflare dashboard Git (Workers Builds)

Workers & Pages → `hands-on-with-ui-different-element` → **Settings** → **Build** → **Connect** this GitHub repo.  
That creates pipelines inside Cloudflare itself (separate from GitHub Actions).
