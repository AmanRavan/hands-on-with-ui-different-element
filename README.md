# hands-on-with-ui-different-element

Interactive date-ask UI — runaway **No** button (NoDodger-style), Dec 6–11 date picker, Home/Out place choice, theme palettes, response logging + admin.

## Live

[https://hands-on-with-ui-different-element.aman-officialwork.workers.dev/](https://hands-on-with-ui-different-element.aman-officialwork.workers.dev/)

## Admin

[https://hands-on-with-ui-different-element.aman-officialwork.workers.dev/admin](https://hands-on-with-ui-different-element.aman-officialwork.workers.dev/admin)

Sign in with the Worker secret `ADMIN_PIN` (set via `npx wrangler secret put ADMIN_PIN`).

Logged fields: date picked, place (Home/Out), how many times No escaped, timestamp, country, user agent.

## Repo

[AmanRavan/hands-on-with-ui-different-element](https://github.com/AmanRavan/hands-on-with-ui-different-element)

## Auto-deploy

Every push to `main` deploys via GitHub Actions → Cloudflare Workers (needs `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID` secrets).

See [SETUP.md](./SETUP.md).
