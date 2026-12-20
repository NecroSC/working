# Loop GIF-sharing site

A static Netlify site with Supabase Auth, Postgres metadata, and Supabase Storage for GIF files.

## 1. Create your Supabase project

1. Create a project at https://supabase.com.
2. Open **SQL Editor**, create a new query, paste all of `supabase/schema.sql`, and run it.
3. Open **Storage** and create a bucket named `gif-files`.
4. Set the bucket to **Public** so shared GIF links can be displayed without logging in.
5. Set the bucket's file size limit to **20 MB** and allowed MIME type to `image/gif`, if those settings are available on your plan. The site also checks GIF type and size in the browser.
6. In **Project Settings → API**, copy the Project URL and publishable/anon key.

The SQL creates the profiles and GIF tables, row-level security policies, and the account-created profile trigger. The storage policies only allow signed-in users to upload into their own user-ID folder.

## 2. Connect the frontend

The project URL and publishable key are already filled into `app.js` and the GIF-page function. The publishable key is designed to be public. **Never put a Supabase service-role/secret key in browser code or commit one to GitHub.**

## 3. Configure Netlify

1. Push this folder to a GitHub repository.
2. In Netlify, choose **Add new site → Import an existing project** and select the repository.
3. Build settings:
   - Base directory: leave blank
   - Build command: leave blank
   - Publish directory: `.`
   - Functions directory: `netlify/functions`
4. The function already has the public project URL and publishable key as defaults, so environment variables are optional. You can override them in **Site configuration → Environment variables** using `SUPABASE_URL` and `SUPABASE_ANON_KEY`.
5. Deploy the site.

`netlify.toml` already configures the publish and functions directories. The function `netlify/functions/gif-page.mjs` uses Netlify's custom route `/:slug` to serve a GIF-specific HTML page with Open Graph metadata.

## 4. Set Supabase authentication URLs

In Supabase **Authentication → URL Configuration**:
- Set Site URL to your deployed Netlify URL (or your custom domain).
- Add your deployed Netlify URL to the allowed redirect URLs.
- If using a custom domain, add that URL too.

Email confirmation is normally enabled for hosted Supabase projects. Users may need to confirm their email before logging in, depending on your Auth settings.

## 5. GIF links and embeds

Each upload receives an eight-character path, for example:

`https://your-domain.com/a8Kx92Lm`

The route returns a normal HTML page with:
- The animated GIF displayed on the page.
- `og:image` and `og:image:type=image/gif` metadata.
- A canonical URL and title.

For a website that supports HTML embeds, the original image can be embedded with:

`<img src="https://your-domain.com/a8Kx92Lm" alt="GIF">`

**Important:** The short GIF page URL is an HTML page, not a raw `.gif` file. Some apps (including some chat apps) may show the Open Graph image preview, but preview behavior differs by platform and is not guaranteed. For an `<img>` tag, use the actual public GIF file URL shown by the page's original GIF link or stored in the `gifs.file_url` field.

## Notes before public launch

- This is a functional starter, not a fully moderated public platform.
- Add reporting, moderation, upload rate limits, and a review process before opening uploads to everyone.
- Browser-side size/type checks improve usability but are not a substitute for server-side validation. Configure storage limits in Supabase.
- Supabase free-tier limits and Netlify usage limits apply.
- Root-level `/:slug` routing reserves single-segment paths for GIF slugs. Keep future pages under paths such as `/about/` or `/settings/` to avoid collisions.
