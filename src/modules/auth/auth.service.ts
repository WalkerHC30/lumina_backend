import * as bcrypt from 'bcryptjs'
import { jwtVerify, SignJWT } from 'jose'
import { env } from '../../config/env'
import { HttpError } from '../../lib/http-error'
import { authTokenClaimsSchema } from './auth.schema'
import {
  findActiveMembershipForUser,
  findActiveUserByAccount,
  findActiveUserById,
  touchUserLastLogin,
} from './auth.repository'
import type { AuthSession, AuthTokenClaims, AuthUser, LoginInput } from './auth.types'

const ACCESS_TOKEN_ALG = 'HS256'
const jwtSecret = new TextEncoder().encode(env.JWT_SECRET)

function toAuthUser(claims: AuthTokenClaims): AuthUser {
  return {
    id: claims.sub,
    account: claims.account,
    name: claims.name,
    role: claims.role,
    storeId: claims.storeId,
    stylistId: claims.stylistId,
  }
}

async function signAccessToken(claims: AuthTokenClaims): Promise<string> {
  return new SignJWT({
    storeId: claims.storeId,
    role: claims.role,
    stylistId: claims.stylistId,
    account: claims.account,
    name: claims.name,
  })
    .setProtectedHeader({ alg: ACCESS_TOKEN_ALG, typ: 'JWT' })
    .setSubject(claims.sub)
    .setIssuedAt()
    .setExpirationTime(env.JWT_EXPIRES_IN)
    .sign(jwtSecret)
}

export async function verifyAccessToken(token: string): Promise<AuthTokenClaims> {
  try {
    const { payload } = await jwtVerify(token, jwtSecret, {
      algorithms: [ACCESS_TOKEN_ALG],
    })

    const parsedPayload = authTokenClaimsSchema.safeParse({
      sub: payload.sub,
      storeId: payload.storeId,
      role: payload.role,
      stylistId: payload.stylistId,
      account: payload.account,
      name: payload.name,
    })

    if (!parsedPayload.success) {
      throw new HttpError(401, 'Token payload is invalid')
    }

    return parsedPayload.data
  } catch {
    throw new HttpError(401, 'Invalid or expired token')
  }
}

export async function loginWithPassword(input: LoginInput): Promise<AuthSession> {
  const loginUser = await findActiveUserByAccount(input.account)

  if (!loginUser?.passwordHash) {
    throw new HttpError(401, '帳號或密碼錯誤')
  }

  const passwordMatches = await bcrypt.compare(input.password, loginUser.passwordHash)
  if (!passwordMatches) {
    throw new HttpError(401, '帳號或密碼錯誤')
  }

  const membership = await findActiveMembershipForUser(loginUser.id, input.storeId)
  if (!membership) {
    throw new HttpError(403, '此帳號目前沒有可用的門店權限')
  }

  if (membership.role === 'designer' && !membership.stylistId) {
    throw new HttpError(403, '設計師帳號未綁定 stylist 資料')
  }

  const claims: AuthTokenClaims = {
    sub: loginUser.id,
    account: loginUser.account,
    name: loginUser.name,
    storeId: membership.storeId,
    role: membership.role,
    stylistId: membership.stylistId,
  }

  const token = await signAccessToken(claims)
  await touchUserLastLogin(loginUser.id)

  return {
    token,
    user: toAuthUser(claims),
  }
}

export async function getCurrentSessionUser(claims: AuthTokenClaims): Promise<AuthUser> {
  const loginUser = await findActiveUserById(claims.sub)
  if (!loginUser) {
    throw new HttpError(401, 'User is inactive or deleted')
  }

  const membership = await findActiveMembershipForUser(claims.sub, claims.storeId)
  if (!membership) {
    throw new HttpError(403, 'Membership not found or inactive')
  }

  if (membership.role === 'designer' && !membership.stylistId) {
    throw new HttpError(403, '設計師帳號未綁定 stylist 資料')
  }

  return {
    id: loginUser.id,
    account: loginUser.account,
    name: loginUser.name,
    role: membership.role,
    storeId: membership.storeId,
    stylistId: membership.stylistId,
  }
}
