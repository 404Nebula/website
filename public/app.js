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
  const saveBtn = $("save-btn");

  const songArt = $("song-art");
  const songPlay = $("song-play");
  const songTitle = $("song-title");
  const songArtist = $("song-artist");
  const songAlbum = $("song-album");
  const songLink = $("song-link");
  const genreBadge = $("genre-badge");
  const genreRelated = $("genre-related");
  const genreDesc = $("genre-desc");

  const greeting = $("user-greeting");
  const logoutBtn = $("logout-btn");
  const toastEl = $("toast");

  let requestId = 0;
  let activeAudio = null;
  let activeButton = null;
  let loadingTimer = null;
  let toastTimer = null;

  let currentUser = null;
  let savedItems = [];
  let lastResult = null;
  let currentQuery = null; // { title, artist } that produced lastResult

  const FALLBACK_ART =
    "data:image/svg+xml," +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect width="200" height="200" fill="#ece9ff"/><path d="M86 140V70l52-9v58" fill="none" stroke="#6d5dfc" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="74" cy="140" r="14" fill="#6d5dfc"/><circle cx="126" cy="119" r="14" fill="#6d5dfc"/></svg>'
    );

  // ---------- small helpers ----------
  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, (c) => {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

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

  // Fetch wrapper for JSON APIs. Sends the session cookie and redirects on 401.
  async function api(url, options = {}) {
    const opts = { credentials: "same-origin", ...options };
    if (opts.body && typeof opts.body !== "string") {
      opts.body = JSON.stringify(opts.body);
      opts.headers = { "Content-Type": "application/json", ...(opts.headers || {}) };
    }
    const res = await fetch(url, opts);
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) {
      location.replace("/");
      throw new Error("Not logged in");
    }
    if (res.status === 403 && data && data.twoFactorSetupRequired) {
      location.replace("/setup");
      throw new Error("Two-factor setup required");
    }
    return { res, data };
  }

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
    if (name === "saved") loadSaved();
    if (name === "settings") fillSettings();
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => showView(btn.dataset.view));
  });

  // ---------- saved searches ----------
  function queryKey(title, artist) {
    return (title || "").trim().toLowerCase() + "|" + (artist || "").trim().toLowerCase();
  }

  function isCurrentSaved() {
    if (!currentQuery) return false;
    const key = queryKey(currentQuery.title, currentQuery.artist);
    return savedItems.some((item) => queryKey(item.queryTitle, item.queryArtist) === key);
  }

  function updateSaveButton() {
    if (!lastResult || !currentQuery) {
      saveBtn.hidden = true;
      return;
    }
    saveBtn.hidden = false;
    const saved = isCurrentSaved();
    saveBtn.textContent = saved ? "Saved ✓" : "Save result";
    saveBtn.disabled = saved;
    saveBtn.classList.toggle("saved", saved);
  }

  async function refreshSaved() {
    try {
      const { res, data } = await api("/api/saved");
      if (res.ok && Array.isArray(data.saved)) savedItems = data.saved;
    } catch (err) {
      // Keep the old list if the request fails.
    }
    updateSaveButton();
    renderSaved();
  }

  async function loadSaved() {
    await refreshSaved();
  }

  function formatDate(ms) {
    try {
      return new Date(ms).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
    } catch (e) {
      return "";
    }
  }

  function renderSaved() {
    const list = $("saved-list");
    const empty = $("saved-empty");
    if (!list) return;
    list.innerHTML = "";
    if (!savedItems.length) {
      empty.hidden = false;
      return;
    }
    empty.hidden = true;
    const frag = document.createDocumentFragment();
    savedItems.forEach((item) => {
      const card = document.createElement("article");
      card.className = "saved-card";

      const img = document.createElement("img");
      img.className = "saved-art";
      img.alt = "Cover art for " + item.title + " by " + item.artist;
      const artwork = item.result && item.result.song && item.result.song.artwork;
      img.src = safeImageUrl(artwork) || FALLBACK_ART;
      img.onerror = () => {
        img.onerror = null;
        img.src = FALLBACK_ART;
      };

      const info = document.createElement("div");
      info.className = "saved-info";

      const h3 = document.createElement("h3");
      h3.className = "saved-title";
      h3.textContent = item.title;

      const artist = document.createElement("p");
      artist.className = "saved-artist";
      artist.textContent = item.artist;

      const meta = document.createElement("p");
      meta.className = "saved-meta";
      meta.textContent = (item.genre || "") + " · Saved " + formatDate(item.savedAt);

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
      removeBtn.addEventListener("click", () => removeSaved(item.id));

      actions.appendChild(openBtn);
      actions.appendChild(removeBtn);

      card.appendChild(img);
      card.appendChild(info);
      card.appendChild(actions);
      frag.appendChild(card);
    });
    list.appendChild(frag);
  }

  function openSaved(item) {
    if (!item.result) return;
    lastResult = item.result;
    currentQuery = { title: item.queryTitle, artist: item.queryArtist };
    titleInput.value = item.queryTitle;
    artistInput.value = item.queryArtist;
    clearError();
    renderSong(item.result);
    updateSaveButton();
    showView("search");
    results.scrollIntoView({ behavior: "auto", block: "start" });
  }

  async function removeSaved(id) {
    try {
      const { res, data } = await api("/api/saved/" + id, { method: "DELETE" });
      if (!res.ok) {
        showToast(data.error || "Could not remove the saved search.", true);
        return;
      }
      await refreshSaved();
      showToast("Saved search removed.");
    } catch (err) {
      showToast("Could not remove the saved search.", true);
    }
  }

  saveBtn.addEventListener("click", async () => {
    if (!currentQuery || !lastResult) return;
    saveBtn.disabled = true;
    saveBtn.textContent = "Saving…";
    try {
      const { res, data } = await api("/api/saved", {
        method: "POST",
        body: { title: currentQuery.title, artist: currentQuery.artist }
      });
      if (!res.ok) {
        showToast(data.error || "Could not save this result.", true);
        updateSaveButton();
        return;
      }
      await refreshSaved();
      showToast("Saved to your list.");
    } catch (err) {
      showToast("Could not save this result.", true);
      updateSaveButton();
    }
  });

  // ---------- settings ----------
  function setMsg(key, text, ok) {
    const el = document.querySelector('[data-msg-for="' + key + '"]');
    if (!el) return;
    el.textContent = text || "";
    el.classList.toggle("msg-ok", !!ok);
    el.classList.toggle("msg-error", ok === false);
  }

  function updateGreeting() {
    if (!currentUser) return;
    const first = currentUser.firstName || currentUser.username;
    greeting.textContent = "Hi, " + first;
  }

  function updateTwoFaUI() {
    const on = !!(currentUser && currentUser.twoFactorEnabled);
    $("twofa-status").textContent = on ? "On" : "Off";
    $("twofa-off").hidden = on;
    $("twofa-disable-form").hidden = !on;
    if (on) {
      $("twofa-setup").hidden = true;
      $("twofa-start").hidden = false;
    }
  }

  function fillSettings() {
    if (!currentUser) return;
    $("set-first").value = currentUser.firstName || "";
    $("set-last").value = currentUser.lastName || "";
    const usernameInput = $("set-username");
    usernameInput.value = "";
    usernameInput.placeholder = "Current: " + currentUser.username;
    updateTwoFaUI();
    applyTheme(currentUser.theme);
  }

  function setUser(user) {
    currentUser = user;
    updateGreeting();
    updateTwoFaUI();
    applyTheme(user.theme);
  }

  $("profile-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    setMsg("profile-form", "");
    const firstName = $("set-first").value.trim();
    const lastName = $("set-last").value.trim();
    if (!firstName || !lastName) {
      setMsg("profile-form", "Enter your first name and last name.", false);
      return;
    }
    try {
      const { res, data } = await api("/api/account", { method: "PATCH", body: { firstName, lastName } });
      if (!res.ok) {
        setMsg("profile-form", data.error || "Could not save your name.", false);
        return;
      }
      setUser(data.user);
      setMsg("profile-form", "Name saved.", true);
    } catch (err) {
      setMsg("profile-form", "Could not reach the server.", false);
    }
  });

  $("username-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    setMsg("username-form", "");
    const username = $("set-username").value.trim();
    const currentPassword = $("set-username-password").value;
    if (!username) {
      setMsg("username-form", "Enter a new username.", false);
      return;
    }
    if (!currentPassword) {
      setMsg("username-form", "Enter your current password.", false);
      return;
    }
    try {
      const { res, data } = await api("/api/account", { method: "PATCH", body: { username, currentPassword } });
      if (!res.ok) {
        setMsg("username-form", data.error || "Could not change the username.", false);
        return;
      }
      setUser(data.user);
      $("set-username").value = "";
      $("set-username").placeholder = "Current: " + data.user.username;
      $("set-username-password").value = "";
      setMsg("username-form", "Username changed.", true);
    } catch (err) {
      setMsg("username-form", "Could not reach the server.", false);
    }
  });

  $("password-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    setMsg("password-form", "");
    const currentPassword = $("set-current-password").value;
    const newPassword = $("set-new-password").value;
    if (!currentPassword) {
      setMsg("password-form", "Enter your current password.", false);
      return;
    }
    if (newPassword.length < 8) {
      setMsg("password-form", "Use a new password with at least 8 characters.", false);
      return;
    }
    try {
      const { res, data } = await api("/api/account", {
        method: "PATCH",
        body: { currentPassword, newPassword }
      });
      if (!res.ok) {
        setMsg("password-form", data.error || "Could not change the password.", false);
        return;
      }
      $("set-current-password").value = "";
      $("set-new-password").value = "";
      setMsg("password-form", "Password changed.", true);
    } catch (err) {
      setMsg("password-form", "Could not reach the server.", false);
    }
  });

  // 2FA setup
  $("twofa-start").addEventListener("click", async () => {
    setMsg("twofa", "");
    try {
      const { res, data } = await api("/api/account/2fa/setup", { method: "POST" });
      if (!res.ok) {
        setMsg("twofa", data.error || "Could not start the setup.", false);
        return;
      }
      $("twofa-key").textContent = data.secret;
      $("twofa-qr").src = data.qrDataUrl || "";
      $("twofa-qr").hidden = !data.qrDataUrl;
      $("twofa-link").href = data.otpauthUri;
      $("twofa-code").value = "";
      $("twofa-setup").hidden = false;
      $("twofa-start").hidden = true;
      $("twofa-code").focus();
    } catch (err) {
      setMsg("twofa", "Could not reach the server.", false);
    }
  });

  $("twofa-cancel").addEventListener("click", () => {
    $("twofa-setup").hidden = true;
    $("twofa-start").hidden = false;
    $("twofa-key").textContent = "";
    $("twofa-qr").removeAttribute("src");
    $("twofa-qr").hidden = true;
    $("twofa-link").removeAttribute("href");
    $("twofa-code").value = "";
    setMsg("twofa", "");
  });

  $("twofa-enable").addEventListener("click", async () => {
    setMsg("twofa", "");
    const code = $("twofa-code").value.trim();
    if (!/^\d{6}$/.test(code)) {
      setMsg("twofa", "Enter the 6-digit code from your app.", false);
      $("twofa-code").focus();
      return;
    }
    try {
      const { res, data } = await api("/api/account/2fa/enable", { method: "POST", body: { code } });
      if (!res.ok) {
        setMsg("twofa", data.error || "Could not turn on two-factor authentication.", false);
        return;
      }
      setUser(data.user);
      $("twofa-key").textContent = "";
      $("twofa-qr").removeAttribute("src");
      $("twofa-qr").hidden = true;
      $("twofa-link").removeAttribute("href");
      $("twofa-code").value = "";
      setMsg("twofa", "Two-factor authentication is on.", true);
    } catch (err) {
      setMsg("twofa", "Could not reach the server.", false);
    }
  });

  $("twofa-disable-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    setMsg("twofa", "");
    const password = $("twofa-password").value;
    if (!password) {
      setMsg("twofa", "Enter your current password.", false);
      return;
    }
    try {
      const { res, data } = await api("/api/account/2fa/disable", { method: "POST", body: { password } });
      if (!res.ok) {
        setMsg("twofa", data.error || "Could not turn off two-factor authentication.", false);
        return;
      }
      setUser(data.user);
      $("twofa-password").value = "";
      setMsg("twofa", "Two-factor authentication is off.", true);
    } catch (err) {
      setMsg("twofa", "Could not reach the server.", false);
    }
  });

  // Theme switch
  document.querySelectorAll(".theme-choice").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const choice = btn.dataset.themeChoice === "dark" ? "dark" : "light";
      applyTheme(choice);
      if (currentUser) currentUser.theme = choice;
      setMsg("theme", "");
      try {
        const { res, data } = await api("/api/account", { method: "PATCH", body: { theme: choice } });
        if (res.ok && data.user) currentUser = data.user;
        else setMsg("theme", data.error || "Could not save the theme.", false);
      } catch (err) {
        setMsg("theme", "Could not save the theme.", false);
      }
    });
  });

  // ---------- submit ----------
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
    // Show the loader only if the request takes a moment, to avoid flicker.
    loadingTimer = setTimeout(() => {
      if (id === requestId) setLoading(true);
    }, 180);

    try {
      const res = await fetch(
        "/api/analyze?title=" + encodeURIComponent(title) + "&artist=" + encodeURIComponent(artist),
        { credentials: "same-origin" }
      );
      if (res.status === 401) {
        location.replace("/");
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (id !== requestId) return;

      if (!res.ok) {
        if (res.status === 404) {
          showError(data.error || "No song found. Check the spelling and try again.", data.suggestion || null);
        } else {
          showError(data.error || "Something went wrong. Please try again.");
        }
        return;
      }
      lastResult = data;
      currentQuery = { title, artist };
      renderSong(data);
      updateSaveButton();
      results.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (err) {
      if (id !== requestId) return;
      showError("Could not reach the server. Check your connection and try again.");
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

  logoutBtn.addEventListener("click", async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
    } catch (err) {
      // Go to the login page anyway; the session cookie will just stay until it expires.
    }
    location.replace("/");
  });

  // ---------- start ----------
  async function init() {
    try {
      const res = await fetch("/api/auth/me", { credentials: "same-origin" });
      if (!res.ok) {
        location.replace("/");
        return;
      }
      const data = await res.json();
      if (data.user && data.user.twoFactorSetupRequired) {
        location.replace("/setup");
        return;
      }
      setUser(data.user);
      await refreshSaved();
      showView("search");
    } catch (err) {
      location.replace("/");
    }
  }
  init();
})();
