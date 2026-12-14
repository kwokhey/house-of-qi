/** GET /api/fx: the visitor's country and its currency rate against RM (display only). Malaysia → { currency: "MYR" }. */
import { db, hasDB } from "../_lib/db.js";
import { rates, COUNTRY_CUR } from "../_lib/fx.js";

export async function onRequestGet({ request, env }) {
  const test = new URL(request.url).searchParams.get("cc"); // ?cc=SG to preview another country
  const country = String((test && /^[A-Za-z]{2}$/.test(test) ? test : (request.cf && request.cf.country)) || "").toUpperCase();
  const cur = COUNTRY_CUR[country] || (country === "MY" || !country ? "MYR" : "USD");
  let rate = null;
  if (cur !== "MYR" && hasDB(env)) { try { const r = await rates(await db(env)); rate = r && r[cur] ? r[cur] : null; } catch {} }
  const body = rate ? { country, currency: cur, rate } : { country, currency: "MYR" };
  return new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json", "Cache-Control": "private, no-store", Vary: "*" } });
}
