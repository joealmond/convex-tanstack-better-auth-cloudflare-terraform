# Deploy to Vercel

Generate Vercel output directly:

```bash
npm create convexkit@latest my-app -- --deploy vercel
```

The generator removes Cloudflare-only files, installs Nitro, adds `nitro()` to Vite, writes
`vercel.json`, and provides `npm run deploy`.

## Deploy

1. Push the generated project to GitHub, GitLab, or Bitbucket.
2. Import it in Vercel and confirm the framework preset is **TanStack Start**.
3. Add `VITE_CONVEX_URL`, `VITE_CONVEX_SITE_URL`, and enabled `VITE_*` feature flags to the matching Vercel Preview or Production environment. These are browser/build values; never expose a secret with a `VITE_` prefix.
4. Deploy from Git, or run:

```bash
npx vercel
npx vercel --prod
```

<!-- <convexkit:clerk> -->

With Clerk, also add `CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` to the matching Vercel environment. `CLERK_JWT_ISSUER_DOMAIN` and `CLERK_WEBHOOK_SECRET` are Convex backend values; see [Clerk setup](CLERK_SETUP.md).

<!-- </convexkit:clerk> -->

<!-- <convexkit:better-auth> -->

`BETTER_AUTH_SECRET`, Google and Apple sign-in keys and the account-email settings are Convex backend values, not Vercel environment variables. On a preview without a stable domain, keep account email disabled.

<!-- </convexkit:better-auth> -->

Vercel detects Nitro and emits server functions. `SITE_URL` and the API keys of the examples are Convex
backend values, not Vercel environment variables. Set them on the matching Convex deployment:

```bash
# Stable preview origin, using the selected development Convex deployment
CONVEX_DEPLOYMENT=dev:your-preview npx convex env set SITE_URL https://preview.example.com

# Production Convex deployment
npx convex env set --prod SITE_URL https://app.example.com
```

Use the same exact public URL in auth redirect and trusted-origin settings. Vercel's changing deploy-preview
URLs need a stable preview domain for redirect-based auth.

<!-- <convexkit:signed-in-smoke> -->

With a disposable preview project deployed, run
`E2E_RUN_AUTH=true E2E_BASE_URL=https://your-preview-host npm run test:e2e:auth`.
It signs up a test account, sends a message, and uploads a file.

<!-- </convexkit:signed-in-smoke> -->

See Vercel's current [TanStack Start deployment guide](https://vercel.com/kb/guide/deploy-a-tanstack-start-app-to-vercel).
