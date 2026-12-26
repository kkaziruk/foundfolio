import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { HttpError } from "./http.ts";

export interface Caller {
  id: string;
  role: string;
  campus: string;
  buildingId: string | null;
}

export function env(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

/** Full access, past every row rule. Use only after requireCaller. */
export const adminClient = (): SupabaseClient =>
  createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));

/** Who is calling, read from their token and profile, never from the request body. */
export async function requireCaller(req: Request, roles?: string[]): Promise<Caller> {
  const token = req.headers.get("Authorization")?.replace(/^Bearer /, "");
  if (!token) throw new HttpError(401, "Sign in first");
  const admin = adminClient();
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) throw new HttpError(401, "Sign in first");
  const { data: profile } = await admin
    .from("profiles").select("role, campus_slug, building_id").eq("user_id", data.user.id).maybeSingle();
  if (!profile?.campus_slug) throw new HttpError(403, "Your account is not linked to a campus");
  if (roles && !roles.includes(profile.role)) throw new HttpError(403, "Your role does not allow this");
  return { id: data.user.id, role: profile.role, campus: profile.campus_slug, buildingId: profile.building_id };
}
