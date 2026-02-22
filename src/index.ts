import 'dotenv/config'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { ZodError } from 'zod'
import { env } from './config/env'
import { HttpError } from './lib/http-error'
import authRoutes from './modules/auth/auth.routes'
import bookingRoutes from './modules/booking/booking.routes'
import stylistRoutes from './modules/stylist/stylist.routes'

const app = new Hono()

app.use(
  '*',
  cors({
    origin: env.CORS_ORIGIN ?? '*',
    allowHeaders: ['Content-Type', 'Authorization'],
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  }),
)

app.get('/', (c) => {
  return c.json({
    service: 'lumina-backend',
    status: 'ok',
  })
})

app.route('/auth', authRoutes)
app.route('/bookings', bookingRoutes)
app.route('/stylists', stylistRoutes)

app.notFound((c) => {
  return c.json({ error: 'Not Found' }, 404)
})

app.onError((error, c) => {
  if (error instanceof HttpError) {
    c.status(error.statusCode as any)
    return c.json(
      {
        error: error.message,
        details: error.details,
      },
    )
  }

  if (error instanceof ZodError) {
    return c.json(
      {
        error: 'Validation failed',
        details: error.flatten(),
      },
      400,
    )
  }

  console.error('Unexpected error', error)
  return c.json({ error: 'Internal Server Error' }, 500)
})

export default app
