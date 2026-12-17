import { sql } from "drizzle-orm";
import {
  boolean,
  customType,
  datetime,
  foreignKey,
  index,
  int,
  mysqlEnum,
  mysqlTable,
  primaryKey,
  text,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";

const string = (length = 191) => varchar({ length });
const date = () => datetime({ fsp: 3 });
const created = () =>
  date()
    .notNull()
    .default(sql`CURRENT_TIMESTAMP(3)`);
const updated = () =>
  date()
    .notNull()
    .$defaultFn(() => new Date())
    .$onUpdate(() => new Date());
const uuid = () =>
  string()
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());
const mediumBlob = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "mediumblob",
});

export const user = mysqlTable(
  "user",
  {
    id: string().primaryKey(),
    name: text().notNull(),
    email: string().notNull(),
    emailVerified: boolean().notNull().default(false),
    image: text(),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [uniqueIndex("user_email_key").on(t.email)],
);

export const session = mysqlTable(
  "session",
  {
    id: string().primaryKey(),
    expiresAt: date().notNull(),
    token: string().notNull(),
    createdAt: created(),
    updatedAt: updated(),
    ipAddress: text(),
    userAgent: text(),
    userId: string().notNull(),
  },
  (t) => [
    index("session_userId_idx").on(t.userId),
    uniqueIndex("session_token_key").on(t.token),
    foreignKey({
      name: "session_userId_fkey",
      columns: [t.userId],
      foreignColumns: [user.id],
    })
      .onDelete("cascade")
      .onUpdate("cascade"),
  ],
);

export const account = mysqlTable(
  "account",
  {
    id: string().primaryKey(),
    accountId: text().notNull(),
    providerId: text().notNull(),
    userId: string().notNull(),
    accessToken: text(),
    refreshToken: text(),
    idToken: text(),
    accessTokenExpiresAt: date(),
    refreshTokenExpiresAt: date(),
    scope: text(),
    password: text(),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [
    index("account_userId_idx").on(t.userId),
    foreignKey({
      name: "account_userId_fkey",
      columns: [t.userId],
      foreignColumns: [user.id],
    })
      .onDelete("cascade")
      .onUpdate("cascade"),
  ],
);

export const verification = mysqlTable(
  "verification",
  {
    id: string().primaryKey(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: date().notNull(),
    createdAt: created(),
    updatedAt: updated(),
  },
  () => [index("verification_identifier_idx").on(sql`\`identifier\`(191)`)],
);

export const passkey = mysqlTable(
  "passkey",
  {
    id: string().primaryKey(),
    name: string(),
    publicKey: text().notNull(),
    userId: string().notNull(),
    credentialID: string(512).notNull(),
    counter: int().notNull(),
    deviceType: string().notNull(),
    backedUp: boolean().notNull(),
    transports: text(),
    createdAt: created(),
    aaguid: string(),
  },
  (t) => [
    uniqueIndex("passkey_credentialID_key").on(t.credentialID),
    index("passkey_userId_idx").on(t.userId),
    foreignKey({
      name: "passkey_userId_fkey",
      columns: [t.userId],
      foreignColumns: [user.id],
    })
      .onDelete("cascade")
      .onUpdate("cascade"),
  ],
);

export const uploads = mysqlTable(
  "Upload",
  {
    id: string(36).primaryKey(),
    userId: string().notNull(),
    filename: string(255).notNull(),
    status: mysqlEnum(["queued", "processing", "finished", "failed"])
      .notNull()
      .default("queued"),
    stage: string(40),
    title: string(500),
    author: string(500),
    error: string(500),
    metadataWarning: string(500),
    attemptCount: int().notNull().default(0),
    processingToken: string(36),
    leaseExpiresAt: date(),
    createdAt: created(),
    updatedAt: updated(),
    finishedAt: date(),
    outputWidth: int(),
    outputHeight: int(),
  },
  (t) => [
    index("Upload_userId_createdAt_idx").on(t.userId, t.createdAt),
    index("Upload_userId_status_leaseExpiresAt_idx").on(
      t.userId,
      t.status,
      t.leaseExpiresAt,
    ),
    foreignKey({
      name: "Upload_userId_fkey",
      columns: [t.userId],
      foreignColumns: [user.id],
    })
      .onDelete("cascade")
      .onUpdate("cascade"),
  ],
);

export const images = mysqlTable(
  "UploadImage",
  {
    id: uuid(),
    uploadId: string(36).notNull(),
    kind: mysqlEnum(["original", "result", "thumbnail"]).notNull(),
    mimeType: string(40).notNull(),
    width: int().notNull(),
    height: int().notNull(),
    byteSize: int().notNull(),
    data: mediumBlob().notNull(),
  },
  (t) => [
    uniqueIndex("UploadImage_uploadId_kind_key").on(t.uploadId, t.kind),
    foreignKey({
      name: "UploadImage_uploadId_fkey",
      columns: [t.uploadId],
      foreignColumns: [uploads.id],
    })
      .onDelete("cascade")
      .onUpdate("cascade"),
  ],
);

export const dailyUsage = mysqlTable(
  "DailyUsage",
  {
    userId: string().notNull(),
    day: string(10).notNull(),
    attempts: int().notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.day] }),
    foreignKey({
      name: "DailyUsage_userId_fkey",
      columns: [t.userId],
      foreignColumns: [user.id],
    })
      .onDelete("cascade")
      .onUpdate("cascade"),
  ],
);

export const resolutions = mysqlTable(
  "OutputResolution",
  {
    id: uuid(),
    userId: string().notNull(),
    name: string(80).notNull(),
    width: int().notNull(),
    height: int().notNull(),
    createdAt: created(),
  },
  (t) => [
    index("OutputResolution_userId_idx").on(t.userId),
    uniqueIndex("OutputResolution_userId_width_height_key").on(
      t.userId,
      t.width,
      t.height,
    ),
    foreignKey({
      name: "OutputResolution_userId_fkey",
      columns: [t.userId],
      foreignColumns: [user.id],
    })
      .onDelete("cascade")
      .onUpdate("cascade"),
  ],
);
