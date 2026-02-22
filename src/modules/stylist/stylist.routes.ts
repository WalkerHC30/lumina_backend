import { and, asc, eq } from 'drizzle-orm'
import { Hono } from 'hono'
import { z } from 'zod'
import { db } from '../../db/db'
import { store, stylist } from '../../db/schema'
import { HttpError } from '../../lib/http-error'
import { requireAuth } from '../../middleware/auth'
import type { AuthVariables } from '../../middleware/auth'

const publicQuerySchema = z.object({
  storeSlug: z.string().trim().min(1).default('default-store'),
})

const stylistRoutes = new Hono<{ Variables: AuthVariables }>()

async function resolveStoreBySlug(storeSlug: string): Promise<{ id: string }> {
  const [storeRow] = await db
    .select({ id: store.id })
    .from(store)
    .where(and(eq(store.slug, storeSlug), eq(store.isActive, true)))
    .limit(1)

  if (!storeRow) {
    throw new HttpError(404, 'Store not found or inactive')
  }

  return storeRow
}

stylistRoutes.get('/public', async (c) => {
  const query = publicQuerySchema.safeParse(c.req.query())
  if (!query.success) {
    throw new HttpError(400, 'Invalid query params', query.error.flatten())
  }

  const storeRow = await resolveStoreBySlug(query.data.storeSlug)

  const rows = await db
    .select({
      id: stylist.id,
      storeId: stylist.storeId,
      name: stylist.name,
      slug: stylist.slug,
      avatarUrl: stylist.avatarUrl,
      isActive: stylist.isActive,
      status: stylist.status,
    })
    .from(stylist)
    .where(and(eq(stylist.storeId, storeRow.id), eq(stylist.isActive, true)))
    .orderBy(asc(stylist.createdAt))

  return c.json({ data: rows }, 200)
})

stylistRoutes.get('/', requireAuth, async (c) => {
  const claims = c.get('authUser')
  const conditions = [eq(stylist.storeId, claims.storeId), eq(stylist.isActive, true)]

  if (claims.role === 'designer') {
    if (!claims.stylistId) {
      throw new HttpError(403, 'Designer token is missing stylistId')
    }
    conditions.push(eq(stylist.id, claims.stylistId))
  }

  const rows = await db
    .select({
      id: stylist.id,
      storeId: stylist.storeId,
      name: stylist.name,
      slug: stylist.slug,
      avatarUrl: stylist.avatarUrl,
      isActive: stylist.isActive,
      status: stylist.status,
    })
    .from(stylist)
    .where(and(...conditions))
    .orderBy(asc(stylist.createdAt))

  return c.json({ data: rows }, 200)
})

export default stylistRoutes
