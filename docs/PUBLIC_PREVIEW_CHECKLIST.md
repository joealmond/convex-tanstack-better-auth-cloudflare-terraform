# Public Preview Checklist

Use this for a limited public preview before the full production cutover.

Fast path after signing in to Convex and Cloudflare:

```bash
npm run infra:bootstrap -- --worker-name my-app-preview --app-url https://my-app-preview.example.workers.dev
npm run deploy:preview
```

Use the exact Workers URL for your account, or a Custom Domain already managed by Cloudflare. The commands set the backend origin and secret, deploy, run read-only health checks, and save the preview identity locally. The steps below are the manual reference for provider configuration and troubleshooting.

<!-- <convexkit:better-auth> -->

Account email can stay disabled for a limited preview. In that mode email/password accounts are unverified and password recovery is unavailable. Configure [account email](AUTH_EMAIL.md) before inviting real users.

<!-- </convexkit:better-auth> -->

Current repo behavior:

- After the one-time preview bootstrap is done, pushes to `main` run `CI` first.
- If `CI` succeeds, GitHub Actions then runs the `Deploy` workflow in preview mode.
- The deploy workflow rebuilds from the same commit; it does not reuse the CI build artifact.
- Production remains a separate later step.

## 1. Pick the preview URLs

- App URL: use the Cloudflare preview Worker domain, for example `https://<project>-preview.<your-workers-subdomain>.workers.dev`
- Convex realtime URL: `https://<preview-deployment>.convex.cloud`
- Convex HTTP/auth URL: `https://<preview-deployment>.convex.site`

Notes:

- Cloudflare gives the public app domain on `workers.dev`.
- The format is `https://<worker-name>.<workers-subdomain>.workers.dev`.
- `<workers-subdomain>` is your Cloudflare Workers subdomain, not your numeric account ID.
- Convex gives the backend domains on `convex.cloud` and `convex.site`.
- For auth, `SITE_URL` must match the public app URL that users open.

## 2. Fill `.env.local`

Set at least these values:

```bash
CONVEX_DEPLOYMENT=dev:your-preview-deployment-name
VITE_CONVEX_URL=https://your-preview-deployment.convex.cloud
VITE_CONVEX_SITE_URL=https://your-preview-deployment.convex.site
SITE_URL=https://<project>-preview.<your-workers-subdomain>.workers.dev
CLOUDFLARE_API_TOKEN=...
CLOUDFLARE_ACCOUNT_ID=...
CLOUDFLARE_WORKERS_SUBDOMAIN=your-workers-subdomain
```

<!-- <convexkit:better-auth> -->

Better Auth also needs:

```bash
BETTER_AUTH_SECRET=your-generated-secret
VITE_GOOGLE_AUTH_ENABLED=false
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
```

Generate the auth secret with:

```bash
openssl rand -base64 32
```

<!-- </convexkit:better-auth> -->

<!-- <convexkit:clerk> -->

Clerk also needs the values of its development instance, as described in [Clerk setup](CLERK_SETUP.md):

```bash
CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...
CLERK_JWT_ISSUER_DOMAIN=https://your-domain.clerk.accounts.dev
```

<!-- </convexkit:clerk> -->

## 3. Provision preview infrastructure

<!-- <convexkit:terraform> -->

If using optional Terraform-managed KV, R2, Turnstile, or Web Analytics:

```bash
cp infrastructure/terraform.tfvars.example infrastructure/terraform.tfvars
terraform -chdir=infrastructure init
terraform -chdir=infrastructure plan
terraform -chdir=infrastructure apply
```

<!-- </convexkit:terraform> -->

Wrangler and the Deploy workflow create the Worker. Set the preview Custom Domain through the `CLOUDFLARE_CUSTOM_DOMAIN_PREVIEW` GitHub environment variable.

## 4. Set Convex backend env vars

```bash
npx convex env set SITE_URL "$SITE_URL"
```

<!-- <convexkit:better-auth> -->

With Better Auth:

```bash
printf %s "$BETTER_AUTH_SECRET" | npx convex env set BETTER_AUTH_SECRET
# Optional, only when Google OAuth is enabled:
npx convex env set GOOGLE_CLIENT_ID "$GOOGLE_CLIENT_ID"
printf %s "$GOOGLE_CLIENT_SECRET" | npx convex env set GOOGLE_CLIENT_SECRET
```

<!-- </convexkit:better-auth> -->

<!-- <convexkit:clerk> -->

With Clerk:

```bash
npx convex env set CLERK_JWT_ISSUER_DOMAIN "$CLERK_JWT_ISSUER_DOMAIN"
```

<!-- </convexkit:clerk> -->

## 5. Optionally configure Google OAuth for preview

<!-- <convexkit:better-auth> -->

Google OAuth is optional. The public demo works with anonymous realtime messages when `VITE_GOOGLE_AUTH_ENABLED=false`.

If you enable Google OAuth, set `VITE_GOOGLE_AUTH_ENABLED=true`, set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, then add this authorized redirect URI in Google Cloud:

```text
https://<project>-preview.<your-workers-subdomain>.workers.dev/api/auth/callback/google
```

If you later change the preview app URL, update Google OAuth to match the new URL exactly.

<!-- </convexkit:better-auth> -->

<!-- <convexkit:clerk> -->

With Clerk, Google sign-in is optional and is switched on in the Clerk dashboard. The app has no Google settings of its own.

<!-- </convexkit:clerk> -->

## 6. Deploy preview

Run:

```bash
./scripts/deploy.sh preview
```

## 7. Smoke-test before inviting users

- Open the `workers.dev` preview URL in a private window
- Send an anonymous realtime message
- If Google OAuth is enabled, sign in with Google
- Confirm new users see expected post-login flow
- Confirm protected routes redirect unauthenticated users

## 8. GitHub Actions preview secrets

Add these repository secrets for automated preview deploys:

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`
- `VITE_CONVEX_URL_PREVIEW`
- `VITE_CONVEX_SITE_URL_PREVIEW`
- `CONVEX_DEPLOY_KEY_PREVIEW`

<!-- <convexkit:clerk> -->

In the `preview` GitHub environment, for Clerk, also set `CLERK_SECRET_KEY` as a secret, and `CLERK_PUBLISHABLE_KEY` and `CLERK_JWT_ISSUER_DOMAIN` as variables. The workflow stops without them.

<!-- </convexkit:clerk> -->

Once these are set and the preview environment has been bootstrapped once, pushing to `main` is enough to auto-deploy preview after CI passes.

Optional production-only later:

- `VITE_CONVEX_URL_PROD`
- `VITE_CONVEX_SITE_URL_PROD`
- `CONVEX_DEPLOY_KEY_PROD`

## 9. Add a custom domain later

When you are ready to stop using `workers.dev`:

1. Put your domain on Cloudflare.
2. Set the `CLOUDFLARE_CUSTOM_DOMAIN_PREVIEW` GitHub environment variable to it, and `APP_URL_PREVIEW` to its URL.
3. Run the `Deploy` workflow with `environment=preview`, or deploy from your computer with `APP_URL=https://your-domain ./scripts/deploy.sh preview`. Both also set `SITE_URL` on Convex.
4. If Google OAuth is enabled, update its redirect URI to match the new domain.
