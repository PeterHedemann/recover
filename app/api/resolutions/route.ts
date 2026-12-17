import { z } from "zod";
import { apiUser, apiError, json, readBody } from "@/lib/covers/http";
import { AppError } from "@/lib/covers/errors";
import { userTransaction } from "@/lib/covers/store";
import { resolutions as table } from "@/lib/db/schema";
import { and, eq } from "drizzle-orm";
import { listResolutions, resolutionFields } from "@/lib/covers/resolutions";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const user = await apiUser(request);
    return json(await listResolutions(user.id));
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await apiUser(request, true);
    const body = await readBody(request, 2048);
    let input: unknown;
    try {
      input = JSON.parse(body.toString("utf8"));
    } catch {
      throw new AppError(400, "Enter a valid resolution.");
    }
    const parsed = z
      .object({
        name: z.string().trim().min(1).max(80),
        width: z.number().int().min(256).max(4096),
        height: z.number().int().min(256).max(4096),
      })
      .safeParse(input);
    if (!parsed.success)
      throw new AppError(
        400,
        "Enter a name and whole-number dimensions between 256 and 4096 pixels.",
      );
    const { name, width, height } = parsed.data;
    const resolution = await userTransaction(user.id, async (tx) => {
      await tx
        .insert(table)
        .values({ userId: user.id, width, height, name })
        .onDuplicateKeyUpdate({ set: { name } });
      const [row] = await tx
        .select(resolutionFields)
        .from(table)
        .where(
          and(
            eq(table.userId, user.id),
            eq(table.width, width),
            eq(table.height, height),
          ),
        );
      return row;
    });
    return json(resolution, 201);
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await apiUser(request, true);
    const parsed = z
      .object({ id: z.string().min(1) })
      .safeParse(await request.json().catch(() => null));
    if (!parsed.success)
      throw new AppError(400, "Choose a resolution to remove.");
    await userTransaction(user.id, async (tx) => {
      const where = and(
        eq(table.id, parsed.data.id),
        eq(table.userId, user.id),
      );
      if (!(await tx.$count(table, where)))
        throw new AppError(404, "Resolution not found.");
      if ((await tx.$count(table, eq(table.userId, user.id))) <= 1)
        throw new AppError(409, "Keep at least one output resolution.");
      await tx.delete(table).where(where);
    });
    return json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
