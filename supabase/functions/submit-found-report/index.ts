import { adminClient, env, requireCaller } from "../_shared/auth.ts";
import { describePhoto, isOwnPhoto } from "../_shared/describe.ts";
import { HttpError, readBody, serve, text } from "../_shared/http.ts";

const HOUR = 3_600_000;

/** A student reports something they found. Saved first, described by the model afterwards. */
serve(async (req) => {
  const caller = await requireCaller(req);
  const body = await readBody(req);
  const buildingId = text(body.building_id, 40);
  const photoUrl = text(body.photo_url, 1000);
  if (!buildingId || !photoUrl) throw new HttpError(400, "Add a photo and a building");
  if (!isOwnPhoto(photoUrl, caller.campus, env("SUPABASE_URL"))) throw new HttpError(400, "Upload the photo first");

  const db = adminClient();
  const sentSince = async (ms: number) => {
    const { count, error } = await db.from("found_item_reports").select("id", { count: "exact", head: true })
      .eq("reported_by_user_id", caller.id).gte("created_at", new Date(Date.now() - ms).toISOString());
    if (error) throw error;
    return count ?? 0;
  };
  if (await sentSince(HOUR) >= 3) throw new HttpError(429, "That is 3 reports this hour. Please try again later.");
  if (await sentSince(24 * HOUR) >= 10) throw new HttpError(429, "That is 10 reports today. Please try again tomorrow.");

  const { data: building } = await db.from("buildings").select("id")
    .eq("id", buildingId).eq("campus_slug", caller.campus).maybeSingle();
  if (!building) throw new HttpError(400, "That building is not on your campus");

  const { data: report, error } = await db.from("found_item_reports").insert({
    campus_slug: caller.campus,
    building_id: buildingId,
    reported_by_user_id: caller.id,
    photo_url: photoUrl,
    description: text(body.description, 300) || null,
    note: text(body.note, 500) || null,
  }).select("id").single();
  if (error) throw error;

  const suggestion = await describePhoto(db, photoUrl, caller.campus);
  if (suggestion) {
    await db.from("found_item_reports").update({
      ai_description: suggestion.description || null,
      ai_category: suggestion.category,
      ai_high_value: suggestion.high_value,
      ai_sensitive: suggestion.sensitive,
    }).eq("id", report.id);
  }
  return { report_id: report.id };
});
