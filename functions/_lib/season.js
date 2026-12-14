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
    .replace(/(<link rel="stylesheet" href="\/assets\/css\/shop\.css[^>]*>)/, `$1\n<link rel="stylesheet" href="/assets/css/christmas.css?v=19">`)
    .replace(/<meta name="theme-color" content="[^"]*">/, '<meta name="theme-color" content="#9B2335">')
    .replace(/(<script src="\/assets\/js\/art\.js)/, `<script src="/assets/js/christmas.js?v=8"></script>\n$1`)
    .replace(/<body>/, `<body>\n<div id="xmIntro" class="xm-intro" aria-hidden="true"><i class="xi-l"></i><i class="xi-r"></i><i class="xi-rv"></i><i class="xi-rh"></i><span class="xi-snow"><b style="--x:6%;--d:0s;--t:5.5s;--s:4px"></b><b style="--x:14%;--d:1.2s;--t:6.5s;--s:3px"></b><b style="--x:23%;--d:0.4s;--t:5s;--s:5px"></b><b style="--x:31%;--d:2s;--t:7s;--s:3px"></b><b style="--x:40%;--d:0.8s;--t:6s;--s:4px"></b><b style="--x:49%;--d:1.6s;--t:5.5s;--s:3px"></b><b style="--x:57%;--d:0.2s;--t:6.8s;--s:5px"></b><b style="--x:66%;--d:1s;--t:5.2s;--s:3px"></b><b style="--x:74%;--d:2.2s;--t:6.2s;--s:4px"></b><b style="--x:83%;--d:0.6s;--t:5.8s;--s:3px"></b><b style="--x:91%;--d:1.4s;--t:6.6s;--s:5px"></b><b style="--x:97%;--d:0.3s;--t:5.4s;--s:3px"></b><b style="--x:19%;--d:2.6s;--t:6s;--s:3px"></b><b style="--x:62%;--d:2.8s;--t:5.6s;--s:4px"></b><b style="--x:86%;--d:3s;--t:6.4s;--s:3px"></b></span><span class="xi-c"><span class="xi-logo"><span class="xi-mark"></span><span class="xi-hat"></span></span><span class="xi-t">Merry Christmas</span><span class="xi-s">from House of Qi</span><span class="xi-line"></span><span class="xi-tap">Tap to open</span></span></div><script>try{if(sessionStorage.getItem("hq_intro"))document.getElementById("xmIntro").remove();else document.documentElement.classList.add("xm-intro-on")}catch(e){}</script>`);
}
