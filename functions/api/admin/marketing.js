/**
 * Marketing (login required): coupon codes, sales and the shop announcement bar.
 *   GET    /api/admin/marketing                       → everything, with code usage
 *   POST   /api/admin/marketing  { type: "coupon", code, kind, value, min_spend, starts, ends, max_uses, exclude_sale, active, note }
 *                                { type: "sale", id?, name, percent, scope, targets, starts, ends, active }
 *                                { type: "announce", text, link, active, starts, ends }
 *                                { type: "banner", title, text, cta } · { type: "bannerAdd", data } · { type: "bannerDel", k } · { type: "bannerMove", k, d }  (home page banner)
 *                                { type: "collection", id?, name, zh, blurb, scope, targets, max_price, cover, sort, active }
 *   DELETE /api/admin/marketing?type=coupon&code=QI10 | ?type=sale&id=3 | ?type=collection&id=2
 * Dates are "YYYY-MM-DD" in Malaysia time; a sale/code runs from the start of the first day to the end of the last.
 */
import { realImage, b64 } from "../../_lib/upload.js";
import { isAdmin } from "../../_lib/auth.js";
import { db, hasDB, getSetting, setSetting } from "../../_lib/db.js";
import { syncSales } from "../../_lib/inventory.js";
import { cleanCode } from "../../_lib/promo.js";
import { bannerPhotos } from "../../_lib/catalog.js";
import { getTheme, setTheme, XMAS } from "../../_lib/season.js";
import { photoStmt } from "../../_lib/photos.js";
import { json } from "../../_lib/stripe.js";

const MYT = 8 * 3600 * 1000;
const dayStart = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d || "") ? Date.parse(d + "T00:00:00Z") - MYT : 0);
const dayEnd = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d || "") ? Date.parse(d + "T23:59:59Z") - MYT : 0);
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const str = (v, max = 200) => String(v ?? "").trim().slice(0, max);

async function guard(request, env) {
  if (!(await isAdmin(request, env))) return json({ error: "Please log in." }, 401);
  if (!hasDB(env)) return json({ error: "The stock database isn't connected yet.", setup: true }, 503);
  return null;
}

export async function onRequestGet({ request, env }) {
  const g = await guard(request, env); if (g) return g;
  const D = await db(env);
  if (new URL(request.url).searchParams.get("colls")) { // light list for the Stock editor
    const { results } = await D.prepare("SELECT id, name, zh, scope, targets, max_price, extra, active FROM collections ORDER BY sort, id").all();
    return json({ collections: results.map((r) => ({ ...r, targets: JSON.parse(r.targets || "[]"), extra: JSON.parse(r.extra || "[]") })) });
  }
  try { await syncSales(env); } catch (e) { console.error("sync", e.message); }
  const { results: coupons } = await D.prepare(`
    SELECT c.*, COUNT(u.ref) AS uses, COALESCE(SUM(u.discount), 0) AS given, COALESCE(SUM(u.total), 0) AS revenue, MAX(u.created_at) AS last_used
    FROM coupons c LEFT JOIN coupon_uses u ON u.code = c.code GROUP BY c.code ORDER BY c.active DESC, c.created_at DESC`).all();
  const { results: sales } = await D.prepare("SELECT * FROM sales ORDER BY active DESC, created_at DESC").all();
  const { results: stones } = await D.prepare("SELECT stone, COUNT(*) AS n FROM items WHERE published = 1 GROUP BY stone ORDER BY stone").all();
  const { results: items } = await D.prepare("SELECT id, stone, type, variant, size_mm, price, stock, collection, image_v FROM items WHERE published = 1 AND (stock > 0 OR preorder = 1) ORDER BY sort, id").all();
  const { results: collections } = await D.prepare("SELECT * FROM collections ORDER BY sort, id").all();
  let announce = null, banner = null;
  try { announce = JSON.parse((await getSetting(D, "announce")) || "null"); } catch {}
  let preSeason = null;
  try { preSeason = JSON.parse((await getSetting(D, "preorder_season")) || "null"); } catch {}
  const { results: preItems } = await D.prepare("SELECT id, stone, type, variant, size_mm, price, preorder_sizes, published FROM items WHERE preorder = 1 ORDER BY sort, id").all();
  let sgCollect = null;
  try { sgCollect = JSON.parse((await getSetting(D, "sg_collect")) || "null"); } catch {}
  try { banner = JSON.parse((await getSetting(D, "banner")) || "null"); } catch {}
  banner = { ...(banner || {}), photos: bannerPhotos(banner) };
  const t = (r) => ({ ...r, targets: JSON.parse(r.targets || "[]"), ...(r.extra !== undefined ? { extra: JSON.parse(r.extra || "[]") } : {}) });
  // seller (affiliate) codes count too: their sales and the customer discount they gave (website + offline)
  let sellers = { active: 0, total: 0, uses: 0, revenue: 0, given: 0 };
  try {
    const af = await D.prepare("SELECT COUNT(*) AS total, COALESCE(SUM(active), 0) AS active FROM affiliates").first();
    const rows = (await D.prepare("SELECT s.ref, s.amount, a.disc_pct FROM aff_sales s JOIN affiliates a ON a.id = s.aff_id").all()).results;
    const off = (await D.prepare(`SELECT m.id, -m.qty AS qty, m.unit_price, i.price FROM movements m JOIN items i ON i.id = m.item_id
      WHERE m.id IN (SELECT CAST(SUBSTR(ref, 4) AS INTEGER) FROM aff_sales WHERE ref LIKE 'mv-%')`).all()).results;
    const offDisc = Object.fromEntries(off.map((r) => [String(r.id), Math.max(0, (r.price - r.unit_price) * r.qty)]));
    let given = 0;
    for (const r of rows) {
      if (r.ref.startsWith("mv-") && offDisc[r.ref.slice(3)] !== undefined) given += offDisc[r.ref.slice(3)];
      else if (r.disc_pct > 0 && r.disc_pct < 100) given += (r.amount * r.disc_pct) / (100 - r.disc_pct);
    }
    sellers = { active: af.active || 0, total: af.total || 0, uses: rows.length, revenue: Math.round(rows.reduce((t, r) => t + (r.amount || 0), 0) * 100) / 100, given: Math.round(given * 100) / 100 };
  } catch (e) { console.error("seller stats", e.message); }
  const theme = await getTheme(D);
  return json({ theme: { ...theme, xmas: XMAS }, sellers, coupons, sales: sales.map(t), collections: collections.map(t), stones, items, announce, banner, sgCollect, preSeason, preItems, now: Date.now() });
}

