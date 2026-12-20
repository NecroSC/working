// Add your Supabase project URL and publishable (anon) key here.
const SUPABASE_URL = "https://wivtksrlwccvgjtzhqvb.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_B_H0joJ3jYapm-FckKJCGQ_upKgEUtg";
const BUCKET = "gif-files";
const MAX_FILE_SIZE = 20 * 1024 * 1024;

const configured = SUPABASE_URL.startsWith("https://") && !SUPABASE_URL.includes("YOUR_") && !SUPABASE_ANON_KEY.includes("YOUR_");
const supabase = configured ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

const $ = (id) => document.getElementById(id);
let currentUser = null, currentProfile = null, allGifs = [], filterMode = "all", authMode = "login", selectedFile = null;

function toast(message){const el=$("toast");el.textContent=message;el.classList.add("show");setTimeout(()=>el.classList.remove("show"),2600)}
function setMessage(id,message,isError=false){const el=$(id);el.textContent=message;el.style.color=isError?"#ff8585":"var(--accent)"}
function openModal(id){$(id).classList.remove("hidden")}
function closeModal(id){$(id).classList.add("hidden")}
function escapeHTML(s=""){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function randomSlug(){const chars="abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";let out="";for(let i=0;i<8;i++)out+=chars[Math.floor(Math.random()*chars.length)];return out}
function requireConfig(){if(!supabase){toast("Add your Supabase settings in app.js first.");return false}return true}
function openAuth(){authMode="login";updateAuthMode();openModal("authModal")}
function updateAuthMode(){
  const signup=authMode==="signup";
  $("authTitle").textContent=signup?"Create your account.":"Welcome back.";
  $("authSubtitle").textContent=signup?"Join the community and share your GIFs.":"Log in to upload and manage your GIFs.";
  $("authSubmit").textContent=signup?"Create account":"Log in";
  $("usernameField").classList.toggle("hidden",!signup);
  $("authUsername").required=signup;
  $("switchText").textContent=signup?"Already have an account?":"New to Loop?";
  $("switchAuth").textContent=signup?"Log in":"Create an account";
  setMessage("authMessage","");
}
async function loadSession(){
  if(!requireConfig()) { $("resultCount").textContent="Setup required"; $("gifGrid").innerHTML='<div class="loading-card">Connect your Supabase project to load GIFs. See SETUP.md.</div>'; return; }
  const {data:{session}}=await supabase.auth.getSession();
  currentUser=session?.user||null;
  await refreshAccountUI();
  supabase.auth.onAuthStateChange((_event,session)=>{currentUser=session?.user||null;setTimeout(refreshAccountUI,0)});
  await loadGifs();
}
async function refreshAccountUI(){
  $("authNav").classList.toggle("hidden",!!currentUser);
  $("accountMenu").classList.toggle("hidden",!currentUser);
  $("uploadNav").textContent=currentUser?"Upload":"Upload";
  if(currentUser){
    const {data}=await supabase.from("profiles").select("username").eq("id",currentUser.id).maybeSingle();
    currentProfile=data;
  }else currentProfile=null;
}
async function loadGifs(){
  $("gifGrid").innerHTML='<div class="loading-card">Loading the collection...</div>';
  let query=supabase.from("gifs").select("id,slug,title,tags,file_url,created_at,user_id,profiles(username)").order("created_at",{ascending:false}).limit(100);
  const {data,error}=await query;
  if(error){$("gifGrid").innerHTML='<div class="loading-card">Could not load GIFs. Check your database setup.</div>';$("resultCount").textContent="Connection issue";return}
  allGifs=data||[];renderGifs();
}
function renderGifs(){
  const term=$("searchInput").value.trim().toLowerCase();
  let list=[...allGifs];
  if(filterMode==="recent")list=list.sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
  if(filterMode==="mine")list=list.filter(g=>currentUser&&g.user_id===currentUser.id);
  if(term)list=list.filter(g=>(g.title+" "+(g.tags||[]).join(" ")+" "+(g.profiles?.username||"")).toLowerCase().includes(term));
  $("resultCount").textContent=`${list.length} GIF${list.length===1?"":"s"}`;
  $("galleryTitle").textContent=filterMode==="mine"?"My uploads":filterMode==="recent"?"Recently added":"Trending GIFs";
  $("gifGrid").innerHTML=list.map(g=>`
    <article class="gif-card">
      <a href="/${encodeURIComponent(g.slug)}" aria-label="Open ${escapeHTML(g.title)}" style="text-decoration:none;color:inherit">
        <div class="gif-image"><img loading="lazy" src="${escapeHTML(g.file_url)}" alt="${escapeHTML(g.title)}"><span class="gif-badge">GIF</span></div>
      </a>
      <div class="gif-info">
        <div class="gif-title">${escapeHTML(g.title)}</div>
        <div class="gif-creator">by ${escapeHTML(g.profiles?.username||"Loop user")}</div>
        <div class="gif-actions"><button class="mini-btn" data-copy="${escapeHTML(g.slug)}">Copy link</button><button class="mini-btn" data-embed="${escapeHTML(g.slug)}">Embed</button></div>
      </div>
    </article>`).join("");
  $("emptyState").classList.toggle("hidden",list.length>0);
  $("gifGrid").classList.toggle("hidden",list.length===0);
}
async function copyText(text){try{await navigator.clipboard.writeText(text);toast("Copied to clipboard")}catch{toast("Copy failed — copy the link from your address bar")}}
async function publishGif(file,title,tags){
  if(!currentUser)throw new Error("Please log in before uploading.");
  if(!file||file.type!=="image/gif"&&!file.name.toLowerCase().endsWith(".gif"))throw new Error("Please choose a GIF file.");
  if(file.size>MAX_FILE_SIZE)throw new Error("This GIF is larger than 20 MB.");
  const slug=randomSlug(),path=`${currentUser.id}/${crypto.randomUUID()}.gif`;
  const {error:uploadError}=await supabase.storage.from(BUCKET).upload(path,file,{contentType:"image/gif",cacheControl:"31536000",upsert:false});
  if(uploadError)throw uploadError;
  const {data:{publicUrl}}=supabase.storage.from(BUCKET).getPublicUrl(path);
  const {error:insertError}=await supabase.from("gifs").insert({slug,title,tags,user_id:currentUser.id,file_path:path,file_url:publicUrl});
  if(insertError){await supabase.storage.from(BUCKET).remove([path]);throw insertError}
  return slug;
}

$("authNav").addEventListener("click",openAuth);
$("switchAuth").addEventListener("click",()=>{authMode=authMode==="login"?"signup":"login";updateAuthMode()});
$("authForm").addEventListener("submit",async e=>{
  e.preventDefault();if(!requireConfig())return;
  const email=$("authEmail").value.trim(),password=$("authPassword").value;
  $("authSubmit").disabled=true;setMessage("authMessage","Please wait...");
  try{
    if(authMode==="signup"){
      const username=$("authUsername").value.trim();
      if(!/^[a-zA-Z0-9_]{3,24}$/.test(username))throw new Error("Username must be 3–24 letters, numbers, or underscores.");
      const {data,error}=await supabase.auth.signUp({email,password,options:{data:{username}}});
      if(error)throw error;
      if(data.session){toast("Account created");closeModal("authModal");await refreshAccountUI();await loadGifs()}
      else setMessage("authMessage","Check your email to confirm your account, then log in.");
    }else{
      const {error}=await supabase.auth.signInWithPassword({email,password});if(error)throw error;
      closeModal("authModal");toast("You're logged in");await refreshAccountUI();await loadGifs();
    }
  }catch(err){setMessage("authMessage",err.message,true)}finally{$("authSubmit").disabled=false}
});
$("logoutBtn").addEventListener("click",async()=>{await supabase.auth.signOut();toast("Logged out");filterMode="all";await refreshAccountUI();renderGifs()});
function openUpload(){if(!currentUser){openAuth();setMessage("authMessage","Log in or create an account to upload GIFs.");return}selectedFile=null;$("uploadForm").reset();$("previewWrap").classList.add("hidden");$("filePrompt").textContent="Choose a GIF or drop it here";setMessage("uploadMessage","");openModal("uploadModal")}
$("uploadNav").addEventListener("click",openUpload);$("heroUpload").addEventListener("click",openUpload);$("emptyUpload").addEventListener("click",openUpload);
$("profileNav").addEventListener("click",()=>{filterMode="mine";document.querySelectorAll(".chip").forEach(c=>c.classList.toggle("active",c.dataset.filter==="mine"));renderGifs();$("gallery").scrollIntoView({behavior:"smooth"})});
$("gifFile").addEventListener("change",e=>setSelectedFile(e.target.files[0]));
function setSelectedFile(file){if(!file)return;selectedFile=file;$("filePrompt").textContent=file.name;$("previewWrap").classList.remove("hidden");$("gifPreview").src=URL.createObjectURL(file)}
$("dropZone").addEventListener("dragover",e=>{e.preventDefault();$("dropZone").style.borderColor="var(--accent)"});
$("dropZone").addEventListener("drop",e=>{e.preventDefault();setSelectedFile(e.dataTransfer.files[0])});
$("uploadForm").addEventListener("submit",async e=>{
  e.preventDefault();if(!requireConfig())return;
  const title=$("gifTitle").value.trim();if(!selectedFile){setMessage("uploadMessage","Choose a GIF file first.",true);return}
  const tags=$("gifTags").value.split(",").map(t=>t.trim().toLowerCase()).filter(Boolean).slice(0,10);
  $("uploadSubmit").disabled=true;$("uploadSubmit").textContent="Uploading...";
  try{const slug=await publishGif(selectedFile,title,tags);closeModal("uploadModal");toast("Your GIF is live!");await loadGifs();location.href="/"+slug}
  catch(err){setMessage("uploadMessage",err.message||"Upload failed.",true)}
  finally{$("uploadSubmit").disabled=false;$("uploadSubmit").textContent="Publish GIF"}
});
$("searchInput").addEventListener("input",renderGifs);
document.querySelectorAll(".chip").forEach(chip=>chip.addEventListener("click",()=>{filterMode=chip.dataset.filter;document.querySelectorAll(".chip").forEach(c=>c.classList.toggle("active",c===chip));renderGifs()}));
$("gifGrid").addEventListener("click",e=>{
  const copy=e.target.closest("[data-copy]");const embed=e.target.closest("[data-embed]");
  if(copy)copyText(location.origin+"/"+copy.dataset.copy);
  if(embed)copyText(`<img src="${location.origin}/${embed.dataset.embed}" alt="GIF" />`);
});
document.querySelectorAll("[data-close]").forEach(btn=>btn.addEventListener("click",()=>closeModal(btn.dataset.close)));
document.querySelectorAll(".modal-backdrop").forEach(back=>back.addEventListener("click",e=>{if(e.target===back)closeModal(back.id)}));
$("exploreBtn").addEventListener("click",()=>$("gallery").scrollIntoView({behavior:"smooth"}));
$("year").textContent=new Date().getFullYear();
loadSession();
