/**
 * Sends website email sign-ups to Mailchimp (audience "Soleil Trinity By Jessie Lee").
 * Needs the Cloudflare secret MAILCHIMP_API_KEY (format "xxxxxxxx-us7"), added by the owner.
 * Optional MAILCHIMP_LIST_ID; otherwise the account's first (only) audience is used and remembered in settings.
 * New people are added as subscribed; people who unsubscribed earlier stay unsubscribed (status_if_new only).
 * Tags: "Website sign-up" (footer) or "Checkout opt-in" (checkout tick box).
 */
import { getSetting, setSetting } from "./db.js";

export const hasMailchimp = (env) => /^[0-9a-f]{20,}-[a-z]+\d+$/i.test(String(env.MAILCHIMP_API_KEY || "").trim());
export const TAG = { footer: "Website sign-up", checkout: "Checkout opt-in" };

async function mc(env, path, opts = {}) {
  const key = String(env.MAILCHIMP_API_KEY).trim(), dc = key.split("-").pop();
  const r = await fetch(`https://${dc}.api.mailchimp.com/3.0${path}`, {
    method: opts.method || "GET",
    headers: { Authorization: "Basic " + btoa("hq:" + key), "Content-Type": "application/json" },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Mailchimp ${r.status}: ${d.detail || d.title || "error"}`);
  return d;
}

async function target(env, D) {
  let t = {}; try { t = JSON.parse((await getSetting(D, "mailchimp_target")) || "{}"); } catch {}
  if (t.list && (!env.MAILCHIMP_LIST_ID || t.list === env.MAILCHIMP_LIST_ID)) return t;
  const list = env.MAILCHIMP_LIST_ID || ((await mc(env, "/lists?count=1&fields=lists.id,lists.name")).lists || [])[0]?.id;
  if (!list) throw new Error("No Mailchimp audience found");
  // the "Full Name" field (merge tag *|MERGE6|* in the emails)
  const f = ((await mc(env, `/lists/${list}/merge-fields?count=50&fields=merge_fields.tag,merge_fields.name,merge_fields.merge_id`)).merge_fields || []);
  const full = f.find((x) => x.merge_id === 6) || f.find((x) => /full\s*name/i.test(x.name));
  t = { list, name: full ? full.tag : "" };
  await setSetting(D, "mailchimp_target", JSON.stringify(t));
  return t;
}

async function md5(s) {
  const h = await crypto.subtle.digest("MD5", new TextEncoder().encode(s));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Adds or updates one person and tags them. Records mc_at on success. */
export async function pushSubscriber(env, D, { email, name = "", source = "footer" }) {
  if (!hasMailchimp(env)) return false;
  const em = String(email).trim().toLowerCase(), t = await target(env, D), id = await md5(em);
  const body = { email_address: em, status_if_new: "subscribed" };
  if (name && t.name) body.merge_fields = { [t.name]: String(name).slice(0, 120) };
  await mc(env, `/lists/${t.list}/members/${id}?skip_merge_validation=true`, { method: "PUT", body });
  await mc(env, `/lists/${t.list}/members/${id}/tags`, { method: "POST", body: { tags: [{ name: TAG[source] || TAG.footer, status: "active" }] } });
  await D.prepare("UPDATE subscribers SET mc_at = ? WHERE email = ?").bind(Date.now(), em).run();
  return true;
}

/** Sends everyone not yet in Mailchimp (up to n per call). */
export async function pushPending(env, D, n = 25) {
  const rows = (await D.prepare("SELECT email, name, source FROM subscribers WHERE mc_at = 0 ORDER BY created_at LIMIT ?").bind(n).all()).results || [];
  let ok = 0, err = "";
  for (const r of rows) { try { if (await pushSubscriber(env, D, r)) ok++; } catch (e) { err = e.message; } }
  const left = (await D.prepare("SELECT COUNT(*) AS n FROM subscribers WHERE mc_at = 0").first()).n;
  return { sent: ok, left, error: err || undefined };
}
