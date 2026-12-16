/* Chhote helper functions (bina DOM ke), taaki test ho sakein. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Lib = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const str = (v, max) => (typeof v === "string" ? v.slice(0, max || 5000) : "");
  const num = v => (typeof v === "number" && isFinite(v) ? v : null);
  const nameOf = m => (m && m.title && (m.title.english || m.title.romaji)) || "Untitled";

  function safeUrl(u) {
    try { const x = new URL(u); return x.protocol === "https:" ? x.href : ""; } catch (e) { return ""; }
  }
  const cssUrl = u => 'url("' + String(u).replace(/["\\\n\r]/g, "") + '")';
  const isYoutubeId = s => typeof s === "string" && /^[A-Za-z0-9_-]{11}$/.test(s);

  function fmtDate(d, loc) {
    if (!d || !d.year) return "Date TBA";
    if (!d.month) return "Date TBA (" + d.year + ")";
    const dt = new Date(d.year, d.month - 1, d.day || 1);
    return d.day ? dt.toLocaleDateString(loc, { day: "numeric", month: "short", year: "numeric" })
                 : dt.toLocaleDateString(loc, { month: "long", year: "numeric" });
  }
  function eta(sec, nowMs) {
    const diff = sec - nowMs / 1000;
    if (diff < 3600) return "in " + Math.max(1, Math.ceil(diff / 60)) + " min";
    if (diff < 86400) return "in " + Math.floor(diff / 3600) + "h " + Math.floor((diff % 3600) / 60) + "m";
    return "in " + Math.floor(diff / 86400) + "d " + Math.floor((diff % 86400) / 3600) + "h";
  }
  function shuffle(a, rnd) {
    const r = rnd || Math.random;
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  /* AniList ya purane saved data se aaya anime saaf karke wapas deta hai. Kharab ho to null. */
  function sanitize(m) {
    if (!m || typeof m.id !== "number" || m.isAdult) return null;
    const cover = safeUrl(m.coverImage && m.coverImage.large);
    if (!cover) return null;
    const t = m.title || {}, s = m.startDate || {};
    return {
      id: m.id,
      title: { english: str(t.english, 300), romaji: str(t.romaji, 300) },
      coverImage: { large: cover },
      bannerImage: safeUrl(m.bannerImage),
      description: str(m.description, 4000),
      averageScore: num(m.averageScore), episodes: num(m.episodes),
      format: str(m.format, 30), status: str(m.status, 30), seasonYear: num(m.seasonYear),
      startDate: { year: num(s.year), month: num(s.month), day: num(s.day) },
      genres: Array.isArray(m.genres) ? m.genres.filter(g => typeof g === "string").slice(0, 12) : [],
      trailer: m.trailer && m.trailer.site === "youtube" && isYoutubeId(m.trailer.id) ? { id: m.trailer.id, site: "youtube" } : null,
      externalLinks: (Array.isArray(m.externalLinks) ? m.externalLinks : [])
        .filter(l => l && l.type === "STREAMING" && typeof l.site === "string" && safeUrl(l.url))
        .map(l => ({ site: str(l.site, 60), url: safeUrl(l.url), type: "STREAMING" })).slice(0, 12),
      isAdult: false
    };
  }

  /* watch.js ka ek video. Galat ho to null (site tab bhi chalti rahegi). */
  function validVideo(v) {
    if (!v || typeof v !== "object") return null;
    const title = str(v.title, 120).trim();
    if (!title) return null;
    const ok = (p, ext) => typeof p === "string" && !p.includes("..") && !p.startsWith("/") &&
      new RegExp("^[A-Za-z0-9_\\-./]+\\.(" + ext + ")$", "i").test(p);
    if (v.file !== undefined) {
      if (!ok(v.file, "mp4|webm")) return null;
      return { file: v.file, poster: ok(v.poster, "jpg|jpeg|png|webp") ? v.poster : "", title };
    }
    return isYoutubeId(v.id) ? { id: v.id, title } : null;
  }

  function hash(s) {
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36) + s.length.toString(36);
  }

  /* Session cache: same request baar baar AniList ko nahi jaati (rate limit se bachaata hai). */
  function makeCache(store, now) {
    const P = "ainxsi_c:";
    const purge = () => {
      try {
        const ks = [];
        for (let i = 0; i < store.length; i++) { const k = store.key(i); if (k && k.indexOf(P) === 0) ks.push(k); }
        ks.forEach(k => store.removeItem(k));
      } catch (e) {}
    };
    return {
      get(k) {
        try {
          const raw = store.getItem(P + k);
          if (!raw) return null;
          const o = JSON.parse(raw);
          if (!o || o.t < now()) { store.removeItem(P + k); return null; }
          return o.v;
        } catch (e) { return null; }
      },
      set(k, v, ttl) {
        try {
          const raw = JSON.stringify({ t: now() + ttl, v });
          if (raw.length > 500000) return;
          try { store.setItem(P + k, raw); } catch (e) { purge(); store.setItem(P + k, raw); }
        } catch (e) {}
      },
      purge
    };
  }

  function backoff(attempt, retryAfterSec, rnd) {
    const base = Math.min(8000, 600 * Math.pow(2, attempt));
    const wait = base + base * 0.3 * (rnd || 0);
    return Math.max(wait, Math.min(10000, (retryAfterSec || 0) * 1000));
  }

  return { nameOf, safeUrl, cssUrl, isYoutubeId, fmtDate, eta, shuffle, sanitize, validVideo, hash, makeCache, backoff };
});
