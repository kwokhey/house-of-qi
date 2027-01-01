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
      // the sale was deleted: rebuild it from the copy saved when Christmas was switched off (setting "xmas_sale_backup")
      let b = null; try { b = JSON.parse((await getSetting(D, "xmas_sale_backup")) || "null"); } catch {}
      const name = (b && b.name) || XMAS.saleName, pct = (b && b.percent) || XMAS.percent, ids = (b && Array.isArray(b.targets) && b.targets.length) ? b.targets : XMAS.ids;
      const r = await D.prepare("INSERT INTO sales (name, percent, scope, targets, starts_at, ends_at, active, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)")
        .bind(name, pct, "items", JSON.stringify(ids), 0, 0, 1, now, now).run();
      saleId = r.meta.last_row_id;
    }
    await setSetting(D, "theme", JSON.stringify({ name: "christmas", saleId, since: now }));
  } else {
    if (saleId) {
      await D.prepare("UPDATE sales SET active = 0, updated_at = ? WHERE id = ?").bind(now, saleId).run();
      // keep a copy of the sale's pieces and % so next Christmas brings back the same sale
      const sv = await D.prepare("SELECT name, percent, targets FROM sales WHERE id = ?").bind(saleId).first();
      if (sv) { let t = []; try { t = JSON.parse(sv.targets || "[]"); } catch {} if (t.length) await setSetting(D, "xmas_sale_backup", JSON.stringify({ name: sv.name, percent: sv.percent, targets: t, saved: new Date(now).toISOString().slice(0, 10) })); }
    }
    await setSetting(D, "theme", JSON.stringify({ name: "", saleId, endedAt: now }));
  }
  return getTheme(D);
}

/** Add the theme's stylesheet and script to a shop page */
/** Chinese New Year welcome (red lanterns, fireworks, gold greeting) — shown once per visit, every visit on the /cny demo */
const CNY_INTRO = `<div id="cnIntro" class="cn-intro" aria-hidden="true"><i class="ci-up" style="--x:6%;--w:22px;--t:5.2s;--d:0.2s"></i><i class="ci-up" style="--x:14%;--w:16px;--t:6s;--d:1.1s"></i><i class="ci-up" style="--x:23%;--w:26px;--t:4.8s;--d:0.6s"></i><i class="ci-up" style="--x:33%;--w:18px;--t:5.6s;--d:1.6s"></i><i class="ci-up" style="--x:44%;--w:14px;--t:6.2s;--d:0.3s"></i><i class="ci-up" style="--x:56%;--w:24px;--t:5s;--d:1.2s"></i><i class="ci-up" style="--x:64%;--w:16px;--t:5.8s;--d:0.8s"></i><i class="ci-up" style="--x:73%;--w:28px;--t:4.6s;--d:0.1s"></i><i class="ci-up" style="--x:82%;--w:18px;--t:5.4s;--d:1.4s"></i><i class="ci-up" style="--x:91%;--w:22px;--t:5s;--d:0.5s"></i><i class="ci-up" style="--x:39%;--w:20px;--t:5.6s;--d:2.1s"></i><i class="ci-up" style="--x:68%;--w:14px;--t:6s;--d:2.4s"></i><i class="ci-up" style="--x:18%;--w:20px;--t:5.2s;--d:2.6s"></i><i class="ci-up" style="--x:87%;--w:16px;--t:5.8s;--d:2.2s"></i><canvas class="ci-fx"></canvas><span class="ci-hang l"><b></b><i></i><b></b><u></u></span><span class="ci-hang r"><b></b><i></i><b></b><u></u></span><span class="ci-c"><span class="ci-fu"><span>福</span></span><span class="ci-zh">恭喜发财</span><span class="ci-t">Happy Chinese New Year</span><span class="ci-s">from House of Qi</span><span class="ci-line"></span><span class="ci-tap">Tap to enter</span></span></div>`;

