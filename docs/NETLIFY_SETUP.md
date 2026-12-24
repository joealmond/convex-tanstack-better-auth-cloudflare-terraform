# Deploy to Netlify

Generate Netlify output directly:

```bash
npm create convexkit@latest my-app -- --deploy netlify
```

The generator uses the pinned Nitro adapter with an explicit `netlify` preset and writes
`netlify.toml`. The Netlify development plugin was removed because its transitive image and TOML
dependencies did not pass the dependency audit. No dependency overrides are needed for Nitro.

## Deploy

1. Import the generated repository in Netlify.
2. Netlify reads `npm run build` and `dist` from `netlify.toml`.
3. In Netlify, add the browser/build values, such as `VITE_CONVEX_URL`, `VITE_CONVEX_SITE_URL`, and enabled `VITE_*` feature flags. Set preview and production values in their matching Netlify contexts.
4. Deploy from Git, or run:

```bash
npm run deploy
```

Nitro emits Netlify deployment configuration and server functions under `.netlify/`; the build checks both
that directory and `dist` for copied secrets. `SITE_URL` and the API keys of the examples belong to the
selected Convex deployment, never the Netlify build environment.

<!-- <convexkit:clerk> -->

With Clerk, also add `CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` to the matching Netlify context. `CLERK_JWT_ISSUER_DOMAIN` and `CLERK_WEBHOOK_SECRET` are Convex backend values; see [Clerk setup](CLERK_SETUP.md).

<!-- </convexkit:clerk> -->

<!-- <convexkit:better-auth> -->

`BETTER_AUTH_SECRET`, Google and Apple sign-in keys and the account-email settings are Convex backend values, not Netlify ones. On a preview without a stable domain, keep account email disabled.

<!-- </convexkit:better-auth> -->

For a stable preview domain, target its Convex development deployment explicitly:

```bash
CONVEX_DEPLOYMENT=dev:your-preview npx convex env set SITE_URL https://preview.example.com
```

For production, target the production Convex deployment explicitly:

```bash
npx convex env set --prod SITE_URL https://app.example.com
```

Set the same exact public URL in the matching provider callback settings. A dynamic deploy-preview URL cannot
be the long-lived backend `SITE_URL`; use a stable preview domain.

<!-- <convexkit:signed-in-smoke> -->

With a disposable preview project deployed, run
`E2E_RUN_AUTH=true E2E_BASE_URL=https://your-preview-host npm run test:e2e:auth`.
It signs up a test account, sends a message, and uploads a file.

<!-- </convexkit:signed-in-smoke> -->

See Netlify's current [TanStack Start guide](https://docs.netlify.com/build/frameworks/framework-setup-guides/tanstack-start/).

See the [Nitro Netlify preset](https://nitro.build/deploy/providers/netlify).
