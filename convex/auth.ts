import { betterAuth } from 'better-auth/minimal'
import { magicLink } from 'better-auth/plugins/magic-link'
import { createClient } from '@convex-dev/better-auth'
import { convex } from '@convex-dev/better-auth/plugins'
import authConfig from './auth.config'
import { components, internal } from './_generated/api'
import { internalMutation, query } from './_generated/server'
import { v } from 'convex/values'
import type { GenericCtx } from '@convex-dev/better-auth'
import type { DataModel } from './_generated/dataModel'
import { Effect } from 'effect'
import { runEffect } from './lib/runEffect'

// =============================================================================
// Environment Variable Helpers
// =============================================================================

const REQUIRED_ENV_VARS = ['SITE_URL'] as const

/**
 * Check for missing env vars and log a helpful warning.
 * Google OAuth is optional so anonymous demo features work out of the box.
 */
function getEnvConfig() {
  const siteUrl = process.env.SITE_URL
  const googleClientId = process.env.GOOGLE_CLIENT_ID
  const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET
  const authEmailProvider = process.env.AUTH_EMAIL_PROVIDER || 'disabled'
  if (!['disabled', 'resend'].includes(authEmailProvider))
    throw new Error('AUTH_EMAIL_PROVIDER must be disabled or resend')
  if (
    authEmailProvider === 'resend' &&
    (!process.env.RESEND_API_KEY || !process.env.AUTH_EMAIL_FROM)
  )
    throw new Error('AUTH_EMAIL_PROVIDER=resend requires RESEND_API_KEY and AUTH_EMAIL_FROM')

  const missing = REQUIRED_ENV_VARS.filter((name) => !process.env[name])

  if (missing.length > 0) {
    console.warn(
      `⚠️  MISSING CONVEX ENV VARS: ${missing.join(', ')}. Set with: npx convex env set <VAR> "value" or use Convex Dashboard → Settings → Environment Variables`
    )
  }

  const hasGoogleConfig = Boolean(googleClientId && googleClientSecret)
  if (!hasGoogleConfig) {
    console.warn('ℹ️  Google OAuth is not configured. Anonymous demo features remain available.')
  }

  return {
    siteUrl: siteUrl || 'https://placeholder.convex.site',
    googleClientId,
    googleClientSecret,
    hasGoogleConfig,
    appleClientId: process.env.APPLE_CLIENT_ID,
    appleClientSecret: process.env.APPLE_CLIENT_SECRET,
    authEmailEnabled: authEmailProvider === 'resend',
  }
}

// Get env config (warns if missing, uses placeholders to allow push)
const envConfig = getEnvConfig()

type SigningKey = {
  alg: string
  crv?: string
  publicKey: string
  privateKey: string
  createdAt: Date
}

// Component client for Convex + Better Auth integration
export const authComponent = createClient<DataModel>(components.betterAuth)

export const createSigningKeyOnce = internalMutation({
  args: {
    alg: v.string(),
    crv: v.optional(v.string()),
    publicKey: v.string(),
    privateKey: v.string(),
    createdAt: v.number(),
  },
  handler: async (ctx, key): Promise<{ _id: string }> => {
    const existing = await ctx.runQuery(components.betterAuth.adapter.findMany, {
      model: 'jwks',
      where: [{ field: 'alg', value: key.alg }],
      paginationOpts: { numItems: 1, cursor: null },
    })
    return (
      existing.page[0] ??
      (await ctx.runMutation(components.betterAuth.adapter.create, {
        input: { model: 'jwks', data: key },
      }))
    )
  },
})

const databaseWithOneSigningKey = (
  ctx: GenericCtx<DataModel>
): ReturnType<typeof authComponent.adapter> => {
  const database = authComponent.adapter(ctx)
  return (options) => {
    const adapter = database(options)
    return {
      ...adapter,
      create: async (input) => {
        if (input.model !== 'jwks' || !('runMutation' in ctx)) return adapter.create(input)
        const { createdAt, ...key } = input.data as unknown as SigningKey
        const saved = await ctx.runMutation(internal.auth.createSigningKeyOnce, {
          ...key,
          createdAt: createdAt.getTime(),
        })
        return { ...saved, id: saved._id } as never
      },
    }
  }
}

