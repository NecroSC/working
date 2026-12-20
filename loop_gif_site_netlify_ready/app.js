
// ============================================
// LOOP — GIF SHARING WEBSITE
// Complete app.js
// ============================================

const SUPABASE_URL = "https://wivtksrlwccvgjtzhqvb.supabase.co";
const SUPABASE_KEY = "sb_publishable_B_H0joJ3jYapm-FckKJCGQ_upKgEUtg";

const BUCKET = "gif-files";
const MAX_FILE_SIZE = 20 * 1024 * 1024;
const GIF_ROUTE = "/gif/";

const configured =
  SUPABASE_URL.startsWith("https://") &&
  SUPABASE_KEY.startsWith("sb_publishable_");

const supabase = configured
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY)
  : null;

const $ = (id) => document.getElementById(id);

let currentUser = null;
let currentProfile = null;
let allGifs = [];
let filterMode = "all";
let authMode = "login";
let selectedFile = null;

// ============================================
// UTILITIES
// ============================================

function toast(message) {
  const el = $("toast");
  if (!el) return;

  el.textContent = message;
  el.classList.add("show");

  setTimeout(() => el.classList.remove("show"), 2600);
}

function setMessage(id, message, isError = false) {
  const el = $(id);
  if (!el) return;

  el.textContent = message;
  el.style.color = isError ? "#ff8585" : "var(--accent)";
}

function openModal(id) {
  $(id)?.classList.remove("hidden");
}

function closeModal(id) {
  $(id)?.classList.add("hidden");
}

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[char]));
}

function randomSlug() {
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let output = "";

  for (let i = 0; i < 8; i++) {
    output += chars[Math.floor(Math.random() * chars.length)];
  }

  return output;
}

function getGifUrl(slug) {
  return `${window.location.origin}${GIF_ROUTE}${encodeURIComponent(slug)}`;
}

function requireConfig() {
  if (!supabase) {
    toast("Check your Supabase configuration.");
    return false;
  }

  return true;
}

// ============================================
// AUTHENTICATION
// ============================================

function openAuth() {
  authMode = "login";
  updateAuthMode();
  openModal("authModal");
}

function updateAuthMode() {
  const signup = authMode === "signup";

  $("authTitle").textContent = signup
    ? "Create your account."
    : "Welcome back.";

  $("authSubtitle").textContent = signup
    ? "Join the community and share your GIFs."
    : "Log in to upload and manage your GIFs.";

  $("authSubmit").textContent = signup
    ? "Create account"
    : "Log in";

  $("usernameField").classList.toggle("hidden", !signup);
  $("authUsername").required = signup;

  $("switchText").textContent = signup
    ? "Already have an account?"
    : "New to Loop?";

  $("switchAuth").textContent = signup
    ? "Log in"
    : "Create an account";

  setMessage("authMessage", "");
}

async function refreshAccountUI() {
  $("authNav").classList.toggle("hidden", !!currentUser);
  $("accountMenu").classList.toggle("hidden", !currentUser);

  currentProfile = null;

  if (!currentUser) return;

  // Profile lookup is optional. It must not block the gallery.
  try {
    const { data, error } = await supabase
      .from("profiles")
      .select("username")
      .eq("id", currentUser.id)
      .maybeSingle();

    if (!error) currentProfile = data;
  } catch (error) {
    console.warn("Optional profile lookup failed:", error);
  }
}

async function loadSession() {
  if (!requireConfig()) {
    $("resultCount").textContent = "Setup required";
    $("gifGrid").innerHTML =
      '<div class="loading-card">Connect your Supabase project to load GIFs.</div>';
    return;
  }

  try {
    const { data, error } = await supabase.auth.getSession();

    if (error) throw error;

    currentUser = data.session?.user || null;

    await refreshAccountUI();

    supabase.auth.onAuthStateChange((_event, session) => {
      currentUser = session?.user || null;
      setTimeout(async () => {
        await refreshAccountUI();
        renderGifs();
      }, 0);
    });

    await loadGifs();
  } catch (error) {
    console.error("Session error:", error);
    toast(error.message || "Unable to load your account.");
  }
}

// ============================================
// GIF COLLECTION
// ============================================

async function loadGifs() {
  if (!requireConfig()) return;

  $("gifGrid").innerHTML =
    '<div class="loading-card">Loading the collection...</div>';

  try {
    // No profiles(username) join. This avoids requiring
    // a foreign-key relationship between gifs and profiles.
    const { data, error } = await supabase
      .from("gifs")
      .select("id,slug,title,tags,file_url,created_at,user_id")
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) throw error;

    allGifs = Array.isArray(data) ? data : [];

    renderGifs();

  } catch (error) {
    console.error("GIF loading error:", error);

    $("gifGrid").innerHTML = `
      <div class="loading-card">
        Could not load GIFs.<br>
        ${escapeHTML(error.message || "Database error")}
      </div>
    `;

    $("resultCount").textContent = "Connection issue";
    $("emptyState").classList.add("hidden");
  }
}

