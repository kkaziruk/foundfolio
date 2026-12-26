import { adminClient, env } from "../_shared/auth.ts";
import { escapeHtml, HttpError, readBody, serve, text } from "../_shared/http.ts";

/**
 * Emails the team about a pilot request. The caller sends only the id of a saved
 * request, so this public endpoint cannot be used to send arbitrary mail.
 */
serve(async (req) => {
  const id = text((await readBody(req)).id, 40);
  const { data: request } = await adminClient().from("campus_requests").select("*")
    .eq("id", id).gte("created_at", new Date(Date.now() - 10 * 60_000).toISOString()).maybeSingle();
  if (!request) throw new HttpError(404, "Request not found");

  const rows = Object.entries({
    Name: request.contact_name, Email: request.contact_email, University: request.university_name,
    Locations: request.location_count, Notes: request.notes,
  }).map(([label, value]) =>
    `<tr><td style="padding:6px 12px;font-weight:bold">${label}</td><td style="padding:6px 12px">${
      escapeHtml(String(value ?? "Not given")).replace(/\n/g, "<br>")}</td></tr>`
  ).join("");

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env("RESEND_API_KEY")}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: "FoundFolio <noreply@foundfolio.co>",
      to: env("PILOT_NOTIFY_TO").split(",").map((s) => s.trim()),
      reply_to: request.contact_email,
      subject: `Pilot request from ${request.university_name}`.replace(/[\r\n]+/g, " ").slice(0, 200),
      html: `<h2>New FoundFolio pilot request</h2><table style="font-family:sans-serif;font-size:14px">${rows}</table>`,
    }),
  });
  if (!res.ok) throw new Error(`Resend replied ${res.status}: ${await res.text()}`);
  return { ok: true };
});
