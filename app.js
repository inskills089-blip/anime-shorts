"use strict";
(function () {
  const L = window.Lib, CFG = window.SITE || {};
  const $ = id => document.getElementById(id);
  if (!L) { const m = $("status"); if (m) m.textContent = "Could not start. Please reload the page."; return; }

  const API = "https://graphql.anilist.co";
  const GENRES = ["Action","Adventure","Comedy","Drama","Fantasy","Horror","Mystery","Romance","Sci-Fi","Slice of Life","Sports"];
  const PLATFORMS = [
    ["Crunchyroll","https://www.crunchyroll.com"], ["Netflix","https://www.netflix.com"],
    ["Amazon Prime Video","https://www.primevideo.com"], ["Hotstar","https://www.hotstar.com"],
    ["YouTube","https://www.youtube.com"], ["Disney Plus","https://www.disneyplus.com"],
    ["Bilibili TV","https://www.bilibili.tv"], ["HIDIVE","https://www.hidive.com"],
    ["Hulu","https://www.hulu.com"], ["Tubi TV","https://tubitv.com"]
  ];
  const F = `id title{romaji english} coverImage{large} bannerImage description(asHtml:false)
    averageScore episodes format status seasonYear startDate{year month day} genres trailer{id site}
    externalLinks{site url type} isAdult`;
  const QUERY = `query($page:Int,$search:String,$genre:String,$lic:Int,$sort:[MediaSort],$pop:Int,$year:Int){
    Page(page:$page,perPage:24){pageInfo{hasNextPage}
      media(type:ANIME,isAdult:false,search:$search,genre:$genre,licensedById:$lic,sort:$sort,popularity_greater:$pop,seasonYear:$year){${F}}}}`;
  const SCHED_Q = `query($page:Int,$from:Int,$to:Int){
    Page(page:$page,perPage:40){pageInfo{hasNextPage}
      airingSchedules(airingAt_greater:$from,airingAt_lesser:$to,sort:TIME){airingAt episode media{${F}}}}}`;
  const SIM_Q = `query($id:Int){Media(id:$id){recommendations(perPage:12,sort:RATING_DESC){nodes{mediaRecommendation{${F}}}}}}`;
  const SRC_Q = `{ ExternalLinkSourceCollection(type:STREAMING, mediaType:ANIME){ id site color } }`;
  const MIN = 60000;

  const grid = $("grid"), sched = $("sched"), statusEl = $("status"), moreBtn = $("more"), dlg = $("dlg"), vdlg = $("vdlg"),
        tiles = $("tiles"), qEl = $("q"), chipsEl = $("chips"), simWrap = $("simWrap"), simBox = $("simBox"),
        tools = $("tools"), yr = $("yr"), profile = $("profile"), foot = $("foot"), watchBox = $("watchBox"), retry = $("retry");
  const state = { view: "home", page: 1, q: "", genre: "", platform: null, busy: false, tok: 0, sources: null, lastDay: "" };
  const TZ = (function () { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { return ""; } })();
  const rand = n => Math.floor(Math.random() * n);
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  /* ---------- Visitor counter (config.js mein naam likho) ---------- */
  if (/^[A-Za-z0-9-]{2,40}$/.test(CFG.goatcounter || "")) {
    const s = document.createElement("script");
    s.async = true; s.src = "https://gc.zgo.at/count.js";
    s.dataset.goatcounter = "https://" + CFG.goatcounter + ".goatcounter.com/count";
    document.head.append(s);
  }

  /* ---------- Errors ---------- */
  let retryFn = null, crashed = false;
  const friendly = e => {
    if (typeof navigator !== "undefined" && navigator.onLine === false) return "You seem to be offline. Check your connection.";
    const m = String((e && e.message) || "");
    if (m.indexOf("429") >= 0) return "Too many requests right now. Please wait a moment and try again.";
    if (m.indexOf("timeout") >= 0) return "The server is slow right now. Please try again.";
    return "Something went wrong while loading. Please try again.";
  };
  function fail(e, fn) {
    console.error(e);
    statusEl.textContent = friendly(e);
    retryFn = fn; retry.hidden = !fn;
  }
  function clearStatus(msg) { statusEl.textContent = msg || ""; retry.hidden = true; retryFn = null; }
  retry.addEventListener("click", () => { const f = retryFn; if (f) f(); });
  window.addEventListener("error", ev => { if (!ev.error) return; console.error(ev.error); if (crashed) return; crashed = true; fail(new Error("crash"), () => location.reload()); });
  window.addEventListener("unhandledrejection", ev => { console.error(ev.reason); });

  /* ---------- Network: cache + timeout + retry ---------- */
  let sess = null;
  try { sess = window.sessionStorage; } catch (e) {}
  const cache = sess ? L.makeCache(sess, Date.now) : null;
  const inflight = new Map();

  async function request(query, variables) {
    let last;
    for (let i = 0; i < 3; i++) {
      const ctl = new AbortController();
      const to = setTimeout(() => ctl.abort(), 12000);
      try {
        const r = await fetch(API, {
          method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ query, variables }), signal: ctl.signal
        });
        clearTimeout(to);
        if (r.status === 429 || r.status >= 500) {
          last = new Error("HTTP " + r.status);
          if (i < 2) await sleep(L.backoff(i, Number(r.headers.get("Retry-After")) || 0, Math.random()));
          continue;
        }
        const j = await r.json().catch(() => null);
        if (!r.ok || !j || j.errors) {
          const err = new Error("HTTP " + r.status + (j && j.errors && j.errors[0] ? ": " + j.errors[0].message : ""));
          err.fatal = true; throw err;
        }
        return j.data;
      } catch (e) {
        clearTimeout(to);
        if (e.fatal) throw e;
        last = e && e.name === "AbortError" ? new Error("timeout") : e;
        if (i < 2) await sleep(L.backoff(i, 0, Math.random()));
      }
    }
    throw last || new Error("network error");
  }
  function gql(query, variables, ttl) {
    const key = L.hash(query + JSON.stringify(variables || {}));
    const hit = ttl && cache ? cache.get(key) : null;
    if (hit) return Promise.resolve(hit);
    if (inflight.has(key)) return inflight.get(key);
    const p = request(query, variables).then(d => { if (ttl && cache) cache.set(key, d, ttl); return d; })
      .finally(() => inflight.delete(key));
    inflight.set(key, p);
    return p;
  }

  /* ---------- Saved anime + profile (is browser mein) ---------- */
  const ls = (function () { try { return window.localStorage; } catch (e) { return null; } })();
  function readJSON(k, d) { try { const v = JSON.parse(ls.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function writeJSON(k, v) { try { ls.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  const getList = () => { const a = readJSON("ainxsi_list", []); return Array.isArray(a) ? a.map(L.sanitize).filter(Boolean).slice(0, 200) : []; };
  const isSaved = id => getList().some(x => x.id === id);
  function toggleSave(m) {
    let a = getList();
    if (a.some(x => x.id === m.id)) a = a.filter(x => x.id !== m.id); else a.unshift(m);
    if (!writeJSON("ainxsi_list", a.slice(0, 200))) statusEl.textContent = "Could not save. Your browser storage may be full or blocked.";
  }
  const AV = ["⚡","🦊","🌸","🐉"];
  const AVC = [["#8b7cff","#4a3fd1"],["#ff9a56","#e8505b"],["#ff8fb8","#c84b9a"],["#34d399","#0f766e"]];
  function avatarUrl(i) {
    const c = AVC[i] || AVC[0];
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + c[0] + '"/><stop offset="1" stop-color="' + c[1] + '"/></linearGradient></defs><rect width="100" height="100" fill="url(#g)"/><text x="50" y="66" font-size="52" text-anchor="middle">' + (AV[i] || AV[0]) + '</text></svg>';
    return "data:image/svg+xml," + encodeURIComponent(svg);
  }
  function getProfile() {
    const p = readJSON("ainxsi_profile", {});
    const name = p && typeof p.name === "string" ? p.name.slice(0, 24) : "";
    const a = p && typeof p.avatar === "string" ? p.avatar : "av:0";
    const ok = /^av:[0-3]$/.test(a) || /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(a);
    return { name, avatar: ok ? a : "av:0" };
  }
  const avatarSrc = p => p.avatar.indexOf("av:") === 0 ? avatarUrl(+p.avatar.slice(3)) : p.avatar;
  function initProfile() {
    const p = getProfile();
    $("avatar").src = avatarSrc(p);
    $("pname").value = p.name;
    AV.forEach((_, i) => {
      const b = h("button"); b.type = "button"; b.setAttribute("aria-label", "Avatar " + (i + 1));
      const im = h("img"); im.src = avatarUrl(i); im.alt = "";
      b.append(im);
      b.addEventListener("click", () => { const q = getProfile(); q.avatar = "av:" + i; writeJSON("ainxsi_profile", q); $("avatar").src = avatarUrl(i); });
      $("avs").append(b);
    });
    $("pname").addEventListener("input", e => { const q = getProfile(); q.name = String(e.target.value).slice(0, 24); writeJSON("ainxsi_profile", q); });
    $("photo").addEventListener("change", e => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      if (!/^image\//.test(f.type) || f.size > 10 * 1024 * 1024) { statusEl.textContent = "Please choose an image smaller than 10 MB."; return; }
      const url = URL.createObjectURL(f), img = new Image();
      img.onload = () => {
        const c = document.createElement("canvas"); c.width = c.height = 160;
        const s = Math.min(img.width, img.height);
        c.getContext("2d").drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 160, 160);
        const q = getProfile(); q.avatar = c.toDataURL("image/jpeg", 0.85);
        if (writeJSON("ainxsi_profile", q)) $("avatar").src = q.avatar; else statusEl.textContent = "Could not save the photo.";
        URL.revokeObjectURL(url);
      };
      img.onerror = () => { URL.revokeObjectURL(url); statusEl.textContent = "That photo could not be opened."; };
      img.src = url;
    });
  }

  /* ---------- Cards ---------- */
  function makeHeart(m) {
    const hb = h("button", "heart"); hb.type = "button";
    const u = () => {
      const s = isSaved(m.id);
      hb.textContent = s ? "♥" : "♡";
      hb.setAttribute("aria-pressed", String(s));
      hb.setAttribute("aria-label", s ? "Remove from saved" : "Save anime");
    };
    u();
    hb.addEventListener("click", () => { toggleSave(m); u(); if (state.view === "profile" && !dlg.open) renderProfile(); });
    return hb;
  }
  /* Rating badge sirf Top section mein (showScore) */
  function makeCard(m, showDate, showScore) {
    const w = h("div", "card");
    const b = h("button", "open"); b.type = "button";
    const img = h("img"); img.src = m.coverImage.large; img.alt = L.nameOf(m); img.loading = "lazy";
    const sm = h("small", null, showDate ? "Starts " + L.fmtDate(m.startDate) : [m.format, m.seasonYear].filter(Boolean).join(" · "));
    b.append(img, h("h2", null, L.nameOf(m)), sm);
    b.addEventListener("click", () => openDetails(m));
    w.append(b, makeHeart(m));
    if (showScore && m.averageScore) w.append(h("span", "score", (m.averageScore / 10).toFixed(1)));
    return w;
  }
  const clean = html => { try { return new DOMParser().parseFromString(html || "", "text/html").body.textContent.trim(); } catch (e) { return ""; } };
  const clampPage = n => Math.max(1, Math.min(n, 50));

  const yearMode = () => state.view === "search" && !state.q && yr.value !== "week";
  const weekMode = () => state.view === "search" && !state.q && yr.value === "week";

  async function load(reset) {
    const top = state.view === "top" && !state.q, home = state.view === "home" && !state.q;
    if (reset) {
      state.tok++; state.busy = false; grid.replaceChildren(); moreBtn.hidden = true;
      state.page = top ? 1 + rand(8) : home ? 1 + rand(6) : 1;
    }
    if (state.busy) return;
    const tok = state.tok;
    state.busy = true; clearStatus("Loading…");
    try {
      const base = top ? "SCORE_DESC" : (yearMode() || state.platform) ? "POPULARITY_DESC" : "TRENDING_DESC";
      const vars = { page: clampPage(state.page), sort: [state.q ? "SEARCH_MATCH" : base] };
      if (state.q) vars.search = state.q;
      if (state.view === "home" && state.genre) vars.genre = state.genre;
      if (state.platform) vars.lic = state.platform.id;
      if (top) vars.pop = 30000;
      if (yearMode()) vars.year = +yr.value;
      const d = await gql(QUERY, vars, 10 * MIN);
      if (tok !== state.tok) return;
      const items = d.Page.media.map(L.sanitize).filter(Boolean);
      if (home) L.shuffle(items);
      const sd = yearMode(), ss = state.view === "top";
      items.forEach(m => grid.append(makeCard(m, sd, ss)));
      clearStatus(grid.children.length ? "" : "No anime found.");
      moreBtn.hidden = !d.Page.pageInfo.hasNextPage;
    } catch (e) {
      if (tok !== state.tok) return;
      fail(e, () => load(!grid.children.length));
    }
    state.busy = false;
  }

  /* ---------- Watch tab ---------- */
  const VIDEOS = (Array.isArray(window.VIDEOS) ? window.VIDEOS : []).map(L.validVideo).filter(Boolean);
  function renderWatch() {
    watchBox.replaceChildren();
    if (!VIDEOS.length) { watchBox.append(h("p", "note", "No videos yet. Check back soon.")); return; }
    VIDEOS.forEach(v => {
      const b = h("button", "vid"); b.type = "button";
      const t = h("div", "vthumb");
      const src = v.file ? v.poster : "https://i.ytimg.com/vi/" + v.id + "/maxresdefault.jpg";
      if (src) {
        const img = h("img"); img.alt = v.title; img.loading = "lazy"; img.src = src;
        if (!v.file) img.addEventListener("error", () => { img.src = "https://i.ytimg.com/vi/" + v.id + "/hqdefault.jpg"; }, { once: true });
        t.append(img);
      }
      t.append(h("span", null, "▶"));
      b.append(t, h("h2", null, v.title));
      b.addEventListener("click", () => {
        const x = h("button", "x", "✕"); x.type = "button"; x.setAttribute("aria-label", "Close");
        x.addEventListener("click", () => vdlg.close());
        let media;
        if (v.file) {
          media = h("video"); media.src = v.file; media.controls = true; media.autoplay = true; media.playsInline = true;
          if (v.poster) media.poster = v.poster;
        } else {
          media = h("iframe"); media.src = "https://www.youtube.com/embed/" + v.id + "?autoplay=1";
          media.allow = "autoplay; encrypted-media; fullscreen"; media.allowFullscreen = true; media.title = v.title;
        }
        vdlg.replaceChildren(x, media); vdlg.showModal();
      });
      watchBox.append(b);
    });
  }
  vdlg.addEventListener("click", e => { if (e.target === vdlg) vdlg.close(); });
  vdlg.addEventListener("close", () => vdlg.replaceChildren());

  /* ---------- Airing schedule ---------- */
  function addRow(s) {
    const dt = new Date(s.airingAt * 1000), key = dt.toDateString();
    if (key !== state.lastDay) {
      state.lastDay = key;
      sched.append(h("h2", "day", dt.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" })));
    }
    const m = s.media;
    const b = h("button", "ep"); b.type = "button";
    const img = h("img"); img.src = m.coverImage.large; img.alt = ""; img.loading = "lazy";
    const n = h("div", "n");
    n.append(h("b", null, L.nameOf(m)), h("small", null, "Episode " + s.episode + " · " + L.eta(s.airingAt, Date.now())));
    b.append(h("div", "t", dt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })), img, n);
    b.addEventListener("click", () => openDetails(m));
    sched.append(b);
  }
  async function loadSchedule(reset) {
    if (reset) {
      state.tok++; state.page = 1; state.busy = false; state.lastDay = "";
      sched.replaceChildren(); moreBtn.hidden = true;
      sched.append(h("p", "tz", "Times shown in your local time (" + TZ + ")"));
    }
    if (state.busy) return;
    const tok = state.tok;
    state.busy = true; clearStatus("Loading schedule…");
    try {
      const from = Math.floor(Date.now() / 1000 / 300) * 300;
      const d = await gql(SCHED_Q, { page: clampPage(state.page), from, to: from + 7 * 86400 }, 2 * MIN);
      if (tok !== state.tok) return;
      d.Page.airingSchedules.forEach(s => { const m = L.sanitize(s && s.media); if (m && typeof s.airingAt === "number") addRow({ airingAt: s.airingAt, episode: s.episode, media: m }); });
      clearStatus(sched.children.length > 1 ? "" : "No episodes scheduled.");
      moreBtn.hidden = !d.Page.pageInfo.hasNextPage;
    } catch (e) {
      if (tok !== state.tok) return;
      fail(e, () => loadSchedule(sched.children.length <= 1));
    }
    state.busy = false;
  }

  /* ---------- Similar + profile ---------- */
  async function loadSimilar(id, box) {
    box.textContent = "Loading…";
    try {
      const d = await gql(SIM_Q, { id }, 30 * MIN);
      const items = d.Media.recommendations.nodes.map(n => L.sanitize(n && n.mediaRecommendation)).filter(Boolean);
      box.replaceChildren(...items.map(m => makeCard(m)));
      if (!items.length) box.textContent = "No similar anime found.";
    } catch (e) { box.textContent = "Could not load similar anime."; }
  }
  function renderProfile() {
    const list = getList();
    profile.hidden = false; grid.hidden = false; sched.hidden = true;
    $("savedTitle").hidden = false; $("savedTitle").textContent = "Saved anime (" + list.length + ")";
    grid.replaceChildren(...list.map(m => makeCard(m)));
    clearStatus(list.length ? "" : "Nothing saved yet. Tap the small heart on any anime to save it.");
    simWrap.hidden = !list.length;
    if (list.length) { $("simTitle").textContent = "Similar to " + L.nameOf(list[0]); loadSimilar(list[0].id, simBox); }
  }

  /* ---------- Platforms ---------- */
  async function loadSources() {
    if (state.sources) return;
    const d = await gql(SRC_Q, {}, 60 * MIN);
    const all = d.ExternalLinkSourceCollection || [];
    state.sources = PLATFORMS.map(p => {
      const s = all.find(x => x && typeof x.site === "string" && x.site.toLowerCase() === p[0].toLowerCase());
      return s ? { id: s.id, name: s.site, url: p[1], color: s.color } : null;
    }).filter(Boolean);
  }
  function renderTiles() {
    tiles.replaceChildren();
    clearStatus(state.sources.length ? "" : "No platform found.");
    state.sources.forEach(p => {
      const b = h("button", "tile", p.name); b.type = "button";
      if (/^#[0-9a-f]{6}$/i.test(p.color || "")) b.style.borderColor = p.color;
      b.addEventListener("click", () => { state.platform = p; setView("platforms", true); });
      tiles.append(b);
    });
  }

  /* ---------- Views ---------- */
  function setTitle() {
    const v = state.view, q = state.q;
    $("title").textContent =
      v === "home" ? (q ? 'Results for "' + q + '"' : state.genre || "Trending now") :
      v === "top" ? (q ? 'Top results for "' + q + '"' : "Top rated anime") :
      v === "platforms" ? (state.platform ? "Anime on " + state.platform.name : "Watch on your platform") :
      v === "search" ? (q ? 'Results for "' + q + '"' : yr.value === "week" ? "Airing this week" : "Anime of " + yr.value) :
      v === "watch" ? "Watch" : "Profile";
  }
  function refresh() {
    if (weekMode()) { grid.hidden = true; sched.hidden = false; grid.replaceChildren(); loadSchedule(true); }
    else { grid.hidden = false; sched.hidden = true; sched.replaceChildren(); load(true); }
  }
  const VIEWS = ["home", "platforms", "top", "watch", "search", "profile"];
  async function setView(v, keepPlatform) {
    if (VIEWS.indexOf(v) < 0) v = "home";
    state.view = v;
    if (!keepPlatform) state.platform = null;
    state.q = ""; qEl.value = ""; state.tok++; state.busy = false;
    if (v === "search") yr.value = "week";
    try { history.replaceState(null, "", "#" + v); } catch (e) {}
    document.querySelectorAll("#nav button").forEach(b => {
      if (b.dataset.v === v) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    });
    const pickPlat = v === "platforms" && !state.platform, plat = v === "platforms" && !!state.platform;
    qEl.hidden = v !== "home"; chipsEl.hidden = v !== "home";
    tiles.hidden = !pickPlat; watchBox.hidden = v !== "watch";
    tools.hidden = !(plat || v === "top" || v === "search");
    yr.hidden = v !== "search"; $("back").hidden = !plat; $("open").hidden = !plat;
    foot.hidden = v !== "platforms";
    profile.hidden = true; $("savedTitle").hidden = true; simWrap.hidden = true; sched.hidden = true; grid.hidden = false;
    grid.replaceChildren(); sched.replaceChildren(); moreBtn.hidden = true; clearStatus("");
    qEl.placeholder = plat ? "Search in " + state.platform.name + "…" : v === "top" ? "Search top rated…" : "Search anime…";
    setTitle(); window.scrollTo(0, 0);
    if (v === "watch") { grid.hidden = true; renderWatch(); return; }
    if (v === "profile") { renderProfile(); return; }
    if (pickPlat) {
      clearStatus("Loading platforms…");
      try { await loadSources(); if (state.view === "platforms" && !state.platform) renderTiles(); }
      catch (e) { fail(e, () => setView("platforms")); }
      return;
    }
    if (plat) { $("open").href = L.safeUrl(state.platform.url) || "#"; $("open").textContent = "Open " + state.platform.name + " ↗"; }
    refresh();
  }

  document.querySelectorAll("#nav button").forEach(b => b.addEventListener("click", () => setView(b.dataset.v)));
  $("back").addEventListener("click", () => setView("platforms"));
  $("sbtn").addEventListener("click", () => {
    qEl.hidden = !qEl.hidden;
    if (qEl.hidden) { if (state.q) { qEl.value = ""; state.q = ""; setTitle(); refresh(); } }
    else qEl.focus();
  });
  yr.addEventListener("change", () => { setTitle(); refresh(); });

  function more() { state.page++; if (weekMode()) loadSchedule(false); else load(false); }
  moreBtn.addEventListener("click", () => { if (!state.busy) more(); });
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(es => { if (es[0].isIntersecting && !moreBtn.hidden && !state.busy) more(); }, { rootMargin: "200px" }).observe(moreBtn);
  }
  let timer;
  qEl.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(() => { state.q = qEl.value.trim().slice(0, 100); setTitle(); refresh(); }, 400);
  });

  function addChip(label, value) {
    const c = h("button", "chip", label); c.type = "button"; c.dataset.v = value;
    c.setAttribute("aria-pressed", value === state.genre ? "true" : "false");
    c.addEventListener("click", () => {
      state.genre = value;
      chipsEl.querySelectorAll(".chip").forEach(x => x.setAttribute("aria-pressed", x === c ? "true" : "false"));
      setTitle(); load(true);
    });
    chipsEl.append(c);
  }
  addChip("All", ""); GENRES.forEach(g => addChip(g, g));
  yr.append(new Option("This week", "week"));
  for (let y = 2027; y >= 2000; y--) yr.append(new Option(String(y), String(y)));

  /* ---------- Details dialog ---------- */
  function openDetails(m) {
    dlg.replaceChildren();
    const hero = h("div", "hero");
    hero.style.backgroundImage = L.cssUrl(m.bannerImage || m.coverImage.large);
    const x = h("button", "x", "✕"); x.type = "button"; x.setAttribute("aria-label", "Close");
    x.addEventListener("click", () => dlg.close());
    const heart = makeHeart(m);
    hero.append(x, heart);
    if (m.trailer) {
      const t = h("button", "trailer", "▶ Play trailer"); t.type = "button";
      t.addEventListener("click", () => {
        const f = h("iframe"); f.src = "https://www.youtube.com/embed/" + m.trailer.id + "?autoplay=1";
        f.allow = "autoplay; encrypted-media; fullscreen"; f.allowFullscreen = true; f.title = L.nameOf(m) + " trailer";
        hero.replaceChildren(f, x, heart); hero.style.backgroundImage = "none";
      });
      hero.append(t);
    }
    const info = h("div", "info");
    const meta = h("p", "meta", [m.format, m.startDate.year ? "Starts " + L.fmtDate(m.startDate) : m.seasonYear,
      m.episodes ? m.episodes + " episodes" : null,
      state.view === "top" && m.averageScore ? "Score " + (m.averageScore / 10).toFixed(1) : null].filter(Boolean).join(" · "));
    const tags = h("div", "tags"); m.genres.forEach(g => tags.append(h("span", null, g)));
    const box = h(m.externalLinks.length ? "div" : "p", m.externalLinks.length ? "watch" : "note");
    if (m.externalLinks.length) m.externalLinks.forEach(l => { const a = h("a", null, l.site); a.href = l.url; a.target = "_blank"; a.rel = "noopener noreferrer"; box.append(a); });
    else box.textContent = "No official streaming link is listed for this title yet.";
    const rail = h("div", "rail");
    info.append(h("h2", null, L.nameOf(m)), meta, tags, h("p", "desc", clean(m.description) || "No description available."),
      h("h3", null, "Where to watch"), box, h("h3", null, "Similar anime"), rail);
    dlg.append(hero, info);
    if (!dlg.open) dlg.showModal();
    dlg.scrollTop = 0;
    loadSimilar(m.id, rail);
  }
  dlg.addEventListener("click", e => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener("close", () => { dlg.replaceChildren(); if (state.view === "profile") renderProfile(); });

  /* ---------- Start ---------- */
  initProfile();
  const start = location.hash.slice(1) === "mylist" ? "profile" : location.hash.slice(1);
  setView(VIEWS.indexOf(start) >= 0 ? start : "home");
})();
