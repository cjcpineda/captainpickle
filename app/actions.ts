"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireCaptain, signIn, signOut } from "@/lib/auth.ts";
import { syncFromCpl, syncPlayerHistory } from "@/lib/cpl.ts";

export async function login(_: string | null, form: FormData): Promise<string | null> {
  const ok = await signIn(String(form.get("email") ?? ""), String(form.get("password") ?? ""));
  if (!ok) return "Wrong email or password.";
  redirect("/");
}

export async function logout() {
  await signOut();
  redirect("/login");
}

/**
 * Pulls the captain's schedule and results from CPL now, plus every player's season records in
 * their region (past seasons included), for the Scouting page's player history.
 */
export async function syncNow(): Promise<string | null> {
  const captain = await requireCaptain();
  try {
    await syncFromCpl({ id: captain.teamId, name: captain.teamName, divisionId: captain.divisionId, division: captain.division });
    const left = await syncPlayerHistory([captain.divisionId]);
    if (left > 0) {
      revalidatePath("/", "layout");
      return `Synced. Player history: ${left} more CPL division${left === 1 ? "" : "s"} to load — press Sync now again.`;
    }
  } catch (err) {
    console.error("CPL sync failed:", err);
    return "Couldn't reach CPL. Try again in a minute.";
  }
  revalidatePath("/", "layout");
  return null;
}
