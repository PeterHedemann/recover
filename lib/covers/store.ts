import "server-only";
import { db, type Transaction } from "@/lib/db";
import { user, uploads, dailyUsage, images } from "@/lib/db/schema";
import { and, desc, eq, lt, sql } from "drizzle-orm";
import { AppError } from "./errors";
import { positiveLimit, PROCESS_LEASE_MS } from "./limits";

export const uploadSelect = {
  id: uploads.id,
  filename: uploads.filename,
  status: uploads.status,
  stage: uploads.stage,
  title: uploads.title,
  author: uploads.author,
  error: uploads.error,
  metadataWarning: uploads.metadataWarning,
  createdAt: uploads.createdAt,
  finishedAt: uploads.finishedAt,
  attemptCount: uploads.attemptCount,
  outputWidth: uploads.outputWidth,
  outputHeight: uploads.outputHeight,
};

export const savedLimit = () =>
  positiveLimit(process.env.MAX_SAVED_UPLOADS, 50);
export const dailyLimit = () =>
  positiveLimit(process.env.DAILY_PROCESSING_LIMIT, 10);

// Serialize per-user mutations across Vercel instances, not just within one Node process.
export async function userTransaction<T>(
  userId: string,
  work: (tx: Transaction) => Promise<T>,
) {
  return db.transaction(async (tx) => {
    await tx
      .select({ id: user.id })
      .from(user)
      .where(eq(user.id, userId))
      .for("update");
    return work(tx);
  });
}

export function ownedUpload(userId: string, id: string) {
  return and(eq(uploads.userId, userId), eq(uploads.id, id));
}

export function imageKey(id: string, kind: typeof images.$inferSelect.kind) {
  return and(eq(images.uploadId, id), eq(images.kind, kind));
}

export async function expireProcessing(
  userId: string,
  client: Transaction | typeof db = db,
) {
  await client
    .update(uploads)
    .set({
      status: "failed",
      stage: null,
      processingToken: null,
      leaseExpiresAt: null,
      error:
        client === db
          ? "Processing was interrupted or timed out. You can retry this cover."
          : "Processing timed out. Please retry.",
    })
    .where(
      and(
        eq(uploads.userId, userId),
        eq(uploads.status, "processing"),
        lt(uploads.leaseExpiresAt, new Date()),
      ),
    );
}

export async function listUploads(userId: string, page = 1) {
  await expireProcessing(userId);
  const [items, total] = await Promise.all([
    db
      .select(uploadSelect)
      .from(uploads)
      .where(eq(uploads.userId, userId))
      .orderBy(desc(uploads.createdAt), desc(uploads.id))
      .limit(12)
      .offset((page - 1) * 12),
    db.$count(uploads, eq(uploads.userId, userId)),
  ]);
  return {
    items,
    total,
    page,
    pages: Math.max(1, Math.ceil(total / 12)),
    limit: savedLimit(),
  };
}

export async function getUpload(userId: string, id: string) {
  await expireProcessing(userId);
  return readUpload(db, userId, id);
}
export async function readUpload(
  client: Transaction | typeof db,
  userId: string,
  id: string,
) {
  const [upload] = await client
    .select(uploadSelect)
    .from(uploads)
    .where(ownedUpload(userId, id));
  if (!upload) throw new AppError(404, "Cover not found.");
  return upload;
}

export async function claimUpload(userId: string, id: string) {
  return userTransaction(userId, async (tx) => {
    await expireProcessing(userId, tx);
    const upload = await readUpload(tx, userId, id);
    if (upload.status === "finished")
      return { finished: true as const, upload };
    if (
      await tx.$count(
        uploads,
        and(eq(uploads.userId, userId), eq(uploads.status, "processing")),
      )
    )
      throw new AppError(
        409,
        "A cover is already processing. Wait for it to finish before starting another.",
      );
    const day = new Date().toISOString().slice(0, 10);
    const [usage] = await tx
      .select()
      .from(dailyUsage)
      .where(and(eq(dailyUsage.userId, userId), eq(dailyUsage.day, day)));
    if ((usage?.attempts ?? 0) >= dailyLimit())
      throw new AppError(
        429,
        `You've reached today's ${dailyLimit()} processing attempts. Try again tomorrow (UTC).`,
      );
    const token = crypto.randomUUID();
    await tx
      .insert(dailyUsage)
      .values({ userId, day, attempts: 1 })
      .onDuplicateKeyUpdate({
        set: { attempts: sql`${dailyUsage.attempts} + 1` },
      });
    await tx
      .update(uploads)
      .set({
        status: "processing",
        stage: "preparing",
        error: null,
        metadataWarning: null,
        processingToken: token,
        leaseExpiresAt: new Date(Date.now() + PROCESS_LEASE_MS),
        attemptCount: sql`${uploads.attemptCount} + 1`,
      })
      .where(ownedUpload(userId, id));
    return { finished: false as const, token };
  });
}
