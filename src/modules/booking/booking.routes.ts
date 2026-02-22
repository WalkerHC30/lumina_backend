import { and, asc, eq, gt, gte, isNull, lt, notInArray } from 'drizzle-orm'
import { Hono } from 'hono'
import { z } from 'zod'
import { db } from '../../db/db'
import { booking, store, stylist, user } from '../../db/schema'
import { HttpError } from '../../lib/http-error'
import { requireAuth } from '../../middleware/auth'
import type { AuthVariables } from '../../middleware/auth'

const authListQuerySchema = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD')
    .optional(),
  limit: z.coerce.number().int().min(1).max(500).default(200),
})

const publicListQuerySchema = z.object({
  storeSlug: z.string().trim().min(1).default('default-store'),
  stylistId: z.string().uuid().optional(),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD'),
  limit: z.coerce.number().int().min(1).max(500).default(300),
})

const publicCreateBookingSchema = z.object({
  storeSlug: z.string().trim().min(1).default('default-store'),
  stylistId: z.string().uuid(),
  customerName: z.string().trim().min(1),
  customerPhone: z.string().trim().min(8).max(24),
  serviceName: z.string().trim().min(1),
  startsAt: z.string().trim().min(1),
  serviceDurationMin: z.coerce.number().int().min(15).max(480).default(90),
  customerNote: z.string().trim().max(2000).optional(),
})

const updateBookingParamsSchema = z.object({
  bookingId: z.string().uuid(),
})

const updateBookingBodySchema = z
  .object({
    status: z.enum(['scheduled', 'checked_in', 'completed', 'cancelled', 'no_show']).optional(),
    paymentStatus: z.enum(['unpaid', 'paid', 'refunded']).optional(),
    internalNote: z.string().trim().max(2000).optional(),
  })
  .refine((input) => input.status || input.paymentStatus || input.internalNote, {
    message: 'At least one field must be provided',
  })

const bookingRoutes = new Hono<{ Variables: AuthVariables }>()

function toDayRange(date: string): { start: Date; end: Date } {
  const start = new Date(`${date}T00:00:00`)
  const end = new Date(start)
  end.setDate(end.getDate() + 1)
  return { start, end }
}

function parseDateTime(value: string, fieldName: string): Date {
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) {
    throw new HttpError(400, `${fieldName} must be a valid datetime string`)
  }
  return parsed
}

async function resolveStoreBySlug(storeSlug: string): Promise<{ id: string; slug: string }> {
  const [storeRow] = await db
    .select({
      id: store.id,
      slug: store.slug,
    })
    .from(store)
    .where(and(eq(store.slug, storeSlug), eq(store.isActive, true)))
    .limit(1)

  if (!storeRow) {
    throw new HttpError(404, 'Store not found or inactive')
  }

  return storeRow
}

async function ensureCustomerUser(input: { name: string; phone: string }): Promise<string> {
  const [existingUser] = await db
    .select({
      id: user.id,
    })
    .from(user)
    .where(
      and(eq(user.phone, input.phone), isNull(user.deletedAt), notInArray(user.status, ['deleted'])),
    )
    .limit(1)

  if (existingUser) {
    await db
      .update(user)
      .set({
        name: input.name,
        displayName: input.name,
        status: 'active',
        updatedAt: new Date(),
      })
      .where(eq(user.id, existingUser.id))

    return existingUser.id
  }

  const [createdUser] = await db
    .insert(user)
    .values({
      name: input.name,
      displayName: input.name,
      phone: input.phone,
      role: 'customer',
      status: 'active',
    })
    .returning({ id: user.id })

  return createdUser.id
}

function buildBookingNoCandidate(): string {
  const now = new Date()
  const datePart = now.toISOString().slice(2, 10).replace(/-/g, '')
  const randomPart = Math.floor(Math.random() * 9000 + 1000)
  return `BK${datePart}${randomPart}`
}

async function createUniqueBookingNo(storeId: string): Promise<string> {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const candidate = buildBookingNoCandidate()
    const [existing] = await db
      .select({ id: booking.id })
      .from(booking)
      .where(and(eq(booking.storeId, storeId), eq(booking.bookingNo, candidate)))
      .limit(1)

    if (!existing) return candidate
  }

  throw new HttpError(500, 'Failed to generate booking number')
}

bookingRoutes.get('/', requireAuth, async (c) => {
  const query = authListQuerySchema.safeParse(c.req.query())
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
    const { start, end } = toDayRange(query.data.date)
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
      customerName: user.name,
      createdAt: booking.createdAt,
      updatedAt: booking.updatedAt,
    })
    .from(booking)
    .innerJoin(user, eq(user.id, booking.customerId))
    .where(and(...conditions))
    .orderBy(asc(booking.startsAt))
    .limit(query.data.limit)

  return c.json({ data: rows }, 200)
})

bookingRoutes.get('/public', async (c) => {
  const query = publicListQuerySchema.safeParse(c.req.query())
  if (!query.success) {
    throw new HttpError(400, 'Invalid query params', query.error.flatten())
  }

  const storeRow = await resolveStoreBySlug(query.data.storeSlug)
  const { start, end } = toDayRange(query.data.date)

  const conditions = [
    eq(booking.storeId, storeRow.id),
    gte(booking.startsAt, start),
    lt(booking.startsAt, end),
    notInArray(booking.status, ['cancelled', 'no_show']),
  ]

  if (query.data.stylistId) {
    conditions.push(eq(booking.stylistId, query.data.stylistId))
  }

  const rows = await db
    .select({
      id: booking.id,
      stylistId: booking.stylistId,
      serviceName: booking.serviceName,
      startsAt: booking.startsAt,
      endsAt: booking.endsAt,
      status: booking.status,
    })
    .from(booking)
    .where(and(...conditions))
    .orderBy(asc(booking.startsAt))
    .limit(query.data.limit)

  return c.json({ data: rows }, 200)
})

