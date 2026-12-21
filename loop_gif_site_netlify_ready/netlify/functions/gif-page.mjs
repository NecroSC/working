
export default async (request, context) => {
  const slug = context.params.slug;

  // ==========================================
  // SUPABASE CONFIGURATION
  // ==========================================

  const base =
    (typeof Netlify !== "undefined"
      ? Netlify.env.get("SUPABASE_URL")
      : undefined) ||
    "https://wivtksrlwccvgjtzhqvb.supabase.co";

  const key =
    (typeof Netlify !== "undefined"
      ? Netlify.env.get("SUPABASE_ANON_KEY")
      : undefined) ||
    "sb_publishable_B_H0joJ3jYapm-FckKJCGQ_upKgEUtg";

  if (!base || !key) {
    return new Response("GIF page is not configured.", {
      status: 503
    });
  }

  if (!slug || !/^[a-zA-Z0-9_-]+$/.test(slug)) {
    return new Response("Invalid GIF link.", {
      status: 400
    });
  }

  // ==========================================
  // FETCH GIF FROM SUPABASE
  // ==========================================

  const endpoint = new URL("/rest/v1/gifs", base);

  endpoint.searchParams.set(
    "select",
    "slug,title,file_url"
  );

  endpoint.searchParams.set("slug", `eq.${slug}`);
  endpoint.searchParams.set("limit", "1");

  let gif;

  try {
    const response = await fetch(endpoint, {
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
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
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Cache-Control": "no-store"
          }
        }
      );
    }

    let rows;

    try {
      rows = JSON.parse(responseText);
    } catch {
      throw new Error("Supabase returned invalid JSON.");
    }

    gif = Array.isArray(rows) ? rows[0] : null;

  } catch (error) {
    console.error("GIF page error:", error);

    return new Response(
      `GIF loading error: ${error.message}`,
      {
        status: 502,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "no-store"
        }
      }
    );
  }

  // ==========================================
  // CHECK GIF
  // ==========================================

  if (!gif || !gif.file_url) {
    return new Response("GIF not found.", {
      status: 404
    });
  }

  // ==========================================
  // VALIDATE IMAGE URL
  // ==========================================

  let imageUrl;

  try {
    imageUrl = new URL(gif.file_url);

    if (imageUrl.protocol !== "https:") {
      throw new Error("GIF URL must use HTTPS.");
    }

    if (imageUrl.hostname !== new URL(base).hostname) {
      throw new Error("GIF URL does not belong to the configured Supabase project.");
    }

  } catch (error) {
    console.error("Invalid GIF URL:", error);

    return new Response("Invalid GIF URL.", {
      status: 500
    });
  }

  // ==========================================
  // GIF-ONLY EMBED PAGE
  // ==========================================

  const safeImageUrl = imageUrl.href.replace(/&/g, "&amp;");

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">

  <meta name="robots" content="index, follow">

  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Loop">
  <meta property="og:image" content="${safeImageUrl}">
  <meta property="og:image:secure_url" content="${safeImageUrl}">
  <meta property="og:image:type" content="image/gif">

  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:image" content="${safeImageUrl}">

  <title>Loop GIF</title>

  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }

    html, body {
      width: 100%;
      height: 100%;
      min-height: 100%;
      background: #101014;
    }

    body {
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
    }

    img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: contain;
    }
  </style>
</head>

<body>
  <img src="${safeImageUrl}" alt="GIF">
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

// ==========================================
// NETLIFY ROUTE
// ==========================================

export const config = {
  path: "/gif/:slug"
};
