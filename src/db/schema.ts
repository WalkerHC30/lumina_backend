import { sql } from 'drizzle-orm'
import {
  pgTable,
  text,
  timestamp,
  uuid,
  bigint,
  boolean,
  pgEnum,
  index,
  uniqueIndex,
  numeric,
  check,
} from 'drizzle-orm/pg-core'

export const userRoleEnum = pgEnum('user_role', ['admin', 'staff', 'customer']);
export const userStatusEnum = pgEnum('user_status', ['active', 'inactive', 'suspended', 'deleted']);

export const bookingStatusEnum = pgEnum('booking_status', [
  'scheduled',
  'checked_in',
  'completed',
  'cancelled',
  'no_show',
]);
export const paymentStatusEnum = pgEnum('payment_status', ['unpaid', 'paid', 'refunded']);
export const bookingSourceEnum = pgEnum('booking_source', ['app', 'walk_in', 'phone', 'admin']);
export const storeUserRoleEnum = pgEnum('store_user_role', ['owner', 'designer']);

export const store = pgTable(
  'store',
  {
    id: uuid('id').primaryKey().defaultRandom(), // 門店主鍵 UUID
    name: text('name').notNull(), // 門店名稱
    slug: text('slug').notNull(), // 門店識別碼（可用於網址）
    phone: text('phone'), // 門店聯絡電話
    city: text('city'), // 門店所在城市
    address: text('address'), // 門店地址
    isActive: boolean('is_active').notNull().default(true), // 門店是否啟用
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(), // 建立時間
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(), // 更新時間
  },
  (table) => [
    uniqueIndex('store_slug_uidx').on(table.slug),
    index('store_is_active_idx').on(table.isActive),
  ],
);

export const user = pgTable(
  'app_user',
  {
    id: uuid('id').primaryKey().defaultRandom(), // 使用者主鍵 UUID
    lineId: text('line_id'), // LINE 綁定 ID
    account: text('account'), // 帳號（可作為後台登入名稱）
    name: text('name').notNull(), // 使用者名稱（最小必要顯示名稱）
    displayName: text('display_name'), // 前台顯示名稱（可與 name 分開）
    role: userRoleEnum('role').notNull().default('customer'), // 角色：admin/staff/customer
    email: text('email'), // 電子信箱（可為空，支援純手機會員）
    phone: text('phone'), // 手機號碼（可為空，視註冊流程決定）
    passwordHash: text('password_hash'), // 密碼雜湊（若採第三方登入可為空）
    status: userStatusEnum('status').notNull().default('active'), // 帳號狀態（啟用/停用/凍結/刪除）
    avatarUrl: text('avatar_url'), // 頭像 URL
    lastLoginAt: timestamp('last_login_at', { withTimezone: true }), // 最後登入時間
    notes: text('notes'), // 後台備註（客服/營運內部使用）
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(), // 建立時間
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(), // 更新時間
    deletedAt: timestamp('deleted_at', { withTimezone: true }), // 軟刪除時間
    version: bigint('version', { mode: 'number' }).notNull().default(1), // 樂觀鎖版本號
  },
  (table) => [
    uniqueIndex('app_user_line_id_active_uidx')
      .on(table.lineId)
      .where(sql`${table.deletedAt} is null and ${table.lineId} is not null`),
    uniqueIndex('app_user_account_active_uidx')
      .on(table.account)
      .where(sql`${table.deletedAt} is null and ${table.account} is not null`),
    uniqueIndex('app_user_email_active_uidx')
      .on(table.email)
      .where(sql`${table.deletedAt} is null and ${table.email} is not null`),
    uniqueIndex('app_user_phone_active_uidx')
      .on(table.phone)
      .where(sql`${table.deletedAt} is null and ${table.phone} is not null`),
    index('app_user_role_status_idx').on(table.role, table.status),
    index('app_user_last_login_idx').on(table.lastLoginAt),
    index('app_user_deleted_at_idx').on(table.deletedAt),
  ],
);

export const stylist = pgTable(
  'stylist',
  {
    id: uuid('id').primaryKey().defaultRandom(), // 設計師主鍵 UUID
    storeId: uuid('store_id')
      .notNull()
      .references(() => store.id, { onDelete: 'restrict', onUpdate: 'cascade' }), // 所屬門店 ID
    name: text('name').notNull(), // 設計師姓名
    slug: text('slug').notNull(), // 設計師識別碼（可用於網址）
    avatarUrl: text('avatar_url'), // 設計師頭像 URL
    email: text('email'), // 設計師聯絡信箱
    phone: text('phone').notNull(), // 設計師聯絡電話
    city: text('city'), // 設計師所在城市
    status: text('status').default('active'), // 自訂狀態（休假、出差、離職等）
    isActive: boolean('is_active').default(true), // 是否停用
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(), // 建立時間
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(), // 更新時間
  },
  (table) => [
    uniqueIndex('stylist_store_slug_uidx').on(table.storeId, table.slug),
    index('stylist_store_active_idx').on(table.storeId, table.isActive),
  ],
);