export function cnyTags(html, demo) {
  return html
    .replace(/(<link rel="stylesheet" href="\/assets\/css\/shop\.css[^>]*>)/, `$1\n<link rel="stylesheet" href="/assets/css/cny.css?v=2">`)
    .replace(/<meta name="theme-color" content="[^"]*">/, '<meta name="theme-color" content="#B3121F">')
    .replace(/(<script src="\/assets\/js\/art\.js)/, `${demo ? "<script>window.__CNY_DEMO=1</script>\n" : ""}<script src="/assets/js/cny.js?v=2"></script>\n$1`)
    .replace(/<body>/, `<body>\n${CNY_INTRO}<script>try{if(${demo ? "false" : 'sessionStorage.getItem("hq_intro_cny")'})document.getElementById("cnIntro").remove();else document.documentElement.classList.add("cn-intro-on")}catch(e){}</script>`);
}

export function themeTags(html, theme) {
  if (theme && theme.name === "cny") return cnyTags(html, false);
  if (!theme || theme.name !== "christmas") return html;
  return html
    .replace(/(<link rel="stylesheet" href="\/assets\/css\/shop\.css[^>]*>)/, `$1\n<link rel="stylesheet" href="/assets/css/christmas.css?v=23">`)
    .replace(/<meta name="theme-color" content="[^"]*">/, '<meta name="theme-color" content="#9B2335">')
    .replace(/(<script src="\/assets\/js\/art\.js)/, `<script src="/assets/js/christmas.js?v=10"></script>\n$1`)
    .replace(/<body>/, `<body>\n<div id="xmIntro" class="xm-intro xm-santa" aria-hidden="true"><span class="xs-stars"></span><span class="xs-moon"></span><span class="xi-snow"><b style="--x:4%;--d:0s;--t:6s;--s:3px"></b><b style="--x:11%;--d:1.4s;--t:7s;--s:2px"></b><b style="--x:19%;--d:0.5s;--t:5.5s;--s:4px"></b><b style="--x:27%;--d:2.1s;--t:7.5s;--s:2px"></b><b style="--x:35%;--d:0.9s;--t:6.2s;--s:3px"></b><b style="--x:43%;--d:1.7s;--t:5.8s;--s:2px"></b><b style="--x:51%;--d:0.2s;--t:7s;--s:4px"></b><b style="--x:59%;--d:1.1s;--t:5.4s;--s:2px"></b><b style="--x:67%;--d:2.4s;--t:6.6s;--s:3px"></b><b style="--x:75%;--d:0.6s;--t:6s;--s:2px"></b><b style="--x:83%;--d:1.5s;--t:7.2s;--s:4px"></b><b style="--x:91%;--d:0.3s;--t:5.6s;--s:2px"></b><b style="--x:97%;--d:1.9s;--t:6.4s;--s:3px"></b><b style="--x:15%;--d:2.8s;--t:6s;--s:2px"></b><b style="--x:63%;--d:3.1s;--t:5.9s;--s:3px"></b><b style="--x:87%;--d:2.6s;--t:6.8s;--s:2px"></b><b style="--x:47%;--d:3.3s;--t:6.1s;--s:3px"></b><b style="--x:23%;--d:3.6s;--t:7s;--s:2px"></b></span><canvas class="xs-fx"></canvas><img class="xs-sleigh" src="/assets/img/santa-sleigh.svg?v=1" alt="" decoding="sync" fetchpriority="high"><span class="xs-c"><span class="xi-logo"><span class="xi-mark"></span><span class="xi-hat"></span></span><span class="xi-t">Merry Christmas</span><span class="xi-s">from House of Qi</span><span class="xi-line"></span><span class="xi-tap">Tap to enter</span></span></div><script>try{if(sessionStorage.getItem("hq_intro"))document.getElementById("xmIntro").remove();else document.documentElement.classList.add("xm-intro-on")}catch(e){}</script>`);
}
