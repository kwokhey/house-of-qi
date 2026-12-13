/**
 * Change stock (login required).
 *   POST /api/admin/movement
 *     { itemId, kind: "sale" | "restock" | "adjust", qty, price?, cost?, channel?, note?, aff? }
 *     aff     → id of the friend (affiliate) who made an offline sale; they get its commission
 *     sale    → offline sale (Instagram, WhatsApp, bazaar…): stock goes down by qty
 *     restock → new stock arrived: stock goes up by qty (cost updates the item's cost)
 *     adjust  → set the counted stock to qty (e.g. after a stock take)
 *   GET  /api/admin/movement?id=ITEM  → history for one item
 *   DELETE /api/admin/movement?mid=N  → undo an offline sale, restock or adjustment (or a "Sold online" / exchange entry)
 *   POST { action: "online", itemId, qty, price?, orderNo?, note? }   → "Sold online": a website order's piece taken out of stock by hand
 *   POST { action: "exchange", mid, toItem, price? } → website sale: the customer changed to another piece
 *   POST { action: "return", mid }                   → website sale: the piece came back, stock goes up again
 *   Manual online entries use ref "on-…" so the monthly report doesn't count them as offline sales
 *   (the money is already in the Online sheet from Stripe). The original website line is kept with qty 0,
 *   so the Stripe sync never records it again.
 */
import { liveSales, saleCovers } from "../../_lib/promo.js";
import { isAdmin } from "../../_lib/auth.js";
import { db, hasDB, itemName, itemDetails } from "../../_lib/db.js";
import { creditSale } from "../../_lib/affiliates.js";
import { json } from "../../_lib/stripe.js";
import { billTo, createInvoice, addToInvoice, dropFromInvoice } from "../../_lib/invoice.js";

async function guard(request, env) {
  if (!(await isAdmin(request, env))) return json({ error: "Please log in." }, 401);
  if (!hasDB(env)) return json({ error: "The stock database isn't connected yet." }, 503);
  return null;
}

