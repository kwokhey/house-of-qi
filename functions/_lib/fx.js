/**
 * Approximate local-currency prices for overseas visitors (display only: the shop always charges RM).
 * Rates: MYR base from open.er-api.com, refreshed at most every 12 hours and kept in the "fx_rates" setting.
 * Country: Cloudflare's request.cf.country (from the visitor's IP address).
 */
import { getSetting, setSetting } from "./db.js";

const EUR = "AT BE CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK".split(" ");
export const COUNTRY_CUR = {
  SG: "SGD", BN: "BND", ID: "IDR", TH: "THB", PH: "PHP", VN: "VND", KH: "KHR", MM: "MMK", LA: "LAK",
  HK: "HKD", MO: "MOP", TW: "TWD", CN: "CNY", JP: "JPY", KR: "KRW", IN: "INR", LK: "LKR", BD: "BDT", PK: "PKR", NP: "NPR",
  AU: "AUD", NZ: "NZD", US: "USD", CA: "CAD", GB: "GBP", CH: "CHF", SE: "SEK", NO: "NOK", DK: "DKK", PL: "PLN",
  AE: "AED", SA: "SAR", QA: "QAR", KW: "KWD", BH: "BHD", OM: "OMR", IL: "ILS", TR: "TRY", ZA: "ZAR", MX: "MXN", BR: "BRL",
  ...Object.fromEntries(EUR.map((c) => [c, "EUR"])),
};
const TTL = 12 * 3600_000;
let memo = null;

export async function rates(D) {
  const now = Date.now();
  if (memo && now - memo.at < TTL) return memo.rates;
  let saved = null;
  try { saved = JSON.parse((await getSetting(D, "fx_rates")) || "null"); } catch {}
  if (saved && now - saved.at < TTL) { memo = saved; return saved.rates; }
  try {
    const r = await fetch("https://open.er-api.com/v6/latest/MYR", { cf: { cacheTtl: 3600 } });
    const j = await r.json();
    if (j && j.result === "success" && j.rates) {
      memo = { at: now, rates: j.rates };
      await setSetting(D, "fx_rates", JSON.stringify(memo));
      return memo.rates;
    }
  } catch (e) { console.error("fx", e.message); }
  if (saved) { memo = { at: now - TTL + 3600_000, rates: saved.rates }; return saved.rates; } // try again in an hour
  return null;
}
