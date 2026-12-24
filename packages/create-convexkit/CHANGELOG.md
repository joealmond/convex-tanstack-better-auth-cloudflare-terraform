# Changelog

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