function renderGifs() {
  if (!$("gifGrid")) return;

  const term = $("searchInput").value.trim().toLowerCase();

  let list = [...allGifs];

  if (filterMode === "recent") {
    list.sort(
      (a, b) => new Date(b.created_at) - new Date(a.created_at)
    );
  }

  if (filterMode === "mine") {
    list = list.filter(
      gif => currentUser && gif.user_id === currentUser.id
    );
  }

  if (term) {
    list = list.filter(gif => {
      const searchable = [
        gif.title || "",
        ...(Array.isArray(gif.tags) ? gif.tags : [])
      ].join(" ").toLowerCase();

      return searchable.includes(term);
    });
  }

  $("resultCount").textContent =
    `${list.length} GIF${list.length === 1 ? "" : "s"}`;

  $("galleryTitle").textContent =
    filterMode === "mine"
      ? "My uploads"
      : filterMode === "recent"
        ? "Recently added"
        : "Trending GIFs";

  $("gifGrid").innerHTML = list.map(gif => {
    const title = escapeHTML(gif.title || "Untitled GIF");
    const image = escapeHTML(gif.file_url || "");
    const slug = escapeHTML(gif.slug || "");

    if (!image || !slug) return "";

    return `
      <article class="gif-card">

        <a
          href="${getGifUrl(slug)}"
          aria-label="Open ${title}"
          style="text-decoration:none;color:inherit"
        >
          <div class="gif-image">

            <img
              loading="lazy"
              src="${image}"
              alt="${title}"
              onerror="this.style.display='none'"
            >

            <span class="gif-badge">GIF</span>

          </div>
        </a>

        <div class="gif-info">

          <div class="gif-title">${title}</div>

          <div class="gif-creator">
            by Loop user
          </div>

          <div class="gif-actions">

            <button
              class="mini-btn"
              data-copy="${slug}"
            >
              Copy link
            </button>

            <button
              class="mini-btn"
              data-embed="${slug}"
            >
              Embed
            </button>

          </div>

        </div>

      </article>
    `;
  }).join("");

  $("emptyState").classList.toggle("hidden", list.length > 0);
  $("gifGrid").classList.toggle("hidden", list.length === 0);
}

// ============================================
// CLIPBOARD
// ============================================

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast("Copied to clipboard");
  } catch {
    toast("Copy failed — copy the link manually.");
  }
}

// ============================================
// GIF UPLOAD
// ============================================

async function publishGif(file, title, tags) {
  if (!currentUser) {
    throw new Error("Please log in before uploading.");
  }

  if (
    !file ||
    (file.type !== "image/gif" &&
      !file.name.toLowerCase().endsWith(".gif"))
  ) {
    throw new Error("Please choose a GIF file.");
  }

  if (file.size > MAX_FILE_SIZE) {
    throw new Error("This GIF is larger than 20 MB.");
  }

  const slug = randomSlug();

  const path =
    `${currentUser.id}/${crypto.randomUUID()}.gif`;

  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, {
      contentType: "image/gif",
      cacheControl: "31536000",
      upsert: false
    });

  if (uploadError) throw uploadError;

  const { data: publicData } = supabase.storage
    .from(BUCKET)
    .getPublicUrl(path);

  if (!publicData?.publicUrl) {
    await supabase.storage.from(BUCKET).remove([path]);
    throw new Error("Could not create the public GIF URL.");
  }

  const { error: insertError } = await supabase
    .from("gifs")
    .insert({
      slug,
      title,
      tags,
      user_id: currentUser.id,
      file_path: path,
      file_url: publicData.publicUrl
    });

  if (insertError) {
    await supabase.storage.from(BUCKET).remove([path]);
    throw insertError;
  }

  return slug;
}

function openUpload() {
  if (!currentUser) {
    openAuth();

    setMessage(
      "authMessage",
      "Log in or create an account to upload GIFs."
    );

    return;
  }

  selectedFile = null;

  $("uploadForm").reset();
  $("previewWrap").classList.add("hidden");
  $("filePrompt").textContent = "Choose a GIF or drop it here";

  setMessage("uploadMessage", "");
  openModal("uploadModal");
}

function setSelectedFile(file) {
  if (!file) return;

  if (
    file.type !== "image/gif" &&
    !file.name.toLowerCase().endsWith(".gif")
  ) {
    setMessage("uploadMessage", "Please select a GIF file.", true);
    return;
  }

  if (file.size > MAX_FILE_SIZE) {
    setMessage("uploadMessage", "This GIF is larger than 20 MB.", true);
    return;
  }

  selectedFile = file;

  $("filePrompt").textContent = file.name;
  $("previewWrap").classList.remove("hidden");

  $("gifPreview").src = URL.createObjectURL(file);
}

// ============================================
// EVENT LISTENERS
// ============================================

$("authNav").addEventListener("click", openAuth);

$("switchAuth").addEventListener("click", () => {
  authMode = authMode === "login" ? "signup" : "login";
  updateAuthMode();
});

