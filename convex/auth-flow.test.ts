// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest'
import { createTestBackend } from './test.utils'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it('signs up without a session and sends verification when account email is enabled', async () => {
  vi.stubEnv('SITE_URL', 'https://app.example.com')
  vi.stubEnv('BETTER_AUTH_SECRET', 'test-secret-with-at-least-32-characters')
  vi.stubEnv('AUTH_EMAIL_PROVIDER', 'resend')
  vi.stubEnv('AUTH_EMAIL_FROM', 'App <auth@example.com>')
  vi.stubEnv('RESEND_API_KEY', 're_test_only')
  const send = vi.fn().mockResolvedValue(Response.json({ id: 'email_test' }))
  vi.stubGlobal('fetch', send)
  const t = createTestBackend()
  const response = await t.fetch('/api/auth/sign-up/email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://app.example.com' },
    body: JSON.stringify({
      name: 'Person',
      email: 'person@example.com',
      password: 'long-enough-password',
    }),
  })
  expect(response.status).toBe(200)
  expect(await response.json()).toMatchObject({ token: null })
  const accountEmails = () =>
    send.mock.calls
      .map((call) => JSON.parse(call[1].body as string))
      .filter((email) => !email.subject.startsWith('Welcome'))
  expect(accountEmails().map((email) => email.subject)).toEqual(['Verify your email address'])
  const body = accountEmails()[0]
  expect(body.to).toBe('person@example.com')
  const verificationUrl = body.text.match(/https:\/\/\S+/)?.[0]
  expect(verificationUrl).toBeTruthy()
  const verificationLink = new URL(verificationUrl!)
  const verified = await t.fetch(`${verificationLink.pathname}${verificationLink.search}`, {
    headers: { Origin: 'https://app.example.com' },
  })
  expect(verified.status).toBe(302)

  const resetRequest = await t.fetch('/api/auth/request-password-reset', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://app.example.com' },
    body: JSON.stringify({
      email: 'person@example.com',
      redirectTo: 'https://app.example.com/reset-password',
    }),
  })
  expect(resetRequest.status).toBe(200)
  const sent = accountEmails()
  expect(sent.map((email) => email.subject)).toEqual([
    'Verify your email address',
    'Reset your password',
  ])
  const resetBody = sent[1]
  const resetUrl = new URL(resetBody.text.match(/https:\/\/\S+/)![0])
  const resetCallback = await t.fetch(`${resetUrl.pathname}${resetUrl.search}`, {
    headers: { Origin: 'https://app.example.com' },
  })
  expect(resetCallback.status).toBe(302)
  const token = new URL(resetCallback.headers.get('location')!).searchParams.get('token')
  expect(token).toBeTruthy()
  const reset = await t.fetch('/api/auth/reset-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://app.example.com' },
    body: JSON.stringify({ token, newPassword: 'new-long-enough-password' }),
  })
  expect(reset.status).toBe(200)

  const signedIn = await t.fetch('/api/auth/sign-in/email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://app.example.com' },
    body: JSON.stringify({ email: 'person@example.com', password: 'new-long-enough-password' }),
  })
  expect(signedIn.status).toBe(200)
  const sessionToken = ((await signedIn.json()) as { token?: string }).token
  expect(sessionToken).toBeTruthy()
  const deleteRequest = await t.fetch('/api/auth/delete-user', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: 'https://app.example.com',
      Authorization: `Bearer ${sessionToken}`,
    },
    body: JSON.stringify({ callbackURL: '/' }),
  })
  expect(deleteRequest.status).toBe(200)
  expect(((await deleteRequest.json()) as { message?: string }).message).toBe(
    'Verification email sent'
  )
  const deletionBody = send.mock.calls
    .map((call) => JSON.parse(call[1].body as string))
    .find((message) => message.subject === 'Confirm account deletion')
  expect(deletionBody).toBeDefined()
  const deletionUrl = new URL(deletionBody.text.match(/https:\/\/\S+/)![0])
  const deleted = await t.fetch(`${deletionUrl.pathname}${deletionUrl.search}`, {
    headers: { Origin: 'https://app.example.com', Authorization: `Bearer ${sessionToken}` },
  })
  expect(deleted.status).toBe(302)
  const afterDeletion = await t.fetch('/api/auth/sign-in/email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://app.example.com' },
    body: JSON.stringify({ email: 'person@example.com', password: 'new-long-enough-password' }),
  })
  expect(afterDeletion.status).toBeGreaterThanOrEqual(400)
})

