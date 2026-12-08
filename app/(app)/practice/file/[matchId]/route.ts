import { currentCaptain } from "@/lib/auth.ts";
import { isTeamPractice } from "@/lib/repo.ts";
import { practiceFile } from "@/lib/uploads.ts";

/** The original file of one of the captain's practice sessions, shown in the browser. */
export async function GET(_request: Request, { params }: { params: Promise<{ matchId: string }> }) {
  const captain = await currentCaptain();
  if (!captain) return new Response("Unauthorized", { status: 401 });

  const matchId = Number((await params).matchId);
  if (!Number.isInteger(matchId) || !(await isTeamPractice(captain.teamId, matchId))) {
    return new Response("Not found", { status: 404 });
  }
  const file = await practiceFile(matchId);
  if (!file) return new Response("Not found", { status: 404 });

  const fileName = file.customMetadata?.fileName ?? "practice";
  return new Response(file.body, {
    headers: {
      "Content-Type": file.httpMetadata?.contentType ?? "application/octet-stream",
      "Content-Length": String(file.size),
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      "Cache-Control": "private, max-age=3600",
      // Uploaded files are shown as-is; never let one run scripts on this site.
      "Content-Security-Policy": "sandbox",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
