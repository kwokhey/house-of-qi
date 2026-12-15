/**
 * Footer email sign-up ("Get crystal tips, new arrivals and members-only offers").
 * POST JSON {email, hp} from the shop, or a plain HTML form (email, hp) from the guide/policy pages.
 * Saves to the D1 table "subscribers" (source "footer") and, when MAILCHIMP_API_KEY is set, adds the person to Mailchimp.
 * Rate limited by functions/_lib/guard.js (general /api/ POST rule).
 */
import { db, hasDB } from "../_lib/db.js";
import { hasMailchimp, pushSubscriber } from "../_lib/mailchimp.js";

const OK = /^[^@\s<>"']+@[^@\s<>"']+\.[a-z]{2,}$/i;
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

export async function onRequestPost({ request, env, waitUntil }) {
  const isForm = /form/.test(request.headers.get("Content-Type") || "");
  let email = "", hp = "";
  try {
    if (isForm) { const f = await request.formData(); email = String(f.get("email") || ""); hp = String(f.get("hp") || ""); }
    else { const b = await request.json(); email = String(b?.email || ""); hp = String(b?.hp || ""); }
  } catch { return json({ error: "Invalid request." }, 400); }
  email = email.trim().toLowerCase().slice(0, 200);
  const back = (q) => {
    const url = new URL(request.url); let to = "/";
    try { const r = new URL(request.headers.get("Referer") || ""); if (r.origin === url.origin) to = r.pathname; } catch {}
    return Response.redirect(`${url.origin}${to}?${q}#signup`, 303);
  };
  if (hp) return isForm ? back("subscribed=1") : json({ ok: true }); // bots fill the hidden field
  if (!OK.test(email)) return isForm ? back("subscribed=0") : json({ error: "Please enter a valid email address." }, 400);
  if (!hasDB(env)) return json({ error: "Sign-up isn't available right now. Please try again later." }, 503);
  try {
    const D = await db(env);
    await D.prepare("INSERT INTO subscribers (email, name, source, created_at, ip_country) VALUES (?, '', 'footer', ?, ?) ON CONFLICT(email) DO NOTHING")
      .bind(email, Date.now(), String(request.cf?.country || "")).run();
    // straight into Mailchimp (tag "Website sign-up") when the owner has added MAILCHIMP_API_KEY
    if (hasMailchimp(env)) { const p = pushSubscriber(env, D, { email, source: "footer" }).catch((e) => console.error("mailchimp", e.message)); if (waitUntil) waitUntil(p); else await p; }
  } catch (e) { console.error("subscribe", e.message); return isForm ? back("subscribed=0") : json({ error: "Something went wrong. Please try again." }, 500); }
  return isForm ? back("subscribed=1") : json({ ok: true });
}
