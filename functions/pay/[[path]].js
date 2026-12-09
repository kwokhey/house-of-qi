/**
 * GET /pay/<pre-order session id>?k=<key>
 * The customer's permanent balance link: opens a fresh Stripe payment page every time (never expires until paid).
 */
import { balanceKeyOk, loadPreorder, balanceCheckout } from "../_lib/balance.js";

const page = (title, body, status = 200) => new Response(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} · House of Qi</title>
<style>body{margin:0;font-family:Georgia,serif;background:#F8EEE7;color:#3B2C23;display:flex;min-height:100vh;align-items:center;justify-content:center;text-align:center;padding:24px}
.c{max-width:440px}h1{font-weight:400;font-size:28px;margin:0 0 12px}p{font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.6;color:#5a4636}a{color:#8a6a3c}</style></head>
<body><div class="c"><h1>${title}</h1>${body}<p><a href="/">houseofqi.shop</a></p></div></body></html>`, { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });

const HELP = `<p>Questions? WhatsApp us at <a href="https://wa.me/60129089914">012-908 9914</a>.</p>`;

export async function onRequestGet({ request, env, params }) {
  const sid = String((params.path || [])[0] || "");
  const k = new URL(request.url).searchParams.get("k") || "";
  if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(sid) || !(await balanceKeyOk(env, sid, k))) return page("Link not found", `<p>This payment link isn't valid. Please check you copied the whole link.</p>${HELP}`, 404);
  let o;
  try { o = await loadPreorder(env, sid); } catch { return page("Please try again", `<p>We couldn't open your order just now. Please try the link again in a minute.</p>${HELP}`, 502); }
  if (o.error) return page("Link not found", `<p>${o.error}</p>${HELP}`, 404);
  if (o.cancelled) return page("Order cancelled", `<p>Pre-order <b>${o.orderNo}</b> was cancelled and refunded, so there's nothing to pay.</p>${HELP}`);
  if (o.paid) return page("Already paid, thank you!", `<p>The balance for your pre-order <b>${o.orderNo}</b> has been paid. We'll pack your piece and let you know when it's on the way.</p>${HELP}`);
  if (!(o.balance > 0)) return page("Nothing to pay", `<p>There's no balance left on pre-order <b>${o.orderNo}</b>.</p>${HELP}`);
  try {
    const bs = await balanceCheckout(env, new URL(request.url).origin, o);
    return Response.redirect(bs.url, 303);
  } catch (e) {
    console.error("pay link", e.message);
    return page("Please try again", `<p>We couldn't open the payment page just now. Please try the link again in a minute.</p>${HELP}`, 502);
  }
}
