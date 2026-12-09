/**
 * Pre-orders: ask the customer for the remaining 50% (+ delivery) when the piece is ready.
 *   POST /api/admin/balance { sessionId }  (login required)
 * Makes the customer's permanent balance link (/pay/…, never expires until paid), saves it on the order,
 * and emails it to the customer. Click again any time to make a fresh link.
 */
import { isAdmin } from "../../_lib/auth.js";
import { stripe, json } from "../../_lib/stripe.js";
import { balanceLink, loadPreorder } from "../../_lib/balance.js";
import { balanceEmail } from "../../_lib/notify.js";

export async function onRequestPost({ request, env }) {
  if (!(await isAdmin(request, env))) return json({ error: "Please log in." }, 401);
  let b = {};
  try { b = await request.json(); } catch {}
  if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(b.sessionId || "")) return json({ error: "Unknown order." }, 400);
  let o;
  try { o = await loadPreorder(env, b.sessionId); } catch { return json({ error: "Couldn't find that order in Stripe." }, 404); }
  if (o.error) return json({ error: o.error }, 400);
  if (o.cancelled) return json({ error: "This order was refunded (cancelled), so there's no balance to ask for." }, 400);
  if (o.paid) return json({ error: "The balance for this order is already paid." }, 400);
  const { pi, balance, ship, orderNo, c } = o;
  if (!(balance > 0)) return json({ error: "Nothing left to pay on this order." }, 400);
  const origin = new URL(request.url).origin;
  // one permanent link for the customer: it opens a fresh Stripe page each time, so it never expires until paid
  const url = await balanceLink(env, origin, b.sessionId);
  const bs = { url, id: "" };

  const u = new URLSearchParams();
  u.append("metadata[balance_status]", "requested");
  u.append("metadata[balance_url]", bs.url.slice(0, 500));
  u.append("metadata[balance_at]", String(Math.floor(Date.now() / 1000)));
  try { await stripe(env, `payment_intents/${pi.id}`, { method: "POST", params: u }); } catch (e) { console.error("balance meta", e.message); }

  let emailed = false;
  if (!b.quiet && c.email && env.RESEND_API_KEY) { // quiet: just make a fresh link to copy (no email)
    try {
      const m = balanceEmail({ name: c.name || "", orderNo, balance, ship, url: bs.url });
      const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: "House of Qi <orders@houseofqi.shop>", to: [c.email], reply_to: "naomi@soleiltrinity.com", subject: m.subject, html: m.html, text: m.text }) });
      emailed = r.ok;
    } catch (e) { console.error("balance email", e.message); }
  }
  const wa = c.phone ? `https://wa.me/${String(c.phone).replace(/\D/g, "")}?text=${encodeURIComponent(`Hi ${(c.name || "").split(" ")[0] || ""}, good news from House of Qi! Your pre-order ${orderNo} is ready. Please pay the balance of RM${balance.toFixed(2)} here: ${bs.url}`)}` : "";
  return json({ ok: true, url: bs.url, emailed, email: c.email || "", whatsapp: wa, balance });
}
