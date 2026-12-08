import { z } from "zod";
import { currentCaptain } from "@/lib/auth.ts";
import { MAX_UPLOAD_BYTES } from "@/lib/practice.ts";
import { isTeamPractice } from "@/lib/repo.ts";
import { savePracticeFile } from "@/lib/uploads.ts";

const MatchIds = z.array(z.number().int()).min(1).max(100);

/**
 * Keeps the original file of a practice upload, after its games were saved. A route rather than a
 * server action, because server actions cap request bodies at 1 MB and photos are often bigger.
 */
export async function POST(request: Request) {
  const captain = await currentCaptain();
  if (!captain) return new Response("Unauthorized", { status: 401 });

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  const ids = MatchIds.safeParse(parseJson(form?.get("matchIds")));
  if (!(file instanceof File) || file.size === 0 || !ids.success) return new Response("Bad request", { status: 400 });
  if (file.size > MAX_UPLOAD_BYTES) return new Response("File too large", { status: 413 });

  for (const id of ids.data) {
    if (!(await isTeamPractice(captain.teamId, id))) return new Response("Not found", { status: 404 });
  }
  await savePracticeFile(ids.data, file);
  return new Response(null, { status: 204 });
}

function parseJson(value: unknown): unknown {
  try {
    return JSON.parse(String(value));
  } catch {
    return null;
  }
}
