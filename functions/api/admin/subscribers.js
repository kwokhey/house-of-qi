/**
 * Email sign-ups (login required).
 *   GET /api/admin/subscribers         → { count, footer, checkout, recent: [...] }
 *   POST /api/admin/subscribers {sync:true} → sends people not yet in Mailchimp (25 per call) → {sent, left}
 *   GET /api/admin/subscribers?csv=1   → CSV download (Email Address, Full Name, Source, Signed up, Country) for Mailchimp import
 */
import { isAdmin } from "../../_lib/auth.js";
import { db, hasDB } from "../../_lib/db.js";
import { json } from "../../_lib/stripe.js";
import { hasMailchimp, pushPending } from "../../_lib/mailchimp.js";

const cell = (v) => { const s = String(v ?? ""); return /[",\n]/.test(s) || /^[=+\-@]/.test(s) ? `"${(/^[=+\-@]/.test(s) ? "'" : "") + s.replace(/"/g, '""')}"` : s; };
const day = (ms) => new Date(ms + 8 * 3600000).toISOString().slice(0, 16).replace("T", " ");

export async function onRequestGet({ request, env }) {
  if (!(await isAdmin(request, env))) return json({ error: "Please log in." }, 401);
  if (!hasDB(env)) return json({ error: "No database" }, 503);
  const D = await db(env);
  const rows = (await D.prepare("SELECT email, name, source, created_at, ip_country, mc_at FROM subscribers ORDER BY created_at DESC").all()).results || [];
  if (new URL(request.url).searchParams.get("csv")) {
    const csv = ["Email Address,Full Name,Source,Signed up (MYT),Country", ...rows.map((r) => [r.email, r.name, r.source === "checkout" ? "Checkout" : "Website footer", day(r.created_at), r.ip_country].map(cell).join(","))].join("\r\n");
    return new Response("﻿" + csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="house-of-qi-email-signups-${day(Date.now()).slice(0, 10)}.csv"`, "Cache-Control": "no-store" } });
  }
  return json({
    count: rows.length,
    footer: rows.filter((r) => r.source === "footer").length,
    checkout: rows.filter((r) => r.source === "checkout").length,
    mailchimp: hasMailchimp(env), waiting: rows.filter((r) => !r.mc_at).length,
    recent: rows.slice(0, 30).map((r) => ({ email: r.email, name: r.name, source: r.source, at: day(r.created_at), mc: !!r.mc_at })),
  });
}

export async function onRequestPost({ request, env }) {
  if (!(await isAdmin(request, env))) return json({ error: "Please log in." }, 401);
  if (!hasDB(env)) return json({ error: "No database" }, 503);
  if (!hasMailchimp(env)) return json({ error: "Mailchimp isn't connected yet. Add the MAILCHIMP_API_KEY secret in Cloudflare first." }, 400);
  try { return json(await pushPending(env, await db(env), 25)); } catch (e) { return json({ error: e.message }, 500); }
}