bookingRoutes.post('/public', async (c) => {
  const body = await c.req.json().catch(() => null)
  const parsedBody = publicCreateBookingSchema.safeParse(body)
  if (!parsedBody.success) {
    throw new HttpError(400, 'Invalid create booking payload', parsedBody.error.flatten())
  }

  const input = parsedBody.data
  const storeRow = await resolveStoreBySlug(input.storeSlug)

  const [targetStylist] = await db
    .select({ id: stylist.id })
    .from(stylist)
    .where(
      and(
        eq(stylist.id, input.stylistId),
        eq(stylist.storeId, storeRow.id),
        eq(stylist.isActive, true),
      ),
    )
    .limit(1)

  if (!targetStylist) {
    throw new HttpError(404, 'Stylist not found')
  }

  const startsAt = parseDateTime(input.startsAt, 'startsAt')
  const endsAt = new Date(startsAt.getTime() + input.serviceDurationMin * 60 * 1000)
  if (endsAt <= startsAt) {
    throw new HttpError(400, 'endsAt must be later than startsAt')
  }

  const [overlap] = await db
    .select({ id: booking.id })
    .from(booking)
    .where(
      and(
        eq(booking.storeId, storeRow.id),
        eq(booking.stylistId, input.stylistId),
        notInArray(booking.status, ['cancelled', 'no_show']),
        lt(booking.startsAt, endsAt),
        gt(booking.endsAt, startsAt),
      ),
    )
    .limit(1)

  if (overlap) {
    throw new HttpError(409, 'Selected time slot is unavailable')
  }

  const bookingNo = await createUniqueBookingNo(storeRow.id)
  const customerId = await ensureCustomerUser({
    name: input.customerName,
    phone: input.customerPhone,
  })

  const [createdBooking] = await db
    .insert(booking)
    .values({
      storeId: storeRow.id,
      bookingNo,
      customerId,
      stylistId: input.stylistId,
      serviceName: input.serviceName,
      serviceDurationMin: input.serviceDurationMin,
      startsAt,
      endsAt,
      source: 'app',
      customerNote: input.customerNote,
    })
    .returning({
      id: booking.id,
      bookingNo: booking.bookingNo,
      storeId: booking.storeId,
      customerId: booking.customerId,
      stylistId: booking.stylistId,
      serviceName: booking.serviceName,
      serviceDurationMin: booking.serviceDurationMin,
      startsAt: booking.startsAt,
      endsAt: booking.endsAt,
      status: booking.status,
      paymentStatus: booking.paymentStatus,
      customerNote: booking.customerNote,
      createdAt: booking.createdAt,
    })

  return c.json({ data: createdBooking }, 201)
})

bookingRoutes.patch('/:bookingId', requireAuth, async (c) => {
  const params = updateBookingParamsSchema.safeParse(c.req.param())
  if (!params.success) {
    throw new HttpError(400, 'Invalid path params', params.error.flatten())
  }

  const body = await c.req.json().catch(() => null)
  const parsedBody = updateBookingBodySchema.safeParse(body)
  if (!parsedBody.success) {
    throw new HttpError(400, 'Invalid update payload', parsedBody.error.flatten())
  }

  const claims = c.get('authUser')
  const conditions = [eq(booking.id, params.data.bookingId), eq(booking.storeId, claims.storeId)]

  if (claims.role === 'designer') {
    if (!claims.stylistId) {
      throw new HttpError(403, 'Designer token is missing stylistId')
    }
    conditions.push(eq(booking.stylistId, claims.stylistId))
  }

  const [targetBooking] = await db
    .select({
      id: booking.id,
    })
    .from(booking)
    .where(and(...conditions))
    .limit(1)

  if (!targetBooking) {
    throw new HttpError(404, 'Booking not found')
  }

  const updateSet: {
    status?: 'scheduled' | 'checked_in' | 'completed' | 'cancelled' | 'no_show'
    paymentStatus?: 'unpaid' | 'paid' | 'refunded'
    internalNote?: string
    updatedByUserId: string
    updatedAt: Date
  } = {
    updatedByUserId: claims.sub,
    updatedAt: new Date(),
  }

  if (parsedBody.data.status) updateSet.status = parsedBody.data.status
  if (parsedBody.data.paymentStatus) updateSet.paymentStatus = parsedBody.data.paymentStatus
  if (parsedBody.data.internalNote !== undefined) updateSet.internalNote = parsedBody.data.internalNote

  const [updatedBooking] = await db
    .update(booking)
    .set(updateSet)
    .where(and(...conditions))
    .returning({
      id: booking.id,
      bookingNo: booking.bookingNo,
      customerId: booking.customerId,
      stylistId: booking.stylistId,
      serviceName: booking.serviceName,
      startsAt: booking.startsAt,
      endsAt: booking.endsAt,
      status: booking.status,
      paymentStatus: booking.paymentStatus,
      updatedAt: booking.updatedAt,
    })

  return c.json({ data: updatedBooking }, 200)
})

export default bookingRoutes
