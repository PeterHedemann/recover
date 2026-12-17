import sharp from "sharp";
import { db } from "@/lib/db";
import { uploads, images } from "@/lib/db/schema";
import { and, eq } from "drizzle-orm";
import { apiUser, apiError, json } from "@/lib/covers/http";
import { AppError } from "@/lib/covers/errors";
import {
  claimUpload,
  imageKey,
  ownedUpload,
  getUpload,
  userTransaction,
} from "@/lib/covers/store";
import {
  identifyBook,
  openaiClient,
  processingError,
  transformCover,
} from "@/lib/covers/openai";
import {
  OUTPUT_WIDTH,
  OUTPUT_HEIGHT,
  PROCESS_TIMEOUT_MS,
} from "@/lib/covers/limits";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await apiUser(request, true);
    const { id } = await params;
    const client = openaiClient();
    const claim = await claimUpload(user.id, id);
    if (claim.finished) return json(claim.upload);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PROCESS_TIMEOUT_MS);
    const ownership = and(
      ownedUpload(user.id, id),
      eq(uploads.status, "processing"),
      eq(uploads.processingToken, claim.token),
    );
    try {
      const [original] = await db
        .select({
          data: images.data,
          mimeType: images.mimeType,
          outputWidth: uploads.outputWidth,
          outputHeight: uploads.outputHeight,
        })
        .from(images)
        .innerJoin(uploads, eq(uploads.id, images.uploadId))
        .where(and(imageKey(id, "original"), ownership));
      if (!original) throw new AppError(404, "Original image not found.");
      const outputWidth = original.outputWidth ?? OUTPUT_WIDTH;
      const outputHeight = original.outputHeight ?? OUTPUT_HEIGHT;
      const bytes = Buffer.from(original.data);
      const bookPromise = identifyBook(
        client,
        bytes,
        original.mimeType,
        controller.signal,
      );
      const [book, image] = await Promise.all([
        bookPromise,
        transformCover(
          client,
          bytes,
          controller.signal,
          async (stage) => {
            const [updated] = await db
              .update(uploads)
              .set({ stage })
              .where(ownership);
            if (!updated.affectedRows)
              throw new AppError(409, "This processing attempt has expired.");
          },
          outputWidth,
          outputHeight,
          bookPromise,
        ),
      ]);
      const { data: thumbnail, info } = await sharp(image)
        .resize(240, 324)
        .jpeg({ quality: 80 })
        .toBuffer({ resolveWithObject: true });
      await userTransaction(user.id, async (tx) => {
        const [updated] = await tx
          .update(uploads)
          .set({
            ...book,
            status: "finished",
            stage: null,
            finishedAt: new Date(),
            error: null,
            processingToken: null,
            leaseExpiresAt: null,
          })
          .where(ownership);
        if (!updated.affectedRows)
          throw new AppError(409, "This processing attempt has expired.");
        const result = {
          mimeType: "image/jpeg",
          width: outputWidth,
          height: outputHeight,
          byteSize: image.length,
          data: image,
        };
        await tx
          .insert(images)
          .values({ uploadId: id, kind: "result", ...result })
          .onDuplicateKeyUpdate({ set: result });
        const [saved] = await tx
          .update(images)
          .set({
            width: info.width,
            height: info.height,
            byteSize: thumbnail.length,
            data: thumbnail,
          })
          .where(imageKey(id, "thumbnail"));
        if (!saved.affectedRows)
          throw new AppError(404, "Thumbnail not found.");
      });
      return json(await getUpload(user.id, id));
    } catch (error) {
      controller.abort();
      const message = processingError(error);
      await db
        .update(uploads)
        .set({
          status: "failed",
          error: message,
          stage: null,
          processingToken: null,
          leaseExpiresAt: null,
        })
        .where(ownership);
      return json(
        { error: message, id },
        error instanceof AppError ? error.status : 502,
      );
    } finally {
      clearTimeout(timer);
    }
  } catch (error) {
    return apiError(error);
  }
}
