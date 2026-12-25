# Rate Limiting

The app limits its own functions in Convex with `@convex-dev/rate-limiter`. The component is installed and switched on; there is nothing to set up. Cloudflare can add a second limit in front of the web pages.

## The limits

They stand in `convex/lib/services/rateLimitService.ts`. Change a number there and in this table.

| Limit                | Allowed        | Burst | Used by                                          |
| -------------------- | -------------- | ----- | ------------------------------------------------ |
| `sendMessage`        | 10 per minute  | 15    | Chat example, per user or anonymous browser      |
| `sendMessageGlobal`  | 300 per minute | 450   | Chat example, all visitors together              |
| `uploadFile`         | 5 per minute   | 10    | Files example, per user                          |
| `deleteFile`         | 20 per minute  | 25    | Files example, per user                          |
| `todoWrite`          | 30 per minute  | 40    | Todos example, per user                          |
| `generateAiResponse` | 5 per hour     | 5     | AI example, per user                             |
| `stripeSession`      | 10 per hour    | 10    | Billing example, per user                        |
| `apiCall`            | 60 per minute  | 80    | Nothing yet                                      |
| `loginAttempt`       | 5 per minute   | 5     | Nothing: sign-in is limited elsewhere, see below |
| `registerUser`       | 3 per hour     | 3     | Nothing: sign-in is limited elsewhere, see below |
| `sendEmail`          | 10 per hour    | 10    | Email example, per user                          |

"Burst" is the most that can pass at once after a quiet time. An example's limit works only in a project that has the example.

## Limit your own function

```typescript
import { v } from 'convex/values'
import { authMutation } from './lib/customFunctions'
import { rateLimiter } from './lib/services/rateLimitService'

export const saveNote = authMutation({
  args: { text: v.string() },
  handler: async (ctx, args) => {
    await rateLimiter.limit(ctx, 'apiCall', { key: ctx.userId, throws: true })
    return args.text.trim()
  },
})
```

- `key` is who is counted. Without it all callers share one limit.
- Keep `throws: true`. Without it `limit` stops nothing; it only returns `{ ok, retryAfter }`, which your code must then check.
- Give a function its own limit by adding a line to `RATE_LIMIT_DEFS` in the same file.

Over the limit, the browser gets a `ConvexError`. `isRateLimitError(error)` from `@convex-dev/rate-limiter` recognises it, and `error.data.retryAfter` is the time to wait in milliseconds.

## Sign-in

<!-- <convexkit:better-auth> -->

With Better Auth, sign-in, sign-up, password reset and account email have their own limits, under `rateLimit` in `convex/auth.ts`.

<!-- </convexkit:better-auth> -->

<!-- <convexkit:clerk> -->

With Clerk, sign-in and sign-up run at Clerk, which limits them itself. This app has no setting for it.

<!-- </convexkit:clerk> -->

`loginAttempt` and `registerUser` change nothing until your own code uses them.

## Via Cloudflare Dashboard

Optional, and only for a domain of your own on Cloudflare; a `workers.dev` address cannot have it. The rule sees requests to the web app. It does not see calls to Convex functions, because the browser sends those straight to Convex.

1. Open your domain in the Cloudflare dashboard, then **Security rules**.
2. Choose **Create rule**, then **Rate limiting rules**, and name the rule.
3. Set the field **URI Path**, the operator **contains** and the value `/`, which matches every request.
4. Count by **IP**, and set the number of requests and the period.
5. Choose the action **Block** and a duration, then **Deploy**.

The Free plan has one such rule, with a period and a duration of 10 seconds; [paid plans allow more](https://developers.cloudflare.com/waf/rate-limiting-rules/). One page view makes many requests, so start with a high number.
