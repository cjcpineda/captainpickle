"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireCaptain } from "@/lib/auth.ts";
import { describeAiError } from "@/lib/ai.ts";
import {
  matchToRoster,
  MAX_UPLOAD_BYTES,
  PracticeFileError,
  PracticeGame,
  readPracticeFile,
  savePractice,
} from "@/lib/practice.ts";
import { cplPlayerRecords } from "@/lib/cpl.ts";
import { deletePracticeSession, teamPlayers } from "@/lib/repo.ts";
import { deletePracticeFile } from "@/lib/uploads.ts";

export type Preview = { fileName: string; games: PracticeGame[]; newPlayers: string[] };

/** Reads an uploaded file and returns its games, with names matched to the roster, for the captain to check. */
export async function previewPractice(form: FormData): Promise<Preview | { error: string }> {
  const captain = await requireCaptain();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a file to upload." };
  if (file.size > MAX_UPLOAD_BYTES) return { error: "That file is over 10 MB." };

  // The CPL roster (full names) comes first, so a name that matches it isn't matched to a
  // first-name-only player left by an earlier upload.
  const [records, onFile] = await Promise.all([cplPlayerRecords(captain.teamId), teamPlayers(captain.teamId)]);
  const cplRoster = records.map((r) => r.name);
  const known = new Set(cplRoster.map((n) => n.toLowerCase()));
  const roster = [...cplRoster, ...onFile.map((p) => p.name).filter((n) => !known.has(n.toLowerCase()))];
  let games: PracticeGame[];
  try {
    games = await readPracticeFile({ name: file.name, type: file.type, bytes: Buffer.from(await file.arrayBuffer()) }, roster);
  } catch (err) {
    return { error: err instanceof PracticeFileError ? err.message : describeAiError(err) };
  }
  if (games.length === 0) return { error: "No scored games found in that file." };

  const newPlayers = new Set<string>();
  const resolve = (name: string) => {
    const cpl = matchToRoster(name, cplRoster);
    const match = cpl.known ? cpl : matchToRoster(name, roster);
    if (!match.known) newPlayers.add(match.name);
    return match.name;
  };
  const resolved = games.map((g) => ({
    ...g,
    a: [resolve(g.a[0]), resolve(g.a[1])] as [string, string],
    b: [resolve(g.b[0]), resolve(g.b[1])] as [string, string],
  }));
  return { fileName: file.name, games: resolved, newPlayers: [...newPlayers] };
}

const SaveInput = z.object({
  fileName: z.string().min(1).max(200),
  fallbackDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  games: z.array(PracticeGame).min(1).max(2000),
});

export async function savePracticeGames(input: z.infer<typeof SaveInput>): Promise<{ error: string } | { matchIds: number[] }> {
  const captain = await requireCaptain();
  const parsed = SaveInput.safeParse(input);
  if (!parsed.success) return { error: "Those games didn't look right. Try uploading again." };
  const { fileName, fallbackDate, games } = parsed.data;
  // Genders from the CPL roster, so practice pairs show as Women's / Mixed / Men's instead of "?".
  const genders = new Map(
    (await cplPlayerRecords(captain.teamId)).flatMap((r) => (r.gender ? [[r.name.toLowerCase(), r.gender] as const] : [])),
  );
  const matchIds = await savePractice({ name: captain.teamName, divisionId: captain.divisionId }, games, fallbackDate, fileName, genders);
  revalidatePath("/practice");
  return { matchIds };
}

export async function deletePractice(matchId: number) {
  const captain = await requireCaptain();
  await deletePracticeSession(captain.teamId, matchId);
  await deletePracticeFile(matchId).catch((err) => console.error("Couldn't delete the practice file", err));
  revalidatePath("/practice");
}
