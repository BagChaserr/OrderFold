import "server-only";
import { profileSchema } from "@/core/schema";
import type { BusinessProfile } from "@/core/types";
import { adminClient } from "./supabase";

export async function listProfiles(workspaceId: string): Promise<BusinessProfile[]> {
  const { data, error } = await adminClient()
    .from("business_profiles")
    .select("data")
    .eq("workspace_id", workspaceId)
    .order("name")
    .limit(50);
  if (error) throw error;
  return data.map((row) => profileSchema.parse(row.data));
}

/** The profile an order asks for, or the default one. */
export async function brandingFor(
  workspaceId: string,
  profileId: string | null,
): Promise<BusinessProfile | null> {
  const profiles = await listProfiles(workspaceId);
  return (
    profiles.find((entry) => entry.id === profileId) ??
    profiles.find((entry) => entry.isDefault) ??
    profiles[0] ??
    null
  );
}
