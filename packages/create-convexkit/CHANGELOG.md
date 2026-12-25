# Changelog

## 1.0.3 (2026-12-25)

These changes are in newly created apps. For an existing app, copy `scripts/setup.mjs` and
`scripts/env-file.mjs` from a new one with the same sign-in; for Clerk also
`src/lib/security-headers.ts`, and for Cloudflare also `scripts/infra-utils.mjs`.

- Let the browser load Clerk's sign-in with production keys, and Clerk's bot check with any key; the
  app's own security policy blocked both (Clerk apps).
- Keep your other settings, such as Cloudflare values and your own keys, word for word when
  `npm run setup` overwrites `.env.local`. Clerk apps lost them; Better Auth apps got private keys and
  values over several lines back damaged.
- Read a note behind a value in `.env.local` as a note, not as part of the value, and no longer show
  the saved Google client secret in the setup's question (Better Auth apps). If a note already stood
  behind `BETTER_AUTH_SECRET` at your last setup, it is part of the secret in Convex: put the secret
  and its note together in quotes before the next setup, or sign-in there can fail.
- Say in the README and `docs/CONFIGURATION.md` which key belongs to the hosting provider, to Convex,
  or to the command-line tools.
- Take out the `CUSTOM_DOMAIN` setting, which nothing read. `CLOUDFLARE_CUSTOM_DOMAIN` works as before.
- Describe the sign-in you chose, not the other one, in the guides under `docs/`.
- Rewrite the rate-limit guide from the code, and correct code samples whose rate limit stopped no one.

## 1.0.2 (2026-12-24)

- Add the Team SaaS preset: organizations, roles, and invitations.
- Add account email, account data export, and account deletion that waits for open Stripe obligations.
- Add Effect for app workflows, and draft legal texts to adapt.
- Check deployment targets before anything is deployed, and pass Convex secrets through stdin.
- Update TanStack Start, Better Auth 1.7, Convex, Wrangler, and Vite to versions without known
  `npm audit` findings.
- Skip the Convex token call for visitors without a login (Better Auth apps).
- Keep the first sign-up on a new deployment signed in: requests that arrive together now share one
  signing key, where two keys could lock everyone out for up to ten minutes (Better Auth apps).
- Leave out setup guides for sign-in, hosts, and Terraform that were not chosen.

## 1.0.1 (2026-09-23)

- Fix Vercel artifact checks and Clerk local-backend CSP in generated apps.
- Keep generated routes and Worker types in sync with current tooling.

## 1.0.0 (2026-07-13)

- Initial public scaffolder with selectable auth, hosting, examples, and Terraform.
- Verified generated Better Auth, Clerk, Cloudflare, Vercel, and Netlify applications.
