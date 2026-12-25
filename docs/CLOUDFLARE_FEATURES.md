# Cloudflare Features Guide

Cloudflare features this app can use, all in the **free tier**.

<!-- <convexkit:terraform> -->

Terraform can create four of them for you: KV, R2, Turnstile and Web Analytics. It sets no rate limits: for those at Cloudflare's edge see "Via Cloudflare Dashboard" in [Rate limiting](RATE_LIMITING.md).

<!-- </convexkit:terraform> -->

## Free Tier Limits

| Feature              | Free Limit                | Included     |
| -------------------- | ------------------------- | ------------ |
| **Workers**          | 100k requests/day         | ✅ Core      |
| **KV**               | 100k reads, 1k writes/day | Optional     |
| **R2 Storage**       | 10GB, 10M reads/month     | Optional     |
| **Turnstile**        | Unlimited                 | Optional     |
| **Rate Limiting**    | 1 rule                    | Optional     |
| **Cache Rules**      | Unlimited                 | Optional     |
| **Security Headers** | Unlimited                 | Optional     |
| **Web Analytics**    | Unlimited                 | Optional     |
| **DDoS Protection**  | Always on                 | ✅ Automatic |

---

<!-- <convexkit:terraform> -->

## Enabling Features

Edit `terraform.tfvars` and keep only what you need:

```hcl
enable_kv_cache    = true
enable_r2_storage  = true
enable_turnstile   = true
turnstile_domains  = ["localhost", "your-domain.com"]
enable_analytics   = true            # Requires custom domain
cloudflare_zone_id = "your-zone-id"  # Required by enable_analytics
```

Then apply:

```bash
terraform plan
terraform apply
```

---

<!-- </convexkit:terraform> -->

## Feature Details

### Turnstile (Bot Protection)

**What**: CAPTCHA alternative that's invisible to most users.

<!-- <convexkit:terraform> -->

**Enable**:

```hcl
enable_turnstile  = true
turnstile_domains = ["localhost", "your-domain.com"]
```

**After applying**, get your keys:

```bash
terraform output turnstile_site_key
terraform output turnstile_secret_key
```

<!-- </convexkit:terraform> -->

**By hand**: create a widget for your domain and `localhost` in the Cloudflare dashboard, under Turnstile. It shows the site key and the secret key.

<!-- <convexkit:better-auth> -->

**Let the browser load it**: in `src/lib/security-headers.ts`, add `https://challenges.cloudflare.com` to `script-src` and a line `"frame-src 'self' https://challenges.cloudflare.com"`; the app's Content-Security-Policy blocks the widget until then.

<!-- </convexkit:better-auth> -->

<!-- <convexkit:clerk> -->

The Content-Security-Policy of a Clerk app already lets the browser load the widget, because Clerk uses it too.

<!-- </convexkit:clerk> -->

**Frontend integration**:

```tsx
// Install: npm install @marsidev/react-turnstile

import { Turnstile } from '@marsidev/react-turnstile'

function LoginForm() {
  const [token, setToken] = useState('')

  return (
    <form>
      {/* Your form fields */}
      <Turnstile siteKey="YOUR_SITE_KEY" onSuccess={(token) => setToken(token)} />
      <button type="submit">Login</button>
    </form>
  )
}
```

**Backend verification**:

```ts
// In your Convex mutation or API route
const verifyTurnstile = async (token: string) => {
  const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      secret: process.env.TURNSTILE_SECRET_KEY!,
      response: token,
    }),
  })
  const data = await response.json()
  return data.success
}
```

---

### R2 Storage

**What**: S3-compatible object storage at the edge.

**When to use**:

- Large files (videos, large images)
- Public assets that don't need auth
- CDN for static content

**When to use Convex storage instead**:

- User files tied to authentication
- Files that need real-time sync
- Simpler integration

<!-- <convexkit:terraform> -->

**Enable**:

```hcl
enable_r2_storage = true
```

<!-- </convexkit:terraform> -->

**By hand**: `npx wrangler r2 bucket create YOUR-BUCKET`, then use that name in the binding below.

**Usage in Workers**:

```ts
// In your Worker
export default {
  async fetch(request, env) {
    // Upload
    await env.R2_BUCKET.put('key', 'value')

    // Download
    const object = await env.R2_BUCKET.get('key')

    // Delete
    await env.R2_BUCKET.delete('key')
  },
}
```

**Add binding to wrangler.jsonc**, under both `env.preview` and `env.production`, because Wrangler does not pass it on to them from the top level:

```jsonc
{
  "r2_buckets": [
    {
      "binding": "R2_BUCKET",
      "bucket_name": "convexkit-production-storage",
    },
  ],
}
```

---

<!-- <convexkit:terraform> -->

### Web Analytics

**What**: Privacy-friendly, GDPR-compliant analytics.

**Features**:

- No cookies
- No personal data
- Page views, visitors, countries
- Core Web Vitals

**Enable**:

```hcl
enable_analytics   = true            # Requires custom domain
cloudflare_zone_id = "your-zone-id"  # From Cloudflare dashboard
```

**View**: Cloudflare Dashboard → Analytics → Web Analytics

---

<!-- </convexkit:terraform> -->

### DDoS Protection

**What**: Automatic protection against DDoS attacks.

**Status**: **Always ON** for all Cloudflare sites. No configuration needed!

**Features**:

- Layer 3/4/7 protection
- Automatic mitigation
- No impact on legitimate traffic

---

## Requirement: Custom Domain

Some features require a custom domain because they work at the DNS/zone level:

| Feature          | workers.dev | Custom Domain |
| ---------------- | ----------- | ------------- |
| Workers          | ✅          | ✅            |
| KV               | ✅          | ✅            |
| R2               | ✅          | ✅            |
| Turnstile        | ✅          | ✅            |
| Rate Limiting    | ❌          | ✅            |
| Security Headers | ❌          | ✅            |
| Cache Rules      | ❌          | ✅            |
| Analytics        | ❌          | ✅            |
| DDoS             | ✅          | ✅            |

**To add a custom domain**:

1. Add domain to Cloudflare
2. Update nameservers at your registrar
3. Set the GitHub environment variables `CLOUDFLARE_CUSTOM_DOMAIN_PREVIEW` and `CLOUDFLARE_CUSTOM_DOMAIN_PROD` to the exact hostname of each app URL; the Deploy workflow connects the domain

---

## API Token Permissions

Your Cloudflare API token needs these permissions:

**Account level**:

- Workers Scripts: Edit
- Workers KV Storage: Edit (if using KV)
- Workers R2 Storage: Edit (if using R2)
- Turnstile: Edit (if using Turnstile)

**Zone level** (if using custom domain):

- DNS: Edit
- Analytics: Read (if using analytics)