it('joins with a single-use email link and starts Apple OAuth', async () => {
  vi.resetModules()
  vi.stubEnv('SITE_URL', 'https://app.example.com')
  vi.stubEnv('BETTER_AUTH_SECRET', 'test-secret-with-at-least-32-characters')
  vi.stubEnv('AUTH_EMAIL_PROVIDER', 'resend')
  vi.stubEnv('AUTH_EMAIL_FROM', 'App <auth@example.com>')
  vi.stubEnv('RESEND_API_KEY', 're_test_only')
  vi.stubEnv('APPLE_CLIENT_ID', 'com.example.web')
  vi.stubEnv('APPLE_CLIENT_SECRET', 'test-apple-secret')
  const send = vi.fn().mockResolvedValue(Response.json({ id: 'email_test' }))
  vi.stubGlobal('fetch', send)
  const t = createTestBackend()
  const headers = { 'Content-Type': 'application/json', Origin: 'https://app.example.com' }
  const response = await t.fetch('/api/auth/sign-in/magic-link', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      email: 'reader@example.com',
      callbackURL: '/',
      errorCallbackURL: '/?authError=1',
    }),
  })
  expect(response.status).toBe(200)
  expect(send).toHaveBeenCalledOnce()
  const email = JSON.parse(send.mock.calls[0]![1].body as string)
  expect(email.subject).toBe('Your sign-in link')
  const link = new URL(email.text.match(/https:\/\/\S+/)![0])
  const verified = await t.fetch(`${link.pathname}${link.search}`, { headers })
  expect(verified.status).toBe(302)
  expect(verified.headers.get('location')).toBe('https://app.example.com/')
  expect(verified.headers.get('set-cookie')).toContain('session_token')
  const replayed = await t.fetch(`${link.pathname}${link.search}`, { headers })
  expect(replayed.headers.get('location')).toContain('error=INVALID_TOKEN')
  expect(replayed.headers.get('set-cookie') ?? '').not.toContain('session_token=')
  const apple = await t.fetch('/api/auth/sign-in/social', {
    method: 'POST',
    headers,
    body: JSON.stringify({ provider: 'apple', callbackURL: '/' }),
  })
  expect(apple.status).toBe(200)
  const appleUrl = new URL(((await apple.json()) as { url: string }).url)
  expect(appleUrl.origin).toBe('https://appleid.apple.com')
  expect(appleUrl.searchParams.get('client_id')).toBe('com.example.web')
  expect(appleUrl.searchParams.get('redirect_uri')).toBe(
    'https://app.example.com/api/auth/callback/apple'
  )
})

it('does not offer magic-link or Apple endpoints without provider configuration', async () => {
  vi.resetModules()
  vi.stubEnv('SITE_URL', 'https://app.example.com')
  vi.stubEnv('AUTH_EMAIL_PROVIDER', 'disabled')
  vi.stubEnv('APPLE_CLIENT_ID', '')
  vi.stubEnv('APPLE_CLIENT_SECRET', '')
  const t = createTestBackend()
  const response = await t.fetch('/api/auth/sign-in/magic-link', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://app.example.com' },
    body: JSON.stringify({ email: 'reader@example.com' }),
  })
  expect(response.status).toBe(404)
  const apple = await t.fetch('/api/auth/sign-in/social', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://app.example.com' },
    body: JSON.stringify({ provider: 'apple' }),
  })
  expect(apple.status).toBe(404)
})

it('gives a new deployment one signing key when its first signed-in requests arrive together', async () => {
  vi.resetModules()
  vi.stubEnv('SITE_URL', 'https://app.example.com')
  vi.stubEnv('CONVEX_SITE_URL', 'https://backend.example.com')
  vi.stubEnv('BETTER_AUTH_SECRET', 'test-secret-with-at-least-32-characters')
  vi.stubEnv('AUTH_EMAIL_PROVIDER', 'disabled')
  const t = createTestBackend()
  const signedUp = await t.fetch('/api/auth/sign-up/email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://app.example.com' },
    body: JSON.stringify({
      name: 'Person',
      email: 'person@example.com',
      password: 'long-enough-password',
    }),
  })
  expect(signedUp.status).toBe(200)
  const { token: sessionToken } = (await signedUp.json()) as { token: string }
  const signingKeyOfNewToken = async () => {
    const response = await t.fetch('/api/auth/convex/token', {
      headers: { Origin: 'https://app.example.com', Authorization: `Bearer ${sessionToken}` },
    })
    expect(response.status).toBe(200)
    const { token } = (await response.json()) as { token: string }
    return JSON.parse(atob(token.split('.')[0]!)).kid as string
  }
  const used = await Promise.all([signingKeyOfNewToken(), signingKeyOfNewToken()])
  const published = await t.fetch('/api/auth/convex/jwks')
  const { keys } = (await published.json()) as { keys: { kid: string }[] }
  expect(keys).toHaveLength(1)
  const { kid } = keys[0]!
  expect(used).toEqual([kid, kid])
  expect(await signingKeyOfNewToken()).toBe(kid)
})
