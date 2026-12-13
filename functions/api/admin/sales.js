/**
 * GET /api/admin/sales?month=2026-11   (login required)
 * Monthly sales report (Malaysia time):
 *   online  — paid website orders from Stripe (orders, pre-order deposits, pre-order balances), with refunds
 *   offline — sales recorded in Stock → Sold offline
 * Test / removed orders (hidden from Orders) are left out.
 * POST /api/admin/sales { action: "renameChannel", from, to }  changes "Sold through" on offline sales and their invoices
 */
import { isAdmin } from "../../_lib/auth.js";
import { db, hasDB, getSetting, itemName, itemDetails } from "../../_lib/db.js";
import { stripe, stripeKeys, toOrder, json } from "../../_lib/stripe.js";

const KL = 8 * 3600 * 1000;
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

export async function onRequestGet({ request, env }) {
  if (!(await isAdmin(request, env))) return json({ error: "Please log in." }, 401);
  const m = (new URL(request.url).searchParams.get("month") || "").match(/^(\d{4})-(\d{2})$/);
  if (!m) return json({ error: "Choose a month." }, 400);
  const y = +m[1], mo = +m[2];
  if (mo < 1 || mo > 12) return json({ error: "Choose a month." }, 400);
  const from = Date.UTC(y, mo - 1, 1) - KL, to = Date.UTC(y, mo, 1) - KL; // month in Malaysia time

  const D = hasDB(env) ? await db(env) : null;

  /* ---------- online (Stripe) ---------- */
  const online = [];
  let onlineError = "";
  if (env.STRIPE_SECRET_KEY) {
    let hiddenBefore = 0, hidden = new Set();
    if (D) {
      hiddenBefore = Number(await getSetting(D, "orders_hidden_before")) || 0;
      try { const v = JSON.parse((await getSetting(D, "orders_hidden_ids")) || "[]"); if (Array.isArray(v)) hidden = new Set(v); } catch {}
    }
    try {
     for (const key of stripeKeys(env)) { // House of Qi's own account and the earlier shared one
      let after = "";
      for (let page = 0; page < 30; page++) {
        const p = new URLSearchParams({ limit: "100", status: "complete" });
        p.set("created[gte]", String(Math.floor(from / 1000)));
        p.set("created[lt]", String(Math.floor(to / 1000)));
        p.append("expand[]", "data.line_items");
        p.append("expand[]", "data.payment_intent.latest_charge");
        if (after) p.set("starting_after", after);
        const list = await stripe(env, "checkout/sessions", { params: p, key });
        for (const s of list.data) {
          const md = s.metadata || {};
          if (s.payment_status !== "paid") continue;
          if (!md.order_no && !md.hq_balance) continue; // not a House of Qi shop payment
          if (s.created <= hiddenBefore) continue;
          if (hidden.has(s.id) || (md.parent_session && hidden.has(md.parent_session))) continue; // removed test orders (and their balance)
          const ch = s.payment_intent && typeof s.payment_intent === "object" ? s.payment_intent.latest_charge : null;
          const refunded = ch && typeof ch === "object" ? (ch.amount_refunded || 0) / 100 : 0;
          const c = s.customer_details || {};
          if (md.hq_balance) {
            online.push({ date: s.created * 1000, orderNo: md.hq_balance, type: "Pre-order balance", customer: c.name || "", email: c.email || "",
              items: "Balance (remaining 50% + delivery)", pieces: 0, subtotal: r2((s.amount_subtotal || 0) / 100), discount: 0, delivery: 0,
              total: r2((s.amount_total || 0) / 100), refunded: r2(refunded) });
            continue;
          }
          const o = toOrder(s, { full: true });
          online.push({
            date: s.created * 1000, orderNo: o.orderNo, type: o.preorder ? "Pre-order deposit" : "Order", customer: o.name || "", email: o.email || "",
            items: o.items.map((it) => `${it.qty}× ${String(it.name).replace(/ · Pre-order 50% deposit$/, "")}`).join(", "),
            pieces: o.items.reduce((a, it) => a + (it.qty || 0), 0),
            listSubtotal: r2(o.saleOff ? o.listSubtotal : o.subtotal), saleOff: r2(o.saleOff || 0), saleName: o.saleName || "",
            subtotal: r2(o.subtotal), discount: r2(o.discount), delivery: r2(o.shipping), total: r2(o.total), refunded: r2(refunded),
            code: o.coupon || "", delivery_to: o.delivery || "",
          });
        }
        if (!list.has_more || !list.data.length) break;
        after = list.data[list.data.length - 1].id;
      }
     }
    } catch (e) {
      console.error("sales online", e.message);
      onlineError = "Couldn't load website orders from Stripe.";
    }
  }
  online.sort((a, b) => a.date - b.date);

  /* ---------- offline (Stock → Sold offline) ---------- */
  let offline = [];
  if (D) {
    const { results } = await D.prepare(
      `SELECT m.id, m.item_id, m.qty, m.unit_price, m.unit_cost, m.channel, m.note, m.invoice, m.created_at, i.stone, i.type, i.variant, i.size_mm,
              af.name AS seller, af.code AS seller_code, sa.commission AS comm
       FROM movements m LEFT JOIN items i ON i.id = m.item_id
       LEFT JOIN aff_sales sa ON sa.ref = 'mv-' || m.id LEFT JOIN affiliates af ON af.id = sa.aff_id
       WHERE m.kind = 'sale' AND m.ref NOT LIKE 'cs_%' AND m.ref NOT LIKE 'on-%' AND m.created_at >= ? AND m.created_at < ? ORDER BY m.created_at`
    ).bind(from, to).all();
    offline = results.map((r) => {
      const qty = -r.qty, price = r2(r.unit_price), cost = r2(r.unit_cost);
      return {
        date: r.created_at, invoice: r.invoice || "", itemId: r.item_id, item: r.stone ? itemName(r) : r.item_id, details: r.stone ? itemDetails(r) : "",
        qty, price, amount: r2(qty * price), cost, profit: r2(qty * (price - cost)),
        seller: r.seller ? `${r.seller} (${r.seller_code})` : "", commission: r2(r.comm || 0), profitAfter: r2(qty * (price - cost) - (r.comm || 0)), channel: r.channel || "Offline", note: r.note || "",
      };
    });
  }

  /* ---------- seller (affiliate) commission ---------- */
  let commission = [];
  if (D) {
    try {
      const { results } = await D.prepare(
        `SELECT s.ref, s.order_no, s.channel, s.detail, s.pieces, s.amount, s.commission, s.paid_at, s.created_at,
                a.name, a.code, a.comm_kind, a.comm_value, m.invoice, m.item_id
         FROM aff_sales s JOIN affiliates a ON a.id = s.aff_id
         LEFT JOIN movements m ON s.ref LIKE 'mv-%' AND m.id = CAST(SUBSTR(s.ref, 4) AS INTEGER)
         WHERE s.created_at >= ? AND s.created_at < ? ORDER BY a.name, s.created_at`
      ).bind(from, to).all();
      commission = results.map((r) => ({
        date: r.created_at, seller: r.name, code: r.code,
        rate: r.comm_kind === "percent" ? `${+r.comm_value}%` : `RM${(+r.comm_value).toFixed(2)} each`,
        where: r.ref.startsWith("mv-") ? "Offline" : "Website", ref: r.invoice || r.order_no || "", itemId: r.item_id || "",
        detail: r.detail || "", pieces: r.pieces || 0, amount: r2(r.amount), commission: r2(r.commission), paid: r.paid_at ? "Paid" : "Not paid yet",
      }));
    } catch (e) { console.error("sales commission", e.message); }
  }

  const sum = (a, k) => r2(a.reduce((t, x) => t + (x[k] || 0), 0));
  const on = { count: online.filter((x) => x.type !== "Pre-order balance").length, pieces: sum(online, "pieces"), gross: sum(online, "total"), refunded: sum(online, "refunded") };
  on.net = r2(on.gross - on.refunded);
  const off = { count: offline.length, pieces: sum(offline, "qty"), gross: sum(offline, "amount"), refunded: 0, net: sum(offline, "amount"), profit: sum(offline, "profit") };
  off.commission = sum(commission.filter((c) => c.where === "Offline"), "commission");
  off.profitAfter = r2(off.profit - off.commission);
  const commTotal = sum(commission, "commission");
  return json({
    month: `${m[1]}-${m[2]}`, online, offline, commission, onlineError,
    summary: { online: on, offline: off, commissionTotal: commTotal, total: { count: on.count + off.count, pieces: on.pieces + off.pieces, gross: r2(on.gross + off.gross), refunded: on.refunded, net: r2(on.net + off.net) } },
  });
}

