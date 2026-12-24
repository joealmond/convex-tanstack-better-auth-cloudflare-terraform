/** False only when the request can carry no login, so asking Convex for a token would be wasted. */
export function mayHaveSession(headers: Headers) {
  return (
    headers.has('authorization') ||
    headers.has('better-auth-cookie') ||
    (headers.get('cookie') ?? '')
      .split(';')
      .some((cookie) => /better-auth|convex_jwt/i.test(cookie.split('=')[0]!))
  )
}
