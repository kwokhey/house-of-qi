/**
 * Seasonal shop theme (Admin → Marketing → Seasonal theme).
 * Christmas: festive look on the shop + a "Christmas Sale" (10% off the Christmas collection only).
 * Switching it off puts the normal look back and stops that sale.
 */
import { getSetting, setSetting } from "./db.js";

export const XMAS = {
  saleName: "Christmas Sale",
  percent: 10,
  // the Christmas collection: these pieces only
  ids: ["ALMA-1-5", "RGN-11022", "RJ-1061", "RDCS-1-6", "JADE-1-6", "GG-1028", "PRD-11013", "EMER-1-8",
        "CQ-1-6", "MOON-1-7", "MS-1057", "CELE-1-6", "CTR-1058", "GRQ-1028", "TSS-1035", "GOW"],
};

export async function getTheme(D) {
  try { return JSON.parse((await getSetting(D, "theme")) || "null") || { name: "" }; } catch { return { name: "" }; }
}

/** What the storefront needs: { name, ids, percent, saleName } or null when the normal look is on */
export async function publicTheme(D) {
  const t = await getTheme(D);
  if (t.name !== "christmas") return null;
  let ids = XMAS.ids, percent = XMAS.percent, saleName = XMAS.saleName, saleOn = false;
  if (t.saleId) {
    const s = await D.prepare("SELECT * FROM sales WHERE id = ?").bind(t.saleId).first().catch(() => null);
    if (s) { try { const a = JSON.parse(s.targets || "[]"); if (s.scope === "items" && a.length) ids = a; } catch {} percent = s.percent; saleName = s.name;
      const now = Date.now(); saleOn = !!s.active && (!s.starts_at || s.starts_at <= now) && (!s.ends_at || s.ends_at > now); }
  }
  // saleOn false: the Christmas collection still shows, with "Christmas Sale coming soon"
  return { name: "christmas", ids, percent, saleName, saleOn };
}

/** Turn the Christmas theme (and its sale) on or off */
export async function setTheme(D, on) {
  const now = Date.now();
  const t = await getTheme(D);
  let saleId = t.saleId || 0;
  if (saleId && !(await D.prepare("SELECT id FROM sales WHERE id = ?").bind(saleId).first())) saleId = 0;
  if (on) {
    if (saleId) await D.prepare("UPDATE sales SET active = 1, updated_at = ? WHERE id = ?").bind(now, saleId).run();
    else {
      const r = await D.prepare("INSERT INTO sales (name, percent, scope, targets, starts_at, ends_at, active, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)")
        .bind(XMAS.saleName, XMAS.percent, "items", JSON.stringify(XMAS.ids), 0, 0, 1, now, now).run();
      saleId = r.meta.last_row_id;
    }
    await setSetting(D, "theme", JSON.stringify({ name: "christmas", saleId, since: now }));
  } else {
    if (saleId) await D.prepare("UPDATE sales SET active = 0, updated_at = ? WHERE id = ?").bind(now, saleId).run();
    await setSetting(D, "theme", JSON.stringify({ name: "", saleId, endedAt: now }));
  }
  return getTheme(D);
}

/** Add the theme's stylesheet and script to a shop page */
export function themeTags(html, theme) {
  if (!theme || theme.name !== "christmas") return html;
  return html
    .replace(/(<link rel="stylesheet" href="\/assets\/css\/shop\.css[^>]*>)/, `$1\n<link rel="stylesheet" href="/assets/css/christmas.css?v=7">`)
    .replace(/<meta name="theme-color" content="[^"]*">/, '<meta name="theme-color" content="#9B2335">')
    .replace(/(<script src="\/assets\/js\/art\.js)/, `<script src="/assets/js/christmas.js?v=5"></script>\n$1`);
}
