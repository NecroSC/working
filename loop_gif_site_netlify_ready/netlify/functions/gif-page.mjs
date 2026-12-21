
export default async (request, context) => {
  const slug = context.params.slug;

  const SUPABASE_URL =
    (typeof Netlify !== "undefined"
      ? Netlify.env.get("SUPABASE_URL")
      : undefined) ||
    "https://wivtksrlwccvgjtzhqvb.supabase.co";

  const SUPABASE_KEY =
    (typeof Netlify !== "undefined"
      ? Netlify.env.get("SUPABASE_ANON_KEY")
      : undefined) ||
    "sb_publishable_B_H0joJ3jYapm-FckKJCGQ_upKgEUtg";

  const headers = {
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  };

  if (!slug || !/^[a-zA-Z0-9_-]{8}$/.test(slug)) {
    return new Response("Invalid GIF link.", {
      status: 400,
      headers
    });
  }

  let base;

  try {
    base = new URL(SUPABASE_URL);

    if (base.protocol !== "https:") {
      throw new Error("Supabase URL must use HTTPS.");
    }
  } catch {
    return new Response("Invalid Supabase configuration.", {
      status: 503,
      headers
    });
  }

  if (!SUPABASE_KEY) {
    return new Response("Supabase key is missing.", {
      status: 503,
      headers
    });
  }

  const endpoint = new URL("/rest/v1/gifs", base);

  endpoint.searchParams.set("select", "slug,title,file_url");
  endpoint.searchParams.set("slug", `eq.${slug}`);
  endpoint.searchParams.set("limit", "1");

  let gif;

  try {
    const response = await fetch(endpoint, {
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
        Accept: "application/json"
      }
    });

    const responseText = await response.text();

    if (!response.ok) {
      console.error(
        "Supabase request failed:",
        response.status,
        responseText
      );

      return new Response(
        `Unable to load GIF. Supabase returned HTTP ${response.status}. ${responseText}`,
        {
          status: 502,
          headers
        }
      );
    }

    const rows = JSON.parse(responseText);

    gif = Array.isArray(rows) ? rows[0] : null;

  } catch (error) {
    console.error("GIF page error:", error);

    return new Response(
      `GIF loading error: ${error.message}`,
      {
        status: 502,
        headers
      }
    );
  }

  if (!gif || !gif.file_url) {
    return new Response("GIF not found.", {
      status: 404,
      headers
    });
  }

  let imageUrl;

  try {
    imageUrl = new URL(gif.file_url);

    if (imageUrl.protocol !== "https:") {
      throw new Error("GIF URL must use HTTPS.");
    }

    if (imageUrl.hostname !== base.hostname) {
      throw new Error("GIF URL belongs to a different host.");
    }

    if (!imageUrl.pathname.includes("/storage/v1/object/public/gif-files/")) {
      throw new Error("GIF URL is not from the expected storage bucket.");
    }

  } catch (error) {
    console.error("Invalid GIF URL:", error);

    return new Response("Invalid GIF URL.", {
      status: 500,
      headers
    });
  }

  const safeImageUrl = imageUrl.href.replace(/&/g, "&amp;");
  const safeTitle = String(gif.title || "Loop GIF")
    .replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[char]));

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">

<meta name="robots" content="index,follow">

<meta property="og:type" content="website">
<meta property="og:site_name" content="Loop">
<meta property="og:title" content="${safeTitle}">
<meta property="og:image" content="${safeImageUrl}">
<meta property="og:image:secure_url" content="${safeImageUrl}">
<meta property="og:image:type" content="image/gif">

<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${safeTitle}">
<meta name="twitter:image" content="${safeImageUrl}">

<title>${safeTitle} — Loop</title>

<style>
* {
  margin:0;
  padding:0;
  box-sizing:border-box;
}

html,body {
  width:100%;
  height:100%;
  min-height:100%;
  background:#101014;
}

body {
  display:flex;
  align-items:center;
  justify-content:center;
  overflow:hidden;
}

img {
  display:block;
  width:100%;
  height:100%;
  object-fit:contain;
}
</style>
</head>

<body>
<img src="${safeImageUrl}" alt="${safeTitle}">
</body>
</html>`;

  return new Response(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=60, s-maxage=300",
      "X-Content-Type-Options": "nosniff"
    }
  });
};

export const config = {
  path: "/gif/:slug"
};
