import { adminClient, env, requireCaller } from "../_shared/auth.ts";
import { HttpError, isEmail, readBody, serve, text } from "../_shared/http.ts";

/**
 * Adds someone to the staff list and emails them a sign-up link. The list is what
 * grants the role, so the invitation stands even when the email cannot be sent.
 */
serve(async (req) => {
  const caller = await requireCaller(req, ["campus_admin"]);
  const body = await readBody(req);
  const email = text(body.email, 200).toLowerCase();
  const role = text(body.role, 40);
  const buildingId = role === "building_manager" ? text(body.building_id, 40) : null;

  if (!isEmail(email)) throw new HttpError(400, "Enter a valid email address");
  if (role !== "campus_admin" && role !== "building_manager") throw new HttpError(400, "Choose a role");

  const db = adminClient();
  if (role === "building_manager") {
    const { data: building } = await db.from("buildings").select("id")
      .eq("id", buildingId).eq("campus_slug", caller.campus).maybeSingle();
    if (!building) throw new HttpError(400, "Choose a building on your campus");
  }

  const { error } = await db.from("staff_invites").upsert(
    { email, campus_slug: caller.campus, role, building_id: buildingId, invited_by_user_id: caller.id },
    { onConflict: "email,campus_slug" },
  );
  if (error) throw error;

  // Fails for someone who already has an account. They only need to sign in again.
  const { error: mailError } = await db.auth.admin.inviteUserByEmail(email, {
    redirectTo: `${env("APP_URL")}/reset-password?type=invite`,
  });
  if (mailError) console.warn("Invitation saved, email not sent:", mailError.message);
  return { emailed: !mailError };
});
