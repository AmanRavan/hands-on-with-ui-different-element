# Setup — Cloudflare (same idea as Doorlytics)

Repo: [AmanRavan/hands-on-with-ui-different-element](https://github.com/AmanRavan/hands-on-with-ui-different-element)

This is a **single-file static site** (`index.html`). No `npm run build`.

## Option A — Cloudflare Pages (Connect Git) — recommended

Matches how [ishu-website-real-estate](https://github.com/AmanRavan/ishu-website-real-estate) is meant to ship on `*.pages.dev`.

1. Open [Cloudflare Dashboard → Workers & Pages](https://dash.cloudflare.com/)
2. **Create** → **Pages** → **Connect to Git**
3. Pick GitHub account **AmanRavan**
4. Select repo **`hands-on-with-ui-different-element`**
5. Build settings:

   | Field | Value |
   |---|---|
   | Framework preset | **None** |
   | Build command | *(leave empty)* |
   | Build output directory | `/` |

6. **Save and Deploy**

Live URL will look like:

`https://hands-on-with-ui-different-element.pages.dev`

Every push to `main` rebuilds automatically (same as Doorlytics).

If the repo does not appear: Cloudflare GitHub app cannot see it — grant access for this repo, then Retry.

## Option B — Wrangler Worker (assets) — like `doorlytics-by-apurva.workers.dev`

Local / CI deploy using `wrangler.toml` already in this repo:

```bash
npx wrangler login
npx wrangler deploy
```

Or with an API token (no browser):

```bash
export CLOUDFLARE_API_TOKEN=your_token_here
npx wrangler deploy
```

Create the token at: Cloudflare → **My Profile** → **API Tokens** → template **Edit Cloudflare Workers**.

URL shape:

`https://hands-on-with-ui-different-element.<your-subdomain>.workers.dev`

## After you change the site

```bash
git add -A
git commit -m "Describe the change"
git push origin main
```

Pages (Option A) redeploys from `main` by itself.
