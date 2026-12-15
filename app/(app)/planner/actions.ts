"use server";

import { revalidatePath } from "next/cache";
import { requireCaptain } from "@/lib/auth.ts";
import type { Plan } from "@/lib/planner/plan.ts";
import { PlanDate, PlanInput, savePlan } from "@/lib/planner/store.ts";

/** Saves the captain's team plan for one night. Returns whether it was saved. */
export async function saveNight(date: string, plan: Plan): Promise<boolean> {
  const captain = await requireCaptain();
  const night = PlanDate.safeParse(date);
  const input = PlanInput.safeParse(plan);
  if (!night.success || !input.success) return false;
  await savePlan(captain.teamId, night.data, input.data);
  revalidatePath("/planner");
  return true;
}
