/**
 * Pre-order balance payments.
 * The customer gets ONE permanent link: https://houseofqi.shop/pay/<order session id>?k=<key>
 * Each time it's opened, a fresh Stripe payment page (valid 24 h) is made for the balance,
 * so the link never "expires" until the balance is paid.
 */
import { stripe } from "./stripe.js";

async function hmac(env, text) {
  const secret = env.BALANCE_LINK_SECRET || env.STRIPE_OLD_SECRET_KEY || env.STRIPE_SECRET_KEY || "hq";
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode("hq-balance:" + secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text));
  return [...new Uint8Array(mac)].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function balanceLink(env, origin, sessionId) {
  return `${origin}/pay/${sessionId}?k=${await hmac(env, sessionId)}`;
}
export async function balanceKeyOk(env, sessionId, k) {
  return typeof k === "string" && k.length === 24 && k === (await hmac(env, sessionId));
}

/** load the pre-order (from either Stripe account) and check there is a balance to pay */
export async function loadPreorder(env, sessionId) {
  const q = new URLSearchParams(); q.append("expand[]", "payment_intent");
  const s = await stripe(env, `checkout/sessions/${sessionId}`, { params: q });
  const sm = s.metadata || {}, pi = s.payment_intent && typeof s.payment_intent === "object" ? s.payment_intent : null;
  if (sm.preorder !== "1" || !pi) return { error: "This order isn't a pre-order." };
  const paid = (pi.metadata || {}).balance_status === "paid";
  const cancelled = !!(pi.metadata || {}).refunded_at || !!(pi.metadata || {}).preorder_cancelled_at || pi.status === "canceled"; // refunded with the Refund button = order cancelled
  const balance = Number(sm.balance) || 0, ship = Number(sm.balance_ship) || 0;
  return { s, pi, sm, paid, cancelled, balance, ship, orderNo: sm.order_no || s.client_reference_id || "", c: s.customer_details || {} };
}

/** a fresh Stripe Checkout page for the balance (House of Qi's own account) */
export async function balanceCheckout(env, origin, o) {
  const { s, pi, balance, ship, orderNo, c } = o;
  const p = new URLSearchParams();
  p.append("mode", "payment");
  p.append("line_items[0][quantity]", "1");
  p.append("line_items[0][price_data][currency]", s.currency || "myr");
  p.append("line_items[0][price_data][unit_amount]", String(Math.round(balance * 100)));
  p.append("line_items[0][price_data][product_data][name]", `Balance for pre-order ${orderNo}`);
  p.append("line_items[0][price_data][product_data][description]", `Remaining 50%${ship ? ` + delivery RM${ship.toFixed(2)}` : ""} · House of Qi`);
  if (c.email) p.append("customer_email", c.email);
  const meta = { hq_balance: orderNo, parent_session: s.id, parent_pi: pi.id };
  for (const [k, v] of Object.entries(meta)) { p.append(`metadata[${k}]`, v); p.append(`payment_intent_data[metadata][${k}]`, v); }
  p.append("payment_intent_data[description]", `House of Qi pre-order ${orderNo} (balance)`);
  p.append("client_reference_id", `${orderNo}-BAL`);
  p.append("expires_at", String(Math.floor(Date.now() / 1000) + 23.5 * 3600));
  p.append("success_url", `${origin}/?balance=paid&o=${encodeURIComponent(orderNo)}`);
  p.append("cancel_url", `${origin}/`);
  return stripe(env, "checkout/sessions", { method: "POST", params: p });
}
