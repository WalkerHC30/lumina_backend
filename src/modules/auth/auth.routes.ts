import { Hono } from 'hono'
import { HttpError } from '../../lib/http-error'
import { requireAuth } from '../../middleware/auth'
import { loginRequestSchema } from './auth.schema'
import { getCurrentSessionUser, loginWithPassword } from './auth.service'
import type { AuthVariables } from '../../middleware/auth'

const authRoutes = new Hono<{ Variables: AuthVariables }>()

authRoutes.post('/login', async (c) => {
  const body = await c.req.json().catch(() => null)
  const parsedInput = loginRequestSchema.safeParse(body)

  if (!parsedInput.success) {
    throw new HttpError(400, 'Invalid login payload', parsedInput.error.flatten())
  }

  const session = await loginWithPassword(parsedInput.data)

  return c.json(session, 200)
})

authRoutes.get('/me', requireAuth, async (c) => {
  const claims = c.get('authUser')
  const user = await getCurrentSessionUser(claims)
  return c.json({ user }, 200)
})

authRoutes.post('/logout', requireAuth, (c) => {
  return c.body(null, 204)
})

export default authRoutes

