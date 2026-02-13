import { and, asc, eq, gte, lt } from 'drizzle-orm'
import { Hono } from 'hono'
import { z } from 'zod'
import { db } from '../../db/db'
import { booking } from '../../db/schema'
import { HttpError } from '../../lib/http-error'
import { requireAuth } from '../../middleware/auth'
import type { AuthVariables } from '../../middleware/auth'

const querySchema = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD')
    .optional(),
  limit: z.coerce.number().int().min(1).max(500).default(200),
})

const bookingRoutes = new Hono<{ Variables: AuthVariables }>()

bookingRoutes.get('/', requireAuth, async (c) => {
  const query = querySchema.safeParse(c.req.query())
  if (!query.success) {
    throw new HttpError(400, 'Invalid query params', query.error.flatten())
  }

  const claims = c.get('authUser')

  const conditions = [eq(booking.storeId, claims.storeId)]

  if (claims.role === 'designer') {
    if (!claims.stylistId) {
      throw new HttpError(403, 'Designer token is missing stylistId')
    }
    conditions.push(eq(booking.stylistId, claims.stylistId))
  }

  if (query.data.date) {
    const start = new Date(`${query.data.date}T00:00:00`)
    const end = new Date(start)
    end.setDate(end.getDate() + 1)
    conditions.push(gte(booking.startsAt, start), lt(booking.startsAt, end))
  }

  const rows = await db
    .select({
      id: booking.id,
      bookingNo: booking.bookingNo,
      storeId: booking.storeId,
      customerId: booking.customerId,
      stylistId: booking.stylistId,
      serviceName: booking.serviceName,
      startsAt: booking.startsAt,
      endsAt: booking.endsAt,
      status: booking.status,
      paymentStatus: booking.paymentStatus,
      isReminderEnabled: booking.isReminderEnabled,
      createdAt: booking.createdAt,
      updatedAt: booking.updatedAt,
    })
    .from(booking)
    .where(and(...conditions))
    .orderBy(asc(booking.startsAt))
    .limit(query.data.limit)

  return c.json({ data: rows }, 200)
})

export default bookingRoutes