export async function onRequestPost({ request, env }) {
  const g = await guard(request, env); if (g) return g;
  const D = await db(env);
  let b = {};
  try { b = await request.json(); } catch {}
  if (b.action === "online" || b.action === "exchange" || b.action === "return") return onlineAction(D, b);
  const item = await D.prepare("SELECT * FROM items WHERE id = ?").bind(String(b.itemId || "")).first();
  if (!item) return json({ error: "Item not found." }, 404);
  const qty = Math.floor(Number(b.qty));
  const now = Date.now();
  const channel = String(b.channel || "").slice(0, 40);
  const note = String(b.note || "").trim().slice(0, 200);

  if (b.kind === "sale") {
    if (!(qty >= 1)) return json({ error: "Enter how many were sold." }, 400);
    if (qty > item.stock) return json({ error: `Only ${item.stock} in stock. Use Adjust if the count is wrong.` }, 400);
    const price = Number.isFinite(Number(b.price)) && b.price !== "" ? Number(b.price) : item.price;
    const aff = b.aff ? await D.prepare("SELECT * FROM affiliates WHERE id = ?").bind(Number(b.aff)).first() : null;
    if (b.aff && !aff) return json({ error: "That seller wasn't found. Please pick again." }, 400);
    let discLabel = aff && aff.disc_pct > 0 ? `${aff.code} ${+aff.disc_pct}% off` : "Discount";
    if (discLabel === "Discount" && price < item.price) {
      // a shop sale running now (e.g. Christmas Sale) that covers this piece names the discount on the invoice
      const s = (await liveSales(D)).filter((x) => saleCovers(x, { id: item.id, collection: item.collection, stone: item.stone, price: item.price })).sort((a, b) => b.percent - a.percent)[0];
      if (s) discLabel = `${s.name} ${+s.percent}% off`;
    }
    const res = await D.batch([
      D.prepare("INSERT INTO movements (item_id, kind, qty, unit_price, unit_cost, channel, note, created_at) VALUES (?, 'sale', ?, ?, ?, ?, ?, ?)").bind(item.id, -qty, price, item.cost, channel || "Offline", aff ? [note, `Sold by ${aff.name}`].filter(Boolean).join(" · ").slice(0, 200) : note, now),
      D.prepare("UPDATE items SET stock = stock - ?, updated_at = ? WHERE id = ?").bind(qty, now, item.id),
    ]);
    // invoice: made when "sold to" details were filled in
    const to = billTo(b.to);
    if (b.addTo) {
      const number = await addToInvoice(D, b.addTo, { item, qty, price, movementId: res[0].meta.last_row_id, date: b.saleDate, disc: discLabel });
      if (!number) return json({ ok: true, warning: `Sale recorded, but invoice ${b.addTo} wasn't found, so it wasn't added. Use "Make invoice" in History.` });
      b.__invoice = number;
    } else if (to) {
      const number = await createInvoice(D, { to, date: b.saleDate, terms: b.terms, item, qty, price, movementId: res[0].meta.last_row_id, channel: channel || "Offline", note, disc: discLabel });
      b.__invoice = number;
    }
    if (aff) await creditSale(D, aff, { ref: `mv-${res[0].meta.last_row_id}`, channel: channel || "Offline", detail: `${qty}× ${itemName(item)}${itemDetails(item) ? " · " + itemDetails(item) : ""}`, pieces: qty, amount: price * qty, created_at: now });
  } else if (b.kind === "gift") {
    // given away: stock goes down, kept apart from sales (no revenue), cost is kept for the records
    if (!(qty >= 1)) return json({ error: "Enter how many were given." }, 400);
    if (qty > item.stock) return json({ error: `Only ${item.stock} in stock. Use Adjust if the count is wrong.` }, 400);
    const who = String(b.to_name || "").trim().slice(0, 80);
    await D.batch([
      D.prepare("INSERT INTO movements (item_id, kind, qty, unit_price, unit_cost, channel, note, created_at) VALUES (?, 'gift', ?, 0, ?, 'Gift', ?, ?)").bind(item.id, -qty, item.cost, [who && `To ${who}`, note].filter(Boolean).join(" · ").slice(0, 200), now),
      D.prepare("UPDATE items SET stock = stock - ?, updated_at = ? WHERE id = ?").bind(qty, now, item.id),
    ]);
  } else if (b.kind === "restock") {
    if (!(qty >= 1)) return json({ error: "Enter how many arrived." }, 400);
    const cost = Number.isFinite(Number(b.cost)) && b.cost !== "" ? Number(b.cost) : item.cost;
    await D.batch([
      D.prepare("INSERT INTO movements (item_id, kind, qty, unit_cost, channel, note, created_at) VALUES (?, 'restock', ?, ?, ?, ?, ?)").bind(item.id, qty, cost, channel, note, now),
      D.prepare("UPDATE items SET stock = stock + ?, stock_in = stock_in + ?, cost = ?, updated_at = ? WHERE id = ?").bind(qty, qty, cost, now, item.id),
    ]);
  } else if (b.kind === "adjust") {
    if (!(qty >= 0)) return json({ error: "Enter the number you counted." }, 400);
    const diff = qty - item.stock;
    if (!diff) return json({ ok: true, item });
    await D.batch([
      D.prepare("INSERT INTO movements (item_id, kind, qty, channel, note, created_at) VALUES (?, 'adjust', ?, '', ?, ?)").bind(item.id, diff, note || "Stock count", now),
      D.prepare("UPDATE items SET stock = ?, updated_at = ? WHERE id = ?").bind(qty, now, item.id),
    ]);
  } else {
    return json({ error: "Unknown change." }, 400);
  }
  return json({ ok: true, invoice: b.__invoice || null, item: await D.prepare("SELECT * FROM items WHERE id = ?").bind(item.id).first() });
}

export async function onRequestGet({ request, env }) {
  const g = await guard(request, env); if (g) return g;
  const D = await db(env);
  const id = new URL(request.url).searchParams.get("id") || "";
  const { results } = await D.prepare("SELECT * FROM movements WHERE item_id = ? ORDER BY created_at DESC, id DESC LIMIT 100").bind(id).all();
  return json({ movements: results });
}

export async function onRequestDelete({ request, env }) {
  const g = await guard(request, env); if (g) return g;
  const D = await db(env);
  const mid = Number(new URL(request.url).searchParams.get("mid"));
  const m = await D.prepare("SELECT * FROM movements WHERE id = ?").bind(mid).first();
  if (!m) return json({ error: "Not found." }, 404);
  if (m.kind === "consign" || m.channel === "Consignment") return json({ error: "This is a consignment entry. Undo it from the seller in Marketing → Affiliates." }, 400);
  const now = Date.now();
  if ((m.ref || "").startsWith("on-")) {
    const ex = /^on-ex-(\d+)$/.exec(m.ref), orig = ex ? await D.prepare("SELECT * FROM movements WHERE id = ?").bind(Number(ex[1])).first() : null;
    const ops = [D.prepare("DELETE FROM movements WHERE id = ?").bind(mid), D.prepare("UPDATE items SET stock = stock - ?, updated_at = ? WHERE id = ?").bind(m.qty, now, m.item_id)];
    if (orig) {
      // the exchange is undone: the original website sale counts again
      const q = -m.qty;
      ops.push(D.prepare("UPDATE movements SET qty = ?, note = ? WHERE id = ?").bind(-q, String(orig.note || "").split(" · ")[0], orig.id));
      ops.push(D.prepare("UPDATE items SET stock = stock - ?, updated_at = ? WHERE id = ?").bind(q, now, orig.item_id));
    }
    await D.batch(ops);
    return json({ ok: true });
  }
  if (m.ref) return json({ error: "Website orders can't be undone here. Use Change on the sale to return it to stock or swap it for another piece." }, 400);
  const back = m.kind === "restock" ? "stock = stock - ?, stock_in = stock_in - ?" : "stock = stock - ?";
  const vals = m.kind === "restock" ? [m.qty, m.qty] : [m.qty];
  await D.batch([
    D.prepare("DELETE FROM movements WHERE id = ?").bind(mid),
    D.prepare("DELETE FROM aff_sales WHERE ref = ?").bind(`mv-${mid}`),
    D.prepare(`UPDATE items SET ${back}, updated_at = ? WHERE id = ?`).bind(...vals, now, m.item_id),
  ]);
  if (m.invoice) await dropFromInvoice(D, m.invoice, mid); // its line leaves the invoice (VOID when nothing is left)
  return json({ ok: true });
}

