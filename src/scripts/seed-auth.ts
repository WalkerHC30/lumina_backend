import * as bcrypt from 'bcryptjs'
import { and, eq, isNull } from 'drizzle-orm'
import { db, pool } from '../db/db'
import { store, storeUserMembership, stylist, user } from '../db/schema'

const OWNER_ACCOUNT = 'owner'
const OWNER_PASSWORD = 'owner1234'
const DESIGNER_ACCOUNT = 'John'
const DESIGNER_PASSWORD = '1234'

async function ensureDefaultStore(): Promise<string> {
  const defaultSlug = 'default-store'

  const [existing] = await db
    .select({ id: store.id })
    .from(store)
    .where(eq(store.slug, defaultSlug))
    .limit(1)

  if (existing) return existing.id

  const [created] = await db
    .insert(store)
    .values({
      name: 'Default Store',
      slug: defaultSlug,
      isActive: true,
    })
    .returning({ id: store.id })

  return created.id
}

async function ensureUser(params: {
  account: string
  name: string
  role: 'admin' | 'staff'
  password: string
}): Promise<string> {
  const passwordHash = await bcrypt.hash(params.password, 12)

  const [existing] = await db
    .select({ id: user.id })
    .from(user)
    .where(and(eq(user.account, params.account), isNull(user.deletedAt)))
    .limit(1)

  if (existing) {
    await db
      .update(user)
      .set({
        name: params.name,
        displayName: params.name,
        role: params.role,
        status: 'active',
        passwordHash,
        updatedAt: new Date(),
      })
      .where(eq(user.id, existing.id))

    return existing.id
  }

  const [created] = await db
    .insert(user)
    .values({
      account: params.account,
      name: params.name,
      displayName: params.name,
      role: params.role,
      status: 'active',
      passwordHash,
    })
    .returning({ id: user.id })

  return created.id
}

async function ensureDesignerStylist(storeId: string): Promise<string> {
  const slug = 'john'

  const [existing] = await db
    .select({ id: stylist.id })
    .from(stylist)
    .where(and(eq(stylist.storeId, storeId), eq(stylist.slug, slug)))
    .limit(1)

  if (existing) {
    await db
      .update(stylist)
      .set({
        name: 'John',
        phone: '0912000000',
        status: 'active',
        isActive: true,
        updatedAt: new Date(),
      })
      .where(eq(stylist.id, existing.id))

    return existing.id
  }

  const [created] = await db
    .insert(stylist)
    .values({
      storeId,
      name: 'John',
      slug,
      phone: '0912000000',
      status: 'active',
      isActive: true,
    })
    .returning({ id: stylist.id })

  return created.id
}

async function upsertMembership(params: {
  storeId: string
  userId: string
  role: 'owner' | 'designer'
  stylistId: string | null
}): Promise<void> {
  const [existing] = await db
    .select({ id: storeUserMembership.id })
    .from(storeUserMembership)
    .where(
      and(
        eq(storeUserMembership.storeId, params.storeId),
        eq(storeUserMembership.userId, params.userId),
      ),
    )
    .limit(1)

  if (existing) {
    await db
      .update(storeUserMembership)
      .set({
        role: params.role,
        stylistId: params.stylistId,
        isActive: true,
        updatedAt: new Date(),
      })
      .where(eq(storeUserMembership.id, existing.id))
    return
  }

  await db.insert(storeUserMembership).values({
    storeId: params.storeId,
    userId: params.userId,
    role: params.role,
    stylistId: params.stylistId,
    isActive: true,
  })
}

async function main(): Promise<void> {
  const storeId = await ensureDefaultStore()

  const ownerUserId = await ensureUser({
    account: OWNER_ACCOUNT,
    name: 'Store Owner',
    role: 'admin',
    password: OWNER_PASSWORD,
  })

  const designerUserId = await ensureUser({
    account: DESIGNER_ACCOUNT,
    name: 'John',
    role: 'staff',
    password: DESIGNER_PASSWORD,
  })

  const designerStylistId = await ensureDesignerStylist(storeId)

  await upsertMembership({
    storeId,
    userId: ownerUserId,
    role: 'owner',
    stylistId: null,
  })

  await upsertMembership({
    storeId,
    userId: designerUserId,
    role: 'designer',
    stylistId: designerStylistId,
  })

  console.log('Seed auth done:')
  console.log(`- owner account: ${OWNER_ACCOUNT} / ${OWNER_PASSWORD}`)
  console.log(`- designer account: ${DESIGNER_ACCOUNT} / ${DESIGNER_PASSWORD}`)
}

main()
  .catch((error) => {
    console.error('seed-auth failed', error)
    process.exitCode = 1
  })
  .finally(async () => {
    await pool.end()
  })