$("authForm").addEventListener("submit", async event => {
  event.preventDefault();

  if (!requireConfig()) return;

  const email = $("authEmail").value.trim();
  const password = $("authPassword").value;

  $("authSubmit").disabled = true;
  setMessage("authMessage", "Please wait...");

  try {
    if (authMode === "signup") {
      const username = $("authUsername").value.trim();

      if (!/^[a-zA-Z0-9_]{3,24}$/.test(username)) {
        throw new Error(
          "Username must be 3–24 letters, numbers, or underscores."
        );
      }

      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { username }
        }
      });

      if (error) throw error;

      if (data.session) {
        currentUser = data.session.user;

        toast("Account created");
        closeModal("authModal");

        await refreshAccountUI();
        await loadGifs();

      } else {
        setMessage(
          "authMessage",
          "Check your email to confirm your account, then log in."
        );
      }

    } else {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password
      });

      if (error) throw error;

      currentUser = data.user;

      closeModal("authModal");
      toast("You're logged in");

      await refreshAccountUI();
      await loadGifs();
    }

  } catch (error) {
    setMessage("authMessage", error.message, true);

  } finally {
    $("authSubmit").disabled = false;
  }
});

$("logoutBtn").addEventListener("click", async () => {
  const { error } = await supabase.auth.signOut();

  if (error) {
    toast(error.message);
    return;
  }

  currentUser = null;
  currentProfile = null;
  filterMode = "all";

  document.querySelectorAll(".chip").forEach(chip => {
    chip.classList.toggle("active", chip.dataset.filter === "all");
  });

  toast("Logged out");

  await refreshAccountUI();
  renderGifs();
});

$("uploadNav").addEventListener("click", openUpload);
$("heroUpload").addEventListener("click", openUpload);
$("emptyUpload").addEventListener("click", openUpload);

$("profileNav").addEventListener("click", () => {
  filterMode = "mine";

  document.querySelectorAll(".chip").forEach(chip => {
    chip.classList.toggle("active", chip.dataset.filter === "mine");
  });

  renderGifs();

  $("gallery").scrollIntoView({ behavior: "smooth" });
});

$("gifFile").addEventListener("change", event => {
  setSelectedFile(event.target.files[0]);
});

$("dropZone").addEventListener("dragover", event => {
  event.preventDefault();
  $("dropZone").style.borderColor = "var(--accent)";
});

$("dropZone").addEventListener("dragleave", () => {
  $("dropZone").style.borderColor = "";
});

$("dropZone").addEventListener("drop", event => {
  event.preventDefault();

  $("dropZone").style.borderColor = "";

  setSelectedFile(event.dataTransfer.files[0]);
});

$("uploadForm").addEventListener("submit", async event => {
  event.preventDefault();

  if (!requireConfig()) return;

  const title = $("gifTitle").value.trim();

  if (!title) {
    setMessage("uploadMessage", "Enter a GIF title.", true);
    return;
  }

  if (!selectedFile) {
    setMessage("uploadMessage", "Choose a GIF file first.", true);
    return;
  }

  const tags = $("gifTags").value
    .split(",")
    .map(tag => tag.trim().toLowerCase())
    .filter(Boolean)
    .slice(0, 10);

  $("uploadSubmit").disabled = true;
  $("uploadSubmit").textContent = "Uploading...";

  try {
    const slug = await publishGif(selectedFile, title, tags);

    closeModal("uploadModal");
    toast("Your GIF is live!");

    await loadGifs();

    window.location.href = getGifUrl(slug);

  } catch (error) {
    console.error("Upload error:", error);

    setMessage(
      "uploadMessage",
      error.message || "Upload failed.",
      true
    );

  } finally {
    $("uploadSubmit").disabled = false;
    $("uploadSubmit").textContent = "Publish GIF";
  }
});

// ============================================
// SEARCH AND FILTERS
// ============================================

$("searchInput").addEventListener("input", renderGifs);

document.querySelectorAll(".chip").forEach(chip => {
  chip.addEventListener("click", () => {
    filterMode = chip.dataset.filter;

    document.querySelectorAll(".chip").forEach(item => {
      item.classList.toggle("active", item === chip);
    });

    renderGifs();
  });
});

// ============================================
// GIF CARD ACTIONS
// ============================================

$("gifGrid").addEventListener("click", event => {
  const copy = event.target.closest("[data-copy]");
  const embed = event.target.closest("[data-embed]");

  if (copy) {
    copyText(getGifUrl(copy.dataset.copy));
  }

  if (embed) {
    const gifUrl = getGifUrl(embed.dataset.embed);

    copyText(
      `<iframe src="${gifUrl}" width="480" height="360" frameborder="0" allowfullscreen></iframe>`
    );
  }
});

// ============================================
// MODALS
// ============================================

document.querySelectorAll("[data-close]").forEach(button => {
  button.addEventListener("click", () => {
    closeModal(button.dataset.close);
  });
});

document.querySelectorAll(".modal-backdrop").forEach(backdrop => {
  backdrop.addEventListener("click", event => {
    if (event.target === backdrop) {
      closeModal(backdrop.id);
    }
  });
});

// ============================================
// NAVIGATION
// ============================================

$("exploreBtn").addEventListener("click", () => {
  $("gallery").scrollIntoView({ behavior: "smooth" });
});

// ============================================
// STARTUP
// ============================================

$("year").textContent = new Date().getFullYear();

loadSession();
