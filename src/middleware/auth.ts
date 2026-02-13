import { createMiddleware } from 'hono/factory'
import { HttpError } from '../lib/http-error'
import { verifyAccessToken } from '../modules/auth/auth.service'
import type { AuthTokenClaims, StoreMembershipRole } from '../modules/auth/auth.types'

export interface AuthVariables {
  authUser: AuthTokenClaims
}

function readBearerToken(authorizationHeader?: string): string | null {
  if (!authorizationHeader) return null
  const [scheme, token] = authorizationHeader.split(' ')
  if (scheme?.toLowerCase() !== 'bearer' || !token) return null
  return token
}

export const requireAuth = createMiddleware<{ Variables: AuthVariables }>(async (c, next) => {
  const token = readBearerToken(c.req.header('authorization'))

  if (!token) {
    throw new HttpError(401, 'Missing authorization token')
  }

  const claims = await verifyAccessToken(token)
  c.set('authUser', claims)
  await next()
})

export function requireStoreRole(roles: StoreMembershipRole[]) {
  return createMiddleware<{ Variables: AuthVariables }>(async (c, next) => {
    const claims = c.get('authUser')
    if (!roles.includes(claims.role)) {
      throw new HttpError(403, 'Insufficient permissions')
    }
    await next()
  })
}