export async function onRequestPost({ request, env }) {
  const g = await guard(request, env); if (g) return g;
  const D = await db(env);
  let b = {};
  try { b = await request.json(); } catch {}
  const now = Date.now();

  if (b.type === "coupon") {
    const code = cleanCode(b.code);
    if (code.length < 3) return json({ error: "The code needs at least 3 letters or numbers (e.g. QI10)." }, 400);
    const kind = ["percent", "amount"].includes(b.kind) ? b.kind : "percent"; // no free-delivery codes
    const value = kind === "freeship" ? 0 : num(b.value);
    if (kind === "percent" && !(value >= 1 && value <= 90)) return json({ error: "Percent off must be between 1 and 90." }, 400);
    if (kind === "amount" && !(value >= 1)) return json({ error: "Enter how many ringgit off." }, 400);
    const starts = dayStart(b.starts), ends = dayEnd(b.ends);
    if (starts && ends && ends < starts) return json({ error: "The end date is before the start date." }, 400);
    const f = [kind, value, Math.max(0, num(b.min_spend)), starts, ends, Math.max(0, Math.floor(num(b.max_uses))), b.exclude_sale ? 1 : 0, b.active === false ? 0 : 1, str(b.note, 120)];
    const orig = cleanCode(b.orig);
    if (orig && orig !== code) {
      const used = await D.prepare("SELECT COUNT(*) AS n FROM coupon_uses WHERE code = ?").bind(orig).first();
      if (used.n) return json({ error: `${orig} has already been used, so it can't be renamed. Make a new code instead.` }, 409);
      await D.prepare("DELETE FROM coupons WHERE code = ?").bind(orig).run();
    }
    if (await D.prepare("SELECT 1 FROM affiliates WHERE code = ?").bind(code).first()) return json({ error: `${code} is a seller's code. Please choose another.` }, 409);
    const exists = await D.prepare("SELECT code FROM coupons WHERE code = ?").bind(code).first();
    if (exists && b.isNew) return json({ error: `${code} already exists.` }, 409);
    if (exists) {
      await D.prepare("UPDATE coupons SET kind=?, value=?, min_spend=?, starts_at=?, ends_at=?, max_uses=?, exclude_sale=?, active=?, note=?, updated_at=? WHERE code=?").bind(...f, now, code).run();
    } else {
      await D.prepare("INSERT INTO coupons (kind, value, min_spend, starts_at, ends_at, max_uses, exclude_sale, active, note, created_at, updated_at, code) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)").bind(...f, now, now, code).run();
    }
    return json({ ok: true, code });
  }

  if (b.type === "sale") {
    const name = str(b.name, 60);
    if (!name) return json({ error: "Give the sale a name, e.g. 11.11 Sale." }, 400);
    const percent = num(b.percent);
    if (!(percent >= 1 && percent <= 90)) return json({ error: "Percent off must be between 1 and 90." }, 400);
    const scope = ["all", "collection", "stones", "items"].includes(b.scope) ? b.scope : "all";
    const targets = scope === "all" ? [] : (Array.isArray(b.targets) ? b.targets : []).map((x) => str(x, 80)).filter(Boolean).slice(0, 200);
    if (scope !== "all" && !targets.length) return json({ error: "Choose what the sale applies to." }, 400);
    const starts = dayStart(b.starts), ends = dayEnd(b.ends);
    if (starts && ends && ends < starts) return json({ error: "The end date is before the start date." }, 400);
    const f = [name, percent, scope, JSON.stringify(targets), starts, ends, b.active === false ? 0 : 1];
    const id = Math.floor(num(b.id));
    if (id) await D.prepare("UPDATE sales SET name=?, percent=?, scope=?, targets=?, starts_at=?, ends_at=?, active=?, updated_at=? WHERE id=?").bind(...f, now, id).run();
    else await D.prepare("INSERT INTO sales (name, percent, scope, targets, starts_at, ends_at, active, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)").bind(...f, now, now).run();
    return json({ ok: true });
  }

  if (b.type === "collection") {
    const name = str(b.name, 50);
    if (!name) return json({ error: "Give the collection a name, e.g. Rare Finds." }, 400);
    // hand-picked only: the admin ticks each piece (here or in the Stock editor). Nothing is added automatically; an empty collection is fine.
    const scope = "items";
    let targets = [...new Set((Array.isArray(b.targets) ? b.targets : []).map((x) => str(x, 80)).filter(Boolean))].slice(0, 300);
    if (targets.length) { // keep only real item IDs
      const { results: have } = await D.prepare(`SELECT id FROM items WHERE id IN (${targets.map(() => "?").join(",")})`).bind(...targets).all();
      const ok = new Set(have.map((r) => r.id)); targets = targets.filter((x) => ok.has(x));
    }
    const f = [name, str(b.zh, 30), str(b.blurb, 160), scope, JSON.stringify(targets), 0, str(b.cover, 40), Math.floor(num(b.sort)), b.active === false ? 0 : 1];
    const id = Math.floor(num(b.id));
    if (id) await D.prepare("UPDATE collections SET name=?, zh=?, blurb=?, scope=?, targets=?, max_price=?, cover=?, sort=?, active=?, extra='[]', updated_at=? WHERE id=?").bind(...f, now, id).run();
    else await D.prepare("INSERT INTO collections (name, zh, blurb, scope, targets, max_price, cover, sort, active, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)").bind(...f, now, now).run();
    return json({ ok: true });
  }

  // put one piece into (or take it out of) a collection, from the Stock editor
  if (b.type === "collMember") {
    const id = Math.floor(num(b.id)), item = str(b.item, 80);
    const c = await D.prepare("SELECT * FROM collections WHERE id = ?").bind(id).first();
    if (!c || !item) return json({ error: "Collection not found." }, 404);
    const field = c.scope === "items" ? "targets" : "extra"; // older rule-based collections keep picks in extra until saved
    let list = []; try { list = JSON.parse(c[field] || "[]"); } catch {}
    list = list.filter((x) => x !== item);
    if (b.on) list.push(item);
    await D.prepare(`UPDATE collections SET ${field} = ?, updated_at = ? WHERE id = ?`).bind(JSON.stringify(list.slice(-300)), now, id).run();
    return json({ ok: true });
  }

  if (b.type === "collCover") {
    const id = Math.floor(num(b.id));
    const c = await D.prepare("SELECT id FROM collections WHERE id = ?").bind(id).first();
    if (!c) return json({ error: "Save the collection first, then add its cover photo." }, 404);
    if (!b.data) {
      await D.batch([D.prepare("DELETE FROM images WHERE item_id = ?").bind(`coll-${id}`), D.prepare("UPDATE collections SET cover_v = 0, updated_at = ? WHERE id = ?").bind(now, id)]);
      return json({ ok: true, cover_v: 0 });
    }
    const m = String(b.data).match(/^data:(image\/(?:jpeg|webp|png));base64,([A-Za-z0-9+/=]+)$/);
    if (!m) return json({ error: "Please choose a JPG, PNG or WebP photo." }, 400);
    const bin = b64(m[2]);
    if (bin.length > 1_500_000) return json({ error: "That photo is too large. Please try another." }, 413);
    if (!realImage(bin, m[1])) return json({ error: "That file is not a real JPG, PNG or WebP photo." }, 400);
    await D.batch([
      await photoStmt(env, D, `coll-${id}`, m[1], bin, now),
      D.prepare("UPDATE collections SET cover_v = ?, updated_at = ? WHERE id = ?").bind(now, now, id),
    ]);
    return json({ ok: true, cover_v: now });
  }

  if (b.type === "banner" || b.type === "bannerAdd" || b.type === "bannerDel" || b.type === "bannerMove") {
    let old = {};
    try { old = JSON.parse((await getSetting(D, "banner")) || "{}") || {}; } catch {}
    const photos = bannerPhotos(old);
    const a = { title: old.title || "", text: old.text || "", cta: old.cta || "", photos };
    if (b.type === "banner") { a.title = str(b.title, 80); a.text = str(b.text, 200); a.cta = str(b.cta, 30); }
    if (b.type === "bannerAdd") {
      if (photos.length >= 8) return json({ error: "The banner can hold up to 8 photos. Remove one first." }, 400);
      const m = String(b.data || "").match(/^data:(image\/(?:jpeg|webp|png));base64,([A-Za-z0-9+/=]+)$/);
      if (!m) return json({ error: "Please choose a JPG, PNG or WebP photo." }, 400);
      const bin = b64(m[2]);
      if (bin.length > 1_800_000) return json({ error: "That photo is too large. Please try another." }, 413);
      if (!realImage(bin, m[1])) return json({ error: "That file is not a real JPG, PNG or WebP photo." }, 400);
      const k = `banner-${now}`;
      await (await photoStmt(env, D, k, m[1], bin, now)).run();
      photos.push({ k, v: now });
    }
    if (b.type === "bannerDel") {
      const i = photos.findIndex((p) => p.k === b.k);
      if (i < 0) return json({ error: "That photo is already gone." }, 404);
      await D.prepare("DELETE FROM images WHERE item_id = ?").bind(photos[i].k).run();
      photos.splice(i, 1);
    }
    if (b.type === "bannerMove") {
      const i = photos.findIndex((p) => p.k === b.k), j = i + (+b.d < 0 ? -1 : 1);
      if (i >= 0 && j >= 0 && j < photos.length) [photos[i], photos[j]] = [photos[j], photos[i]];
    }
    await setSetting(D, "banner", JSON.stringify(a));
    return json({ ok: true, banner: a });
  }

  if (b.type === "preseason") {
    const starts = dayStart(b.starts), ends = dayEnd(b.ends);
    if (starts && ends && ends < starts) return json({ error: "The end date is before the start date." }, 400);
    const a = { on: !!b.on, name: str(b.name, 60), starts, ends, showClosed: !!b.showClosed, ids: (Array.isArray(b.ids) ? b.ids : []).map((x) => str(x, 80)).filter(Boolean).slice(0, 500) };
    await setSetting(D, "preorder_season", JSON.stringify(a));
    return json({ ok: true, preSeason: a });
  }

  if (b.type === "sgcollect") {
    const a = { on: !!b.on, note: str(b.note, 160) };
    await setSetting(D, "sg_collect", JSON.stringify(a));
    return json({ ok: true, sgCollect: a });
  }

  if (b.type === "theme") {
    const t = await setTheme(D, !!b.on);
    return json({ ok: true, theme: t });
  }
  if (b.type === "announce") {
    const a = { text: str(b.text, 140), link: str(b.link, 300), active: !!b.active && !!str(b.text), starts_at: dayStart(b.starts), ends_at: dayEnd(b.ends) };
    await setSetting(D, "announce", JSON.stringify(a));
    return json({ ok: true, announce: a });
  }
  return json({ error: "Unknown request." }, 400);
}

export async function onRequestDelete({ request, env }) {
  const g = await guard(request, env); if (g) return g;
  const D = await db(env);
  const q = new URL(request.url).searchParams;
  if (q.get("type") === "coupon") {
    const code = cleanCode(q.get("code"));
    const used = await D.prepare("SELECT COUNT(*) AS n FROM coupon_uses WHERE code = ?").bind(code).first();
    if (used.n) return json({ error: `${code} has been used on ${used.n} order${used.n === 1 ? "" : "s"}, so it's kept for your records. Switch it off instead.` }, 409);
    await D.prepare("DELETE FROM coupons WHERE code = ?").bind(code).run();
    return json({ ok: true });
  }
  if (q.get("type") === "collection") {
    const cid = Math.floor(num(q.get("id")));
    await D.batch([D.prepare("DELETE FROM collections WHERE id = ?").bind(cid), D.prepare("DELETE FROM images WHERE item_id = ?").bind(`coll-${cid}`)]);
    return json({ ok: true });
  }
  if (q.get("type") === "sale") {
    await D.prepare("DELETE FROM sales WHERE id = ?").bind(Math.floor(num(q.get("id")))).run();
    return json({ ok: true });
  }
  return json({ error: "Unknown request." }, 400);
}
