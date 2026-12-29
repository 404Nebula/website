(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);

  const form = $("song-form");
  const titleInput = $("title");
  const artistInput = $("artist");
  const submitBtn = $("submit-btn");
  const btnLabel = submitBtn.querySelector(".btn-label");
  const errorBox = $("error-box");
  const loading = $("loading");
  const loadingText = $("loading-text");
  const results = $("results");
  const recsGrid = $("recs-grid");
  const recsSub = $("recs-sub");

  const songArt = $("song-art");
  const songPlay = $("song-play");
  const songTitle = $("song-title");
  const songArtist = $("song-artist");
  const songAlbum = $("song-album");
  const songLink = $("song-link");
  const genreBadge = $("genre-badge");
  const genreRelated = $("genre-related");
  const genreDesc = $("genre-desc");

  const toastEl = $("toast");
  const banner = $("cookie-banner");

  let requestId = 0;
  let activeAudio = null;
  let activeButton = null;
  let loadingTimer = null;
  let toastTimer = null;

  const CONSENT_KEY = "sgf_consent";
  const SEARCH_COOKIE = "sgf_searches";
  const COOKIE_MAX_AGE = 365 * 24 * 60 * 60; // one year, in seconds
  const MAX_SAVED = 25;
  const MAX_COOKIE_CHARS = 3800;

  let savedItems = [];
  let lastResult = null;
  let currentQuery = null;

  const FALLBACK_ART =
    "data:image/svg+xml," +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect width="200" height="200" fill="#ece9ff"/><path d="M86 140V70l52-9v58" fill="none" stroke="#6d5dfc" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="74" cy="140" r="14" fill="#6d5dfc"/><circle cx="126" cy="119" r="14" fill="#6d5dfc"/></svg>'
    );

  // ---------- small helpers ----------
  function safeHttpUrl(value) {
    try {
      const url = new URL(String(value || ""), location.origin);
      return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
    } catch (err) {
      return "";
    }
  }

  function safeImageUrl(value) {
    const text = String(value || "");
    if (/^data:image\//i.test(text)) return text;
    return safeHttpUrl(text);
  }

  function formatDate(ms) {
    try {
      return new Date(ms).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
    } catch (e) {
      return "";
    }
  }

  function showToast(message, isError) {
    if (toastTimer) clearTimeout(toastTimer);
    toastEl.textContent = message;
    toastEl.classList.toggle("toast-error", !!isError);
    toastEl.hidden = false;
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
      toastTimer = null;
    }, 3200);
  }

  // ---------- cookie consent and saved searches ----------
  function getConsent() {
    try {
      const value = localStorage.getItem(CONSENT_KEY);
      return value === "accepted" || value === "declined" ? value : "";
    } catch (e) {
      return "";
    }
  }

  function setConsent(value) {
    try {
      localStorage.setItem(CONSENT_KEY, value);
    } catch (e) {}
    updateConsentUI();
  }

  function cookieAttrs(extra) {
    const secure = location.protocol === "https:" ? "; Secure" : "";
    return "; Path=/; SameSite=Lax" + secure + (extra || "");
  }

  function readSavedCookie() {
    try {
      const parts = document.cookie ? document.cookie.split("; ") : [];
      for (const part of parts) {
        const idx = part.indexOf("=");
        if (idx < 0) continue;
        if (part.slice(0, idx) !== SEARCH_COOKIE) continue;
        const raw = decodeURIComponent(part.slice(idx + 1));
        const data = JSON.parse(raw);
        if (Array.isArray(data)) {
          return data.filter((it) => it && typeof it.t === "string" && typeof it.a === "string");
        }
      }
    } catch (e) {}
    return [];
  }

  function writeSavedCookie(items) {
    if (getConsent() !== "accepted") return false;
    let list = items.slice(0, MAX_SAVED);
    let value = "";
    // Drop the oldest entries until the cookie fits the browser size limit.
    while (list.length) {
      value = encodeURIComponent(JSON.stringify(list));
      if (value.length <= MAX_COOKIE_CHARS) break;
      list = list.slice(0, -1);
    }
    try {
      if (!list.length) {
        document.cookie = SEARCH_COOKIE + "=" + cookieAttrs("; Max-Age=0");
      } else {
        document.cookie = SEARCH_COOKIE + "=" + value + cookieAttrs("; Max-Age=" + COOKIE_MAX_AGE);
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  function clearSavedCookie() {
    try {
      document.cookie = SEARCH_COOKIE + "=" + cookieAttrs("; Max-Age=0");
    } catch (e) {}
  }

  function queryKey(title, artist) {
    return (title || "").trim().toLowerCase() + "|" + (artist || "").trim().toLowerCase();
  }

  function autoSaveResult(query, data) {
    if (getConsent() !== "accepted") return;
    const entry = {
      t: query.title,
      a: query.artist,
      s: data.song.title,
      r: data.song.artist,
      g: data.genre.name,
      art: data.song.artwork || "",
      at: Date.now()
    };
    const key = queryKey(entry.t, entry.a);
    const rest = savedItems.filter((it) => queryKey(it.t, it.a) !== key);
    savedItems = [entry, ...rest].slice(0, MAX_SAVED);
    writeSavedCookie(savedItems);
    renderSaved();
  }

  function removeSaved(keyTitle, keyArtist) {
    const key = queryKey(keyTitle, keyArtist);
    savedItems = savedItems.filter((it) => queryKey(it.t, it.a) !== key);
    writeSavedCookie(savedItems);
    renderSaved();
    showToast("Saved search removed.");
  }

  function updateConsentUI() {
    const consent = getConsent();
    const status = $("cookie-status");
    if (status) {
      status.textContent =
        consent === "accepted"
          ? "Accepted. Your searches are saved in a cookie."
          : consent === "declined"
            ? "Declined. No cookies are saved."
            : "No choice made yet";
    }
    const clearBtn = $("clear-saved");
    if (clearBtn) clearBtn.hidden = consent !== "accepted" || !savedItems.length;
  }

  function acceptCookies() {
    setConsent("accepted");
    savedItems = readSavedCookie();
    banner.hidden = true;
    $("cookie-msg").textContent = "Cookies accepted. Your searches are saved on this device.";
    renderSaved();
  }

  function declineCookies() {
    setConsent("declined");
    clearSavedCookie();
    savedItems = [];
    banner.hidden = true;
    $("cookie-msg").textContent = "Cookies declined. No cookies are saved and searches are not saved.";
    renderSaved();
  }

  $("cookie-accept").addEventListener("click", acceptCookies);
  $("cookie-decline").addEventListener("click", declineCookies);
  $("settings-cookie-accept").addEventListener("click", () => {
    acceptCookies();
    showToast("Cookies accepted.");
  });
  $("settings-cookie-decline").addEventListener("click", () => {
    declineCookies();
    showToast("Cookies declined. Saved searches cleared.");
  });
  $("clear-saved").addEventListener("click", () => {
    clearSavedCookie();
    savedItems = [];
    renderSaved();
    showToast("Saved searches cleared.");
  });
  $("show-cookie-notice").addEventListener("click", () => {
    banner.hidden = false;
  });

  // ---------- theme ----------
  function applyTheme(theme) {
    const next = theme === "dark" ? "dark" : "light";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("theme", next);
    } catch (e) {}
    document.querySelectorAll(".theme-choice").forEach((btn) => {
      const active = btn.dataset.themeChoice === next;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
  }

  document.querySelectorAll(".theme-choice").forEach((btn) => {
    btn.addEventListener("click", () => {
      applyTheme(btn.dataset.themeChoice === "dark" ? "dark" : "light");
    });
  });

  // ---------- audio playback ----------
  function setButtonState(btn, playing) {
    if (!btn) return;
    btn.classList.toggle("playing", playing);
    btn.setAttribute("aria-label", playing ? "Pause preview" : "Play preview");
  }

  function stopActive() {
    if (activeAudio) {
      activeAudio.pause();
      activeAudio.currentTime = 0;
      activeAudio = null;
    }
    setButtonState(activeButton, false);
    activeButton = null;
  }

  function togglePlay(btn, url) {
    url = safeHttpUrl(url);
    if (!url) return;
    if (activeAudio && activeButton === btn) {
      stopActive();
      return;
    }
    stopActive();
    const audio = new Audio(url);
    audio.addEventListener("ended", () => {
      if (activeAudio === audio) stopActive();
    });
    audio.addEventListener("error", () => {
      if (activeAudio === audio) {
        stopActive();
        showError("This preview could not be played. Please try again.");
      }
    });
    activeAudio = audio;
    activeButton = btn;
    setButtonState(btn, true);
    audio.play().catch(() => {
      if (activeAudio === audio) {
        stopActive();
        showError("This preview could not be played. Please try again.");
      }
    });
  }

  // ---------- rendering helpers ----------
  function showError(message, suggestion) {
    errorBox.innerHTML = "";
    const strong = document.createElement("strong");
    strong.textContent = "No result";
    errorBox.appendChild(strong);
    errorBox.appendChild(document.createTextNode(message));
    if (suggestion) {
      const p = document.createElement("p");
      p.className = "error-suggestion";
      p.textContent = "Did you mean:";
      errorBox.appendChild(p);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = suggestion;
      btn.addEventListener("click", () => {
        const idx = suggestion.lastIndexOf(" by ");
        if (idx > 0) {
          titleInput.value = suggestion.slice(0, idx);
          artistInput.value = suggestion.slice(idx + 4);
          form.requestSubmit();
        }
      });
      errorBox.appendChild(btn);
    }
    errorBox.hidden = false;
  }

  function clearError() {
    errorBox.hidden = true;
    errorBox.innerHTML = "";
    titleInput.classList.remove("invalid");
    artistInput.classList.remove("invalid");
  }

  function setLoading(on) {
    if (loadingTimer) {
      clearTimeout(loadingTimer);
      loadingTimer = null;
    }
    if (on) {
      results.hidden = true;
      loading.hidden = false;
    } else {
      loading.hidden = true;
    }
  }

  function renderSong(data) {
    stopActive();
    const song = data.song;

    songArt.src = safeImageUrl(song.artwork) || FALLBACK_ART;
    songArt.alt = "Cover art for " + song.title + " by " + song.artist;
    songArt.onerror = () => {
      songArt.onerror = null;
      songArt.src = FALLBACK_ART;
    };

    songTitle.textContent = song.title;
    songArtist.textContent = song.artist;

    const metaParts = [];
    if (song.album) metaParts.push(song.album);
    if (song.releaseDate) metaParts.push(song.releaseDate);
    songAlbum.textContent = metaParts.join(" · ");
    songAlbum.hidden = metaParts.length === 0;

    genreBadge.textContent = data.genre.name;
    const related = data.genre.related || [];
    genreRelated.textContent = related.length ? "Related: " + related.slice(0, 3).join(", ") : "";
    genreDesc.textContent = data.genre.description;

    if (song.preview) {
      songPlay.hidden = false;
      songPlay.disabled = false;
      songPlay.onclick = () => togglePlay(songPlay, song.preview);
      setButtonState(songPlay, false);
    } else {
      songPlay.hidden = true;
      songPlay.onclick = null;
    }

    const songUrl = safeHttpUrl(song.link);
    if (songUrl) {
      songLink.href = songUrl;
      songLink.textContent = /deezer\.com/.test(songUrl) ? "Open in Deezer ↗" : "Open in Apple Music ↗";
      songLink.hidden = false;
    } else {
      songLink.hidden = true;
    }

    renderRecommendations(data.recommendations || [], data.genre.name);
    results.hidden = false;
  }

  function renderRecommendations(recs, genreName) {
    recsGrid.innerHTML = "";
    recsSub.textContent = recs.length ? recs.length + " tracks in or close to " + genreName : "";

    if (!recs.length) {
      const empty = document.createElement("p");
      empty.className = "recs-empty";
      empty.textContent = "No recommendations found for this genre right now.";
      recsGrid.appendChild(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    recs.forEach((rec) => {
      const card = document.createElement("article");
      card.className = "rec-card";

      const artWrap = document.createElement("div");
      artWrap.className = "rec-art-wrap";

      const img = document.createElement("img");
      img.className = "rec-art";
      img.loading = "lazy";
      img.alt = "Cover art for " + rec.title + " by " + rec.artist;
      img.src = safeImageUrl(rec.artwork) || FALLBACK_ART;
      img.onerror = () => {
        img.onerror = null;
        img.src = FALLBACK_ART;
      };
      artWrap.appendChild(img);

      const play = document.createElement("button");
      play.type = "button";
      play.className = "play-btn rec-play";
      play.innerHTML =
        '<svg class="icon-play" viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M8 5.14v14l11-7-11-7z"/></svg>' +
        '<svg class="icon-pause" viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>';
      if (rec.preview) {
        play.setAttribute("aria-label", "Play preview of " + rec.title + " by " + rec.artist);
        play.addEventListener("click", () => togglePlay(play, rec.preview));
      } else {
        play.disabled = true;
        play.setAttribute("aria-label", "No preview available");
      }
      artWrap.appendChild(play);

      const body = document.createElement("div");
      body.className = "rec-body";

      const h3 = document.createElement("h3");
      h3.className = "rec-title";
      h3.textContent = rec.title;
      h3.title = rec.title;

      const artist = document.createElement("p");
      artist.className = "rec-artist";
      artist.textContent = rec.artist;
      artist.title = rec.artist;

      body.appendChild(h3);
      body.appendChild(artist);

      const recLink = safeHttpUrl(rec.link);
      if (recLink) {
        const link = document.createElement("a");
        link.className = "rec-link";
        link.href = recLink;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = "Listen ↗";
        body.appendChild(link);
      }

      card.appendChild(artWrap);
      card.appendChild(body);
      frag.appendChild(card);
    });
    recsGrid.appendChild(frag);
  }

  // ---------- views ----------
  const views = {
    search: $("view-search"),
    saved: $("view-saved"),
    settings: $("view-settings")
  };

  function showView(name) {
    if (!views[name]) name = "search";
    Object.keys(views).forEach((key) => {
      views[key].hidden = key !== name;
    });
    document.querySelectorAll(".nav-btn").forEach((btn) => {
      const active = btn.dataset.view === name;
      btn.classList.toggle("active", active);
      if (active) btn.setAttribute("aria-current", "page");
      else btn.removeAttribute("aria-current");
    });
    if (name === "saved") renderSaved();
    if (name === "settings") updateConsentUI();
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => showView(btn.dataset.view));
  });

  // ---------- saved searches ----------
  function renderSaved() {
    const list = $("saved-list");
    const empty = $("saved-empty");
    if (!list) return;
    list.innerHTML = "";

    const consent = getConsent();
    if (consent !== "accepted") {
      empty.hidden = false;
      empty.textContent =
        consent === "declined"
          ? "Cookie saving is off. You chose not to save cookies, so your searches are not saved. You can change this in Settings."
          : "No saved searches yet. Accept cookies to save your search results on this device.";
      updateConsentUI();
      return;
    }

    if (!savedItems.length) {
      empty.hidden = false;
      empty.textContent = "No saved searches yet. Your searches are saved here automatically.";
      updateConsentUI();
      return;
    }
    empty.hidden = true;

    const frag = document.createDocumentFragment();
    savedItems.forEach((item) => {
      const card = document.createElement("article");
      card.className = "saved-card";

      const img = document.createElement("img");
      img.className = "saved-art";
      img.alt = "Cover art for " + (item.s || item.t) + " by " + (item.r || item.a);
      img.src = safeImageUrl(item.art) || FALLBACK_ART;
      img.onerror = () => {
        img.onerror = null;
        img.src = FALLBACK_ART;
      };

      const info = document.createElement("div");
      info.className = "saved-info";

      const h3 = document.createElement("h3");
      h3.className = "saved-title";
      h3.textContent = item.s || item.t;

      const artist = document.createElement("p");
      artist.className = "saved-artist";
      artist.textContent = item.r || item.a;

      const meta = document.createElement("p");
      meta.className = "saved-meta";
      meta.textContent = (item.g || "") + " · Saved " + formatDate(item.at);

      info.appendChild(h3);
      info.appendChild(artist);
      info.appendChild(meta);

      const actions = document.createElement("div");
      actions.className = "saved-actions";

      const openBtn = document.createElement("button");
      openBtn.type = "button";
      openBtn.className = "primary-btn small-btn";
      openBtn.textContent = "Open";
      openBtn.addEventListener("click", () => openSaved(item));

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "ghost-btn";
      removeBtn.textContent = "Remove";
      removeBtn.addEventListener("click", () => removeSaved(item.t, item.a));

      actions.appendChild(openBtn);
      actions.appendChild(removeBtn);

      card.appendChild(img);
      card.appendChild(info);
      card.appendChild(actions);
      frag.appendChild(card);
    });
    list.appendChild(frag);
    updateConsentUI();
  }

  function openSaved(item) {
    titleInput.value = item.t || "";
    artistInput.value = item.a || "";
    clearError();
    showView("search");
    form.requestSubmit();
  }

  // ---------- lookup ----------
  async function submitLookup() {
    const title = titleInput.value.trim();
    const artist = artistInput.value.trim();

    clearError();
    titleInput.classList.toggle("invalid", !title);
    artistInput.classList.toggle("invalid", !artist);
    if (!title || !artist) {
      showError("Enter both a song title and an artist.");
      (!title ? titleInput : artistInput).focus();
      return;
    }

    const id = ++requestId;
    submitBtn.disabled = true;
    btnLabel.textContent = "Searching…";
    loadingText.textContent = "Looking up \u201C" + title + "\u201D by " + artist + "…";
    loadingTimer = setTimeout(() => {
      if (id === requestId) setLoading(true);
    }, 180);

    try {
      const result = await window.analyzeSong(title, artist);
      if (id !== requestId) return;

      if (!result || result.status !== 200) {
        const body = (result && result.body) || {};
        if (result && result.status === 404) {
          showError(body.error || "No song found. Check the spelling and try again.", body.suggestion || null);
        } else {
          showError(body.error || "Something went wrong. Please try again.");
        }
        return;
      }

      lastResult = result.body;
      currentQuery = { title, artist };
      renderSong(lastResult);
      autoSaveResult(currentQuery, lastResult);
      results.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (err) {
      if (id !== requestId) return;
      showError("Could not complete the search. Check your connection and try again.");
    } finally {
      if (id === requestId) {
        setLoading(false);
        submitBtn.disabled = false;
        btnLabel.textContent = "Find genre";
      }
    }
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    submitLookup();
  });

  [titleInput, artistInput].forEach((input) => {
    input.addEventListener("input", () => {
      input.classList.remove("invalid");
    });
  });

  document.querySelectorAll(".chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      titleInput.value = chip.dataset.title || "";
      artistInput.value = chip.dataset.artist || "";
      form.requestSubmit();
    });
  });

  // ---------- start ----------
  function init() {
    const consent = getConsent();
    savedItems = consent === "accepted" ? readSavedCookie() : [];
    banner.hidden = !!consent;
    applyTheme(document.documentElement.dataset.theme || "light");
    updateConsentUI();
    renderSaved();
    showView("search");
  }
  init();
})();
