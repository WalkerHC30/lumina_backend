import { and, asc, eq, isNull } from 'drizzle-orm'
import { db } from '../../db/db'
import { store, storeUserMembership, user } from '../../db/schema'

export interface LoginUserRecord {
  id: string
  account: string
  name: string
  passwordHash: string | null
}

export interface MembershipRecord {
  storeId: string
  role: 'owner' | 'designer'
  stylistId: string | null
}

export async function findActiveUserByAccount(account: string): Promise<LoginUserRecord | null> {
  const [record] = await db
    .select({
      id: user.id,
      account: user.account,
      name: user.name,
      passwordHash: user.passwordHash,
    })
    .from(user)
    .where(and(eq(user.account, account), eq(user.status, 'active'), isNull(user.deletedAt)))
    .limit(1)

  if (!record?.account) return null

  return {
    id: record.id,
    account: record.account,
    name: record.name,
    passwordHash: record.passwordHash,
  }
}

export async function findActiveUserById(userId: string): Promise<LoginUserRecord | null> {
  const [record] = await db
    .select({
      id: user.id,
      account: user.account,
      name: user.name,
      passwordHash: user.passwordHash,
    })
    .from(user)
    .where(and(eq(user.id, userId), eq(user.status, 'active'), isNull(user.deletedAt)))
    .limit(1)

  if (!record?.account) return null

  return {
    id: record.id,
    account: record.account,
    name: record.name,
    passwordHash: record.passwordHash,
  }
}

export async function findActiveMembershipForUser(
  userId: string,
  storeId?: string,
): Promise<MembershipRecord | null> {
  const conditions = [
    eq(storeUserMembership.userId, userId),
    eq(storeUserMembership.isActive, true),
    eq(store.isActive, true),
  ]

  if (storeId) {
    conditions.push(eq(storeUserMembership.storeId, storeId))
  }

  const [record] = await db
    .select({
      storeId: storeUserMembership.storeId,
      role: storeUserMembership.role,
      stylistId: storeUserMembership.stylistId,
    })
    .from(storeUserMembership)
    .innerJoin(store, eq(store.id, storeUserMembership.storeId))
    .where(and(...conditions))
    .orderBy(asc(storeUserMembership.createdAt))
    .limit(1)

  if (!record) return null

  return record
}

export async function touchUserLastLogin(userId: string): Promise<void> {
  await db
    .update(user)
    .set({
      lastLoginAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(user.id, userId))
}