export const storeUserMembership = pgTable(
  'store_user_membership',
  {
    id: uuid('id').primaryKey().defaultRandom(), // 門店成員主鍵 UUID
    storeId: uuid('store_id')
      .notNull()
      .references(() => store.id, { onDelete: 'cascade', onUpdate: 'cascade' }), // 所屬門店 ID
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade', onUpdate: 'cascade' }), // 登入帳號 ID（app_user）
    stylistId: uuid('stylist_id').references(() => stylist.id, {
      onDelete: 'set null',
      onUpdate: 'cascade',
    }), // 綁定的設計師 ID（role=designer 時需綁定）
    role: storeUserRoleEnum('role').notNull(), // 店內角色（owner/designer）
    isActive: boolean('is_active').notNull().default(true), // 成員是否啟用
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(), // 建立時間
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(), // 更新時間
  },
  (table) => [
    uniqueIndex('store_user_membership_store_user_uidx').on(table.storeId, table.userId),
    uniqueIndex('store_user_membership_store_stylist_uidx')
      .on(table.storeId, table.stylistId)
      .where(sql`${table.stylistId} is not null`),
    index('store_user_membership_user_store_idx').on(table.userId, table.storeId),
    index('store_user_membership_store_role_idx').on(table.storeId, table.role, table.isActive),
    check(
      'store_user_membership_designer_requires_stylist_chk',
      sql`${table.role} <> 'designer' or ${table.stylistId} is not null`,
    ),
  ],
);
export const booking = pgTable(
  'booking',
  {
    id: uuid('id').primaryKey().defaultRandom(), // 預約主鍵 UUID
    storeId: uuid('store_id')
      .notNull()
      .references(() => store.id, { onDelete: 'restrict', onUpdate: 'cascade' }), // 所屬門店 ID（多店隔離關鍵欄位）
    bookingNo: text('booking_no').notNull(), // 預約編號（給人看的流水代碼）
    customerId: uuid('customer_id')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict', onUpdate: 'cascade' }), // 預約客戶 ID（對應 app_user）
    stylistId: uuid('stylist_id')
      .notNull()
      .references(() => stylist.id, { onDelete: 'restrict', onUpdate: 'cascade' }), // 服務設計師 ID（對應 stylist）
    createdByUserId: uuid('created_by_user_id').references(() => user.id, {
      onDelete: 'set null',
      onUpdate: 'cascade',
    }), // 建立此筆預約的操作者 ID
    updatedByUserId: uuid('updated_by_user_id').references(() => user.id, {
      onDelete: 'set null',
      onUpdate: 'cascade',
    }), // 最後更新此筆預約的操作者 ID
    serviceName: text('service_name').notNull(), // 服務名稱（例：Cut & Color）
    serviceCode: text('service_code'), // 服務代碼（對應未來服務價目表）
    serviceDurationMin: bigint('service_duration_min', { mode: 'number' }).notNull(), // 服務預計時長（分鐘）
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(), // 預約開始時間
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(), // 預約結束時間
    status: bookingStatusEnum('status').notNull().default('scheduled'), // 預約狀態
    paymentStatus: paymentStatusEnum('payment_status').notNull().default('unpaid'), // 付款狀態
    source: bookingSourceEnum('source').notNull().default('app'), // 預約來源（APP/現場/電話/後台）
    currency: text('currency').notNull().default('TWD'), // 幣別
    totalAmount: numeric('total_amount', { precision: 10, scale: 2 }), // 應收總金額
    depositAmount: numeric('deposit_amount', { precision: 10, scale: 2 }), // 訂金金額
    isReminderEnabled: boolean('is_reminder_enabled').notNull().default(false), // 是否啟用預約提醒
    reminderSentAt: timestamp('reminder_sent_at', { withTimezone: true }), // 提醒發送時間
    customerNote: text('customer_note'), // 客戶備註（過敏史、偏好等）
    internalNote: text('internal_note'), // 內部備註（櫃檯/設計師可見）
    checkedInAt: timestamp('checked_in_at', { withTimezone: true }), // 到店報到時間
    completedAt: timestamp('completed_at', { withTimezone: true }), // 服務完成時間
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }), // 取消時間
    cancelReason: text('cancel_reason'), // 取消原因
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(), // 建立時間
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(), // 更新時間
    version: bigint('version', { mode: 'number' }).notNull().default(1), // 樂觀鎖版本號
  },
  (table) => [
    uniqueIndex('booking_store_booking_no_uidx').on(table.storeId, table.bookingNo),
    index('booking_store_time_idx').on(table.storeId, table.startsAt),
    index('booking_store_stylist_time_idx').on(table.storeId, table.stylistId, table.startsAt),
    index('booking_store_customer_time_idx').on(table.storeId, table.customerId, table.startsAt),
    index('booking_store_status_time_idx').on(table.storeId, table.status, table.startsAt),
    index('booking_start_end_idx').on(table.startsAt, table.endsAt), // 跨日/衝突判斷輔助索引
    check('booking_time_range_chk', sql`${table.endsAt} > ${table.startsAt}`),
    check(
      'booking_total_amount_non_negative_chk',
      sql`${table.totalAmount} is null or ${table.totalAmount} >= 0`,
    ),
    check(
      'booking_deposit_amount_non_negative_chk',
      sql`${table.depositAmount} is null or ${table.depositAmount} >= 0`,
    ),
    check('booking_duration_positive_chk', sql`${table.serviceDurationMin} > 0`),
  ],
);
