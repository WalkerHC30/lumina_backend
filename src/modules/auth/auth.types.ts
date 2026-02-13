export type StoreMembershipRole = 'owner' | 'designer'

export interface LoginInput {
  account: string
  password: string
  storeId?: string
}

export interface AuthTokenClaims {
  sub: string
  storeId: string
  role: StoreMembershipRole
  stylistId: string | null
  account: string
  name: string
}

export interface AuthUser {
  id: string
  account: string
  name: string
  role: StoreMembershipRole
  storeId: string
  stylistId: string | null
}

export interface AuthSession {
  token: string
  user: AuthUser
}

