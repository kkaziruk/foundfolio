import { adminClient, env, requireCaller } from "../_shared/auth.ts";
import { describePhoto, isOwnPhoto } from "../_shared/describe.ts";
import { HttpError, readBody, serve, text } from "../_shared/http.ts";

/** Suggests a description and category for a photo staff have just uploaded. */
serve(async (req) => {
  const caller = await requireCaller(req, ["building_manager", "campus_admin"]);
  const photoUrl = text((await readBody(req)).imageUrl, 1000);
  if (!isOwnPhoto(photoUrl, caller.campus, env("SUPABASE_URL"))) throw new HttpError(400, "Upload the photo first");
  const suggestion = await describePhoto(adminClient(), photoUrl, caller.campus);
  if (!suggestion) throw new HttpError(502, "No suggestion for this photo. Fill in the details yourself.");
  return suggestion;
});
