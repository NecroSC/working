
export default async (request, context) => {
  const slug = context.params.slug;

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

  const endpoint = new URL("/rest/v1/gifs", base);

  endpoint.searchParams.set("select", "slug,title,file_url");
  endpoint.searchParams.set("slug", `eq.${slug}`);
  endpoint.searchParams.set("limit", "1");

  let gif;

  try {
    const response = await fetch(endpoint, {
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`
      }
    });

    if (!response.ok) {
      return new Response("Unable to load this GIF right now.", {
        status: 502
      });
    }

    const rows = await response.json();
    gif = rows[0];

  } catch (error) {
    return new Response("Unable to load this GIF right now.", {
      status: 502
    });
  }

  if (!gif || !gif.file_url) {
    return new Response("GIF not found.", {
      status: 404
    });
  }

  let imageUrl;

  try {
    imageUrl = new URL(gif.file_url);

    if (imageUrl.protocol !== "https:") {
      throw new Error("Invalid image URL");
    }
  } catch {
    return new Response("Invalid GIF URL.", {
      status: 500
    });
  }

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">

  <meta property="og:type" content="website">
  <meta property="og:image" content="${imageUrl.href}">
  <meta property="og:image:secure_url" content="${imageUrl.href}">
  <meta property="og:image:type" content="image/gif">
  <meta property="og:image:width" content="480">
  <meta property="og:image:height" content="360">

  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:image" content="${imageUrl.href}">

  <title> </title>

  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }

    html, body {
      width: 100%;
      height: 100%;
      background: #101014;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    img {
      display: block;
      max-width: 100%;
      max-height: 100%;
      object-fit: contain;
    }
  </style>
</head>
<body>
  <img src="${imageUrl.href}" alt="">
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
