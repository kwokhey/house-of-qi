/**
 * GET  /api/admin/orders?after=cs_...   (login required)
 *   Lists paid orders from Stripe, newest first, 30 at a time.
 * POST /api/admin/orders { action: "hide", id: "cs_..." }  removes one order from the admin lists
 *   (e.g. an owner's test or a refunded order). Stripe keeps the payment record; nothing else changes.
 *   { action: "unhide", id } brings it back.
 * POST /api/admin/orders { action: "clearTest" }   (test mode only)
 *   Hides every test order placed so far and takes its sales off the stock records.
 *   A piece goes back into stock unless a stock import has reset that item's count since.
 */
import { isAdmin } from "../../_lib/auth.js";
import { db, hasDB, getSetting, setSetting } from "../../_lib/db.js";
import { stripe, toOrder, json } from "../../_lib/stripe.js";
import { syncSales } from "../../_lib/inventory.js";

export async function onRequestGet({ request, env }) {
  if (!(await isAdmin(request, env))) return json({ error: "Please log in." }, 401);
  if (!env.STRIPE_SECRET_KEY) return json({ error: "Stripe is not connected." }, 503);

  const after = new URL(request.url).searchParams.get("after") || "";
  const p = new URLSearchParams({ limit: "30", status: "complete" });
  p.append("expand[]", "data.line_items");
  p.append("expand[]", "data.payment_intent.latest_charge");
  if (/^cs_(test|live)_[A-Za-z0-9]+$/.test(after)) p.set("starting_after", after);

  if (!after) { try { await syncSales(env); } catch (e) { console.error("sync", e.message); } } // only on the first page (keeps "Load older" quick)
  const hiddenBefore = hasDB(env) ? Number(await getSetting(await db(env), "orders_hidden_before")) || 0 : 0;
  const hiddenIds = new Set(hasDB(env) ? await hiddenList(env) : []);
  try {
    const list = await stripe(env, "checkout/sessions", { params: p });
    const keep = (s) => (s.metadata || {}).order_no && s.created > hiddenBefore && !hiddenIds.has(s.id);
    const orders = list.data
      .filter(keep) // only House of Qi shop orders, not cleared tests or removed orders
      .map((s) => toOrder(s, { full: true }));
    // House of Qi moved to its own Stripe account on 25 Nov 2026. Orders before that stay in the earlier
    // shared account and no new ones arrive there, so they're all shown on the first page.
    if (!after && env.STRIPE_OLD_SECRET_KEY && env.STRIPE_OLD_SECRET_KEY !== env.STRIPE_SECRET_KEY) {
      try {
        let cur = "";
        for (let page = 0; page < 5; page++) {
          const q = new URLSearchParams(p); q.set("limit", "100");
          if (hiddenBefore) q.set("created[gt]", String(hiddenBefore));
          if (cur) q.set("starting_after", cur);
          const old = await stripe(env, "checkout/sessions", { params: q, key: env.STRIPE_OLD_SECRET_KEY });
          orders.push(...old.data.filter(keep).map((s) => toOrder(s, { full: true })));
          if (!old.has_more || !old.data.length) break;
          cur = old.data[old.data.length - 1].id;
        }
        orders.sort((a, b) => b.created - a.created);
      } catch (e) { console.error("orders (earlier account)", e.message); }
    }
    // early pre-orders (before 24 Nov) didn't save the piece's ID: find it by name, preferring pre-order pieces
    if (hasDB(env) && orders.some((o) => o.items.some((it) => !it.id))) {
      try {
        const D = await db(env), cache = {};
        for (const o of orders) for (const it of o.items) {
          if (it.id) continue;
          const name = String(it.name || "").replace(/ · Pre-order 50% deposit$/, "").trim();
          if (!(name in cache)) {
            const r = await D.prepare("SELECT id FROM items WHERE TRIM(stone || ' ' || type) = ? ORDER BY preorder DESC LIMIT 1").bind(name).first();
            cache[name] = r ? r.id : "";
          }
          if (cache[name]) it.id = cache[name];
        }
      } catch (e) { console.error("order item ids", e.message); }
    }
    const last = list.data[list.data.length - 1];
    return json({ orders, more: list.has_more, next: last ? last.id : null, mode: env.STRIPE_SECRET_KEY.includes("_test_") ? "test" : "live" });
  } catch (e) {
    console.error("orders", e.message);
    return json({ error: "Couldn't load orders from Stripe. Please refresh." }, 502);
  }
}

