const escapeHtml = (value = "") => String(value).replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[char]));

export default async (request, context) => {
  const slug = context.params.slug;
  // Netlify environment variables override these public-project defaults.
  // A Supabase publishable key is intended for browser/client use; never put a
  // service-role or secret key here.
  const base = (typeof Netlify !== "undefined" ? Netlify.env.get("SUPABASE_URL") : undefined)
    || "https://wivtksrlwccvgjtzhqvb.supabase.co";
  const key = (typeof Netlify !== "undefined" ? Netlify.env.get("SUPABASE_ANON_KEY") : undefined)
    || "sb_publishable_B_H0joJ3jYapm-FckKJCGQ_upKgEUtg";

  if (!base || !key) {
    return new Response("GIF page is not configured yet.", { status: 503 });
  }

  const endpoint = new URL("/rest/v1/gifs", base);
  endpoint.searchParams.set("select", "slug,title,file_url,profiles(username)");
  endpoint.searchParams.set("slug", `eq.${slug}`);
  endpoint.searchParams.set("limit", "1");

  let gif = null;
  try {
    const response = await fetch(endpoint, {
      headers: { apikey: key, Authorization: `Bearer ${key}` }
    });
    if (!response.ok) throw new Error("Database request failed");
    const rows = await response.json();
    gif = rows[0] || null;
  } catch {
    return new Response("Unable to load this GIF right now.", { status: 502 });
  }

  if (!gif) {
    return new Response(`<!doctype html><html><head><title>GIF not found — Loop</title><meta name="robots" content="noindex"></head><body style="font-family:Arial;background:#101014;color:white;padding:50px"><h1>GIF not found</h1><p>This link may be incorrect or the GIF may have been removed.</p><a href="/" style="color:#b7f36b">Back to Loop</a></body></html>`, {
      status: 404, headers: { "content-type": "text/html; charset=utf-8" }
    });
  }

  const title = escapeHtml(gif.title || "A GIF on Loop");
  const image = escapeHtml(gif.file_url);
  const creator = escapeHtml(gif.profiles?.username || "Loop user");
  const canonical = new URL(`/${encodeURIComponent(gif.slug)}`, request.url).toString();
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} — Loop</title>
<meta name="description" content="A GIF by ${creator} on Loop.">
<link rel="canonical" href="${canonical}">
<meta property="og:type" content="website"><meta property="og:site_name" content="Loop">
<meta property="og:title" content="${title}"><meta property="og:description" content="A GIF by ${creator} on Loop.">
<meta property="og:url" content="${canonical}"><meta property="og:image" content="${image}">
<meta property="og:image:secure_url" content="${image}"><meta property="og:image:type" content="image/gif">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${title}"><meta name="twitter:image" content="${image}">
<style>body{margin:0;background:#101014;color:#f5f5f7;font:15px Arial;min-height:100vh;display:grid;place-items:center}.wrap{width:min(900px,92vw);text-align:center}.wrap img{max-width:100%;max-height:72vh;border-radius:12px}.wrap h1{font-size:24px}.wrap p{color:#999}.wrap a{color:#b7f36b}</style></head>
<body><main class="wrap"><img src="${image}" alt="${title}"><h1>${title}</h1><p>Uploaded by ${creator} · <a href="/">Explore more GIFs on Loop</a></p><p><a href="${image}">Open original GIF</a></p></main></body></html>`;

  return new Response(html, {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "public, max-age=60, s-maxage=300"
    }
  });
};

export const config = {
  path: "/gif/:slug"
};
