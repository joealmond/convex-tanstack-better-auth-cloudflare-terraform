// @vitest-environment node
import { expect, it } from 'vitest'
import { mayHaveSession } from './session-cookie'

it.each([
  ['logged out', {}, false],
  ['unrelated cookies', { cookie: 'theme=dark; ref=better-auth' }, false],
  ['session cookie', { cookie: 'a=1; better-auth.session_token=x' }, true],
  ['secure session cookie', { cookie: '__Secure-better-auth.session_token=x' }, true],
  ['host session cookie', { cookie: '__Host-better-auth.session_token=x' }, true],
  ['token cookie', { cookie: 'convex_jwt=x' }, true],
  ['Authorization', { authorization: 'Bearer x' }, true],
  ['Better-Auth-Cookie', { 'better-auth-cookie': 'x' }, true],
])('%s', (_name, headers, expected) => {
  expect(mayHaveSession(new Headers(headers as HeadersInit))).toBe(expected)
})