export async function onRequestPost({ request, env }) {
  if (!(await isAdmin(request, env))) return json({ error: "Please log in." }, 401);
  const b = await request.json().catch(() => ({}));
  if (b.action === "cancelPre" || b.action === "uncancelPre") {
    // pre-order cancelled by the shop (customer didn't pay the balance): deposit kept, balance link stops working
    const id = String(b.id || "");
    if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(id)) return json({ error: "Unknown order." }, 400);
    let s;
    try { s = await stripe(env, `checkout/sessions/${id}`); } catch { return json({ error: "Couldn't find that order in Stripe." }, 404); }
    if ((s.metadata || {}).preorder !== "1" || !s.payment_intent) return json({ error: "Only pre-orders can be cancelled here." }, 400);
    const u = new URLSearchParams();
    u.append("metadata[preorder_cancelled_at]", b.action === "cancelPre" ? String(Math.floor(Date.now() / 1000)) : "");
    try { await stripe(env, `payment_intents/${s.payment_intent}`, { method: "POST", params: u }); } catch (e) { return json({ error: "Couldn't save it in Stripe. Please try again." }, 502); }
    return json({ ok: true });
  }
  if (b.action === "hide" || b.action === "unhide") {
    if (!hasDB(env)) return json({ error: "The database isn't connected yet." }, 503);
    const id = String(b.id || "");
    if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(id)) return json({ error: "Unknown order." }, 400);
    const list = new Set(await hiddenList(env));
    if (b.action === "hide") list.add(id); else list.delete(id);
    await setSetting(await db(env), "orders_hidden_ids", JSON.stringify([...list].slice(-500)));
    return json({ ok: true });
  }
  if (b.action !== "clearTest") return json({ error: "Unknown action." }, 400);
  if (!env.STRIPE_SECRET_KEY || !env.STRIPE_SECRET_KEY.includes("_test_")) return json({ error: "Only test orders can be cleared, and the shop is taking real payments." }, 400);
  if (!hasDB(env)) return json({ error: "The stock database isn't connected yet." }, 503);
  try { await syncSales(env, { force: true }); } catch (e) { console.error("sync", e.message); }
  const D = await db(env);
  const now = Date.now();
  const { results } = await D.prepare("SELECT id, item_id, qty, created_at FROM movements WHERE kind = 'sale' AND ref LIKE 'cs_test_%'").all();
  let restocked = 0, kept = 0;
  for (const m of results) {
    const reset = await D.prepare("SELECT 1 FROM movements WHERE item_id = ? AND kind = 'adjust' AND note = 'Imported count' AND created_at > ? LIMIT 1").bind(m.item_id, m.created_at).first();
    if (reset) kept++;
    else { await D.prepare("UPDATE items SET stock = stock - ?, updated_at = ? WHERE id = ?").bind(m.qty, now, m.item_id).run(); restocked++; } // qty is negative for a sale
    await D.prepare("DELETE FROM movements WHERE id = ?").bind(m.id).run();
  }
  await D.prepare("DELETE FROM coupon_uses WHERE ref LIKE 'cs_test_%'").run();
  await D.prepare("DELETE FROM aff_sales WHERE ref LIKE 'cs_test_%'").run();
  await setSetting(D, "orders_hidden_before", Math.floor(now / 1000));
  return json({ ok: true, cleared: results.length, restocked, kept });
}

async function hiddenList(env) {
  try { const v = JSON.parse((await getSetting(await db(env), "orders_hidden_ids")) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; }
}