// Create Better Auth instance with Convex adapter
export const createAuth = (ctx: GenericCtx<DataModel>) => {
  const sendAuthEmail = async (
    kind: 'verify' | 'reset' | 'delete' | 'magic-link',
    to: string,
    url: string
  ) => {
    if (!('runAction' in ctx)) throw new Error('Account email requires an HTTP action context')
    await runEffect(
      Effect.tryPromise({
        try: () => ctx.runAction(internal.authEmails.send, { kind, to, url }),
        catch: (error) => error,
      })
    )
  }
  return betterAuth({
    baseURL: envConfig.siteUrl,
    trustedOrigins: [envConfig.siteUrl, 'https://appleid.apple.com'],
    database: databaseWithOneSigningKey(ctx),
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: envConfig.authEmailEnabled,
      minPasswordLength: 12,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: envConfig.authEmailEnabled
        ? ({ user, url }) => sendAuthEmail('reset', user.email, url)
        : undefined,
    },
    emailVerification: envConfig.authEmailEnabled
      ? {
          sendVerificationEmail: ({ user, url }) => sendAuthEmail('verify', user.email, url),
          sendOnSignUp: true,
          sendOnSignIn: true,
          autoSignInAfterVerification: true,
          expiresIn: 60 * 60,
        }
      : undefined,
    user: {
      deleteUser: {
        enabled: true,
        // <convexkit:billing>
        beforeDelete: async (user) => {
          if (!('runQuery' in ctx) || !('runAction' in ctx))
            throw new Error('Account deletion requires an action context')
          if (!('runMutation' in ctx))
            throw new Error('Account deletion requires a mutation context')
          await ctx.runMutation(internal.billing.beginAccountDeletion, { ownerId: user.id })
          try {
            await runEffect(
              Effect.gen(function* () {
                yield* Effect.tryPromise({
                  try: () =>
                    ctx.runAction(internal.stripe.assertNoProviderObligations, {
                      ownerId: user.id,
                    }),
                  catch: (error) => error,
                })
                yield* Effect.tryPromise({
                  try: () =>
                    ctx.runQuery(internal.billing.assertAccountDeletionAllowed, {
                      ownerId: user.id,
                    }),
                  catch: (error) => error,
                })
              })
            )
          } catch (error) {
            await ctx.runMutation(internal.billing.abandonAccountDeletion, { ownerId: user.id })
            throw error
          }
        },
        // </convexkit:billing>
        sendDeleteAccountVerification: envConfig.authEmailEnabled
          ? ({ user, url }) => sendAuthEmail('delete', user.email, url)
          : undefined,
        deleteTokenExpiresIn: 60 * 60,
        afterDelete: async (user) => {
          if (!('runMutation' in ctx))
            throw new Error('Account deletion requires a mutation context')
          await runEffect(
            Effect.tryPromise({
              try: () =>
                ctx.runMutation(internal.users.confirmAccountDeletion, {
                  userId: user.id,
                  email: user.emailVerified ? user.email : undefined,
                }),
              catch: (error) => error,
            })
          )
        },
      },
    },
    rateLimit: {
      enabled: true,
      storage: 'database',
      window: 60,
      max: 100,
      customRules: {
        '/sign-in/email': { window: 60, max: 10 },
        '/sign-up/email': { window: 600, max: 5 },
        '/request-password-reset': { window: 600, max: 5 },
        '/send-verification-email': { window: 600, max: 5 },
        '/delete-user': { window: 600, max: 3 },
      },
    },
    // <convexkit:email>
    databaseHooks: {
      user: {
        create: {
          after: async (user) => {
            if ('scheduler' in ctx) {
              await runEffect(
                Effect.tryPromise({
                  try: () =>
                    ctx.scheduler.runAfter(0, internal.emails.enqueueWelcome, {
                      ownerId: user.id,
                      to: user.email,
                      name: user.name,
                    }),
                  catch: (error) => error,
                })
              )
            }
          },
        },
      },
    },
    // </convexkit:email>
    advanced: {
      ipAddress: {
        ipAddressHeaders: ['cf-connecting-ip'],
      },
    },
    socialProviders: {
      ...(envConfig.hasGoogleConfig
        ? {
            google: {
              clientId: envConfig.googleClientId!,
              clientSecret: envConfig.googleClientSecret!,
            },
          }
        : {}),
      ...(envConfig.appleClientId && envConfig.appleClientSecret
        ? {
            apple: { clientId: envConfig.appleClientId, clientSecret: envConfig.appleClientSecret },
          }
        : {}),
    },
    plugins: [
      ...(envConfig.authEmailEnabled
        ? [
            magicLink({
              expiresIn: 60 * 5,
              storeToken: 'hashed',
              rateLimit: { window: 600, max: 5 },
              sendMagicLink: ({ email, url }) => sendAuthEmail('magic-link', email, url),
            }),
          ]
        : []),
      convex({ authConfig }),
    ],
  })
}

// Query to get the current authenticated user
export const getCurrentUser = query({
  args: {},
  handler: async (ctx) => {
    return await authComponent.getAuthUser(ctx)
  },
})
