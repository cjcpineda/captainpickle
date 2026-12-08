/**
 * Original practice files (photos, PDFs, CSVs), kept in R2 so captains can look back at them.
 * One copy per practice session, stored under practice/<match id>; an upload that spans
 * several dates is saved once for each session it created.
 */
import { getCloudflareContext } from "@opennextjs/cloudflare";

const keyFor = (matchId: number) => `practice/${matchId}`;

function bucket(): R2Bucket {
  return getCloudflareContext().env.UPLOADS;
}

export async function savePracticeFile(matchIds: number[], file: File) {
  const bytes = await file.arrayBuffer();
  await Promise.all(
    matchIds.map((id) =>
      bucket().put(keyFor(id), bytes, {
        httpMetadata: { contentType: file.type || "application/octet-stream" },
        customMetadata: { fileName: file.name },
      }),
    ),
  );
}

export function practiceFile(matchId: number): Promise<R2ObjectBody | null> {
  return bucket().get(keyFor(matchId));
}

/** Which of these sessions have their original file on hand (uploads before this feature don't). */
export async function sessionsWithFiles(matchIds: number[]): Promise<Set<number>> {
  const found = await Promise.all(matchIds.map(async (id) => ((await bucket().head(keyFor(id))) ? id : null)));
  return new Set(found.filter((id) => id !== null));
}

export async function deletePracticeFile(matchId: number) {
  await bucket().delete(keyFor(matchId));
}
