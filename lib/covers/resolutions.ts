import "server-only";
import { db } from "@/lib/db";
import { resolutions as table } from "@/lib/db/schema";
import { eq, sql } from "drizzle-orm";
import { OUTPUT_HEIGHT, OUTPUT_WIDTH } from "./limits";

export const resolutionFields = {
  id: table.id,
  name: table.name,
  width: table.width,
  height: table.height,
};

export const defaultResolution = {
  name: `${OUTPUT_WIDTH} × ${OUTPUT_HEIGHT} px`,
  width: OUTPUT_WIDTH,
  height: OUTPUT_HEIGHT,
};

export async function listResolutions(userId: string) {
  // Lazily seed accounts created before or after this feature.
  if (!(await db.$count(table, eq(table.userId, userId)))) {
    await db
      .insert(table)
      .values({ userId, ...defaultResolution })
      .onDuplicateKeyUpdate({ set: { name: sql`${table.name}` } });
  }
  const resolutions = await db
    .select(resolutionFields)
    .from(table)
    .where(eq(table.userId, userId))
    .orderBy(table.width, table.height);
  return resolutions.sort(
    (a, b) =>
      Number(b.width === OUTPUT_WIDTH && b.height === OUTPUT_HEIGHT) -
      Number(a.width === OUTPUT_WIDTH && a.height === OUTPUT_HEIGHT),
  );
}