const ord = (v) => String(v || "").trim().toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 30);
const money = (v, d) => (v !== undefined && v !== "" && Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.round(Number(v) * 100) / 100 : d);

async function onlineAction(D, b) {
  const now = Date.now();
  if (b.action === "online") {
    const item = await D.prepare("SELECT * FROM items WHERE id = ?").bind(String(b.itemId || "")).first();
    if (!item) return json({ error: "Item not found." }, 404);
    const qty = Math.floor(Number(b.qty));
    if (!(qty >= 1)) return json({ error: "Enter how many were sold." }, 400);
    if (qty > item.stock) return json({ error: `Only ${item.stock} in stock. Use Adjust count if the count is wrong.` }, 400);
    const no = ord(b.orderNo), note = [no, String(b.note || "").trim().slice(0, 160)].filter(Boolean).join(" · ");
    await D.batch([
      D.prepare("INSERT INTO movements (item_id, kind, qty, unit_price, unit_cost, channel, ref, note, created_at) VALUES (?, 'sale', ?, ?, ?, 'Website', ?, ?, ?)")
        .bind(item.id, -qty, money(b.price, item.price), item.cost, `on-${now}-${Math.random().toString(36).slice(2, 7)}`, note || "Sold online (added by hand)", now),
      D.prepare("UPDATE items SET stock = stock - ?, updated_at = ? WHERE id = ?").bind(qty, now, item.id),
    ]);
    return json({ ok: true });
  }
  const m = await D.prepare("SELECT * FROM movements WHERE id = ?").bind(Number(b.mid)).first();
  if (!m || m.kind !== "sale" || !(m.ref || "").startsWith("cs_")) return json({ error: "Only website sales can be changed here." }, 400);
  const qty = -m.qty;
  if (!(qty >= 1)) return json({ error: "This sale was already changed or returned." }, 400);
  const was = String(m.note || "").split(" · ")[0];
  if (b.action === "return") {
    await D.batch([
      D.prepare("UPDATE movements SET qty = 0, note = ? WHERE id = ?").bind(`${was} · returned to stock (was ${qty} sold)`.slice(0, 200), m.id),
      D.prepare("UPDATE items SET stock = stock + ?, updated_at = ? WHERE id = ?").bind(qty, now, m.item_id),
    ]);
    return json({ ok: true });
  }
  const to = await D.prepare("SELECT * FROM items WHERE id = ?").bind(String(b.toItem || "").trim()).first();
  if (!to) return json({ error: "That item ID wasn't found. Check the ID of the new piece." }, 404);
  if (to.id === m.item_id) return json({ error: "Pick a different piece." }, 400);
  if (to.stock < qty) return json({ error: `${to.id} has only ${to.stock} in stock.` }, 400);
  await D.batch([
    D.prepare("UPDATE movements SET qty = 0, note = ? WHERE id = ?").bind(`${was} · exchanged for ${to.id} (was ${qty} sold)`.slice(0, 200), m.id),
    D.prepare("UPDATE items SET stock = stock + ?, updated_at = ? WHERE id = ?").bind(qty, now, m.item_id),
    D.prepare("INSERT INTO movements (item_id, kind, qty, unit_price, unit_cost, channel, ref, note, created_at) VALUES (?, 'sale', ?, ?, ?, 'Website', ?, ?, ?)")
      .bind(to.id, -qty, money(b.price, m.unit_price), to.cost, `on-ex-${m.id}`, `${was ? was + " · " : ""}exchanged from ${m.item_id}`.slice(0, 200), now),
    D.prepare("UPDATE items SET stock = stock - ?, updated_at = ? WHERE id = ?").bind(qty, now, to.id),
  ]);
  return json({ ok: true });
}
