import { z } from 'zod'

export const loginRequestSchema = z.object({
  account: z.string().trim().min(1, 'account is required'),
  password: z.string().min(1, 'password is required'),
  storeId: z.string().uuid().optional(),
})

export const authTokenClaimsSchema = z.object({
  sub: z.string().uuid(),
  storeId: z.string().uuid(),
  role: z.enum(['owner', 'designer']),
  stylistId: z.string().uuid().nullable(),
  account: z.string().min(1),
  name: z.string().min(1),
})