export async function onRequestPost({ request, env }) {
  if (!(await isAdmin(request, env))) return json({ error: "Please log in." }, 401);
  if (!hasDB(env)) return json({ error: "The database isn't connected yet." }, 503);
  const b = await request.json().catch(() => ({}));
  if (b.action === "invoiceChannel") {
    // change "Sold through" on chosen invoices only (and their sales)
    const to = String(b.to || "").trim().slice(0, 40);
    const nums = (Array.isArray(b.numbers) ? b.numbers : []).map(String).filter((n) => /^HQ-\d{5}$/.test(n)).slice(0, 50);
    if (!to || !nums.length) return json({ error: "Say which invoices, and the new label." }, 400);
    const D = await db(env);
    let sales = 0, invoices = 0;
    for (const n of nums) {
      const r = await D.prepare("SELECT seq, data FROM invoices WHERE number = ?").bind(n).first();
      if (!r) continue;
      let d; try { d = JSON.parse(r.data); } catch { continue; }
      d.channel = to;
      await D.prepare("UPDATE invoices SET data = ? WHERE seq = ?").bind(JSON.stringify(d), r.seq).run();
      invoices++;
      const mv = await D.prepare("UPDATE movements SET channel = ? WHERE kind = 'sale' AND invoice = ?").bind(to, n).run();
      sales += mv.meta?.changes || 0;
    }
    return json({ ok: true, invoices, sales });
  }
  if (b.action !== "renameChannel") return json({ error: "Unknown action." }, 400);
  const from = String(b.from || "").trim().slice(0, 40), to = String(b.to || "").trim().slice(0, 40);
  if (!from || !to) return json({ error: "Say which channel to change, and to what." }, 400);
  const D = await db(env);
  const mv = await D.prepare("UPDATE movements SET channel = ? WHERE kind = 'sale' AND ref NOT LIKE 'cs_%' AND channel = ?").bind(to, from).run();
  await D.prepare("UPDATE aff_sales SET channel = ? WHERE channel = ? AND ref NOT LIKE 'cs_%'").bind(to, from).run();
  const { results } = await D.prepare("SELECT seq, data FROM invoices").all();
  let inv = 0;
  for (const r of results) {
    let d; try { d = JSON.parse(r.data); } catch { continue; }
    if (d && d.channel === from) { d.channel = to; await D.prepare("UPDATE invoices SET data = ? WHERE seq = ?").bind(JSON.stringify(d), r.seq).run(); inv++; }
  }
  return json({ ok: true, sales: mv.meta?.changes || 0, invoices: inv });
}
