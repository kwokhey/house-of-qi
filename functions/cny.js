/**
 * GET /cny  Chinese New Year design preview. The real shop (live products and prices) with the
 * CNY theme on top; the live shop at / is unchanged. Not indexed by search engines.
 */
import { cnyTags } from "./_lib/season.js";

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const page = await env.ASSETS.fetch(new URL("/", url).toString());
  let html = await page.text();
  html = html.replace(/<title>[^<]*<\/title>/, "<title>Chinese New Year preview · House of Qi</title>")
    .replace(/<head>/, '<head>\n<meta name="robots" content="noindex, nofollow">');
  html = cnyTags(html, true);
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
}
