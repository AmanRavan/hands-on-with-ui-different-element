/**
 * Admin dashboard: date responses + all couple games + per-game history.
 */
(function () {
  const TOKEN_KEY = "date_admin_token";
  const FS_KEY = "date_admin_fs";
  const overlay = document.getElementById("admin-overlay");
  if (!overlay) return;

  const adminSheet = overlay.querySelector(".admin-sheet");
  const adminFsBtn = document.getElementById("admin-fs");
  const adminLogin = document.getElementById("admin-login");
  const adminDash = document.getElementById("admin-dash");
  const adminErr = document.getElementById("admin-err");
  const adminTitle = document.getElementById("admin-title");
  const adminRows = document.getElementById("admin-rows");
  const adminEmpty = document.getElementById("admin-empty");
  const adminStats = document.getElementById("admin-stats");
  const viewHome = document.getElementById("admin-view-home");
  const viewResponses = document.getElementById("admin-view-responses");
  const viewDates = document.getElementById("admin-view-dates");
  const viewGame = document.getElementById("admin-view-game");
  const viewGameResp = document.getElementById("admin-view-game-resp");

  const COUPLE_GAMES = window.COUPLE_GAMES || [];

  let activeGame = null;
  let cgCharadesLevel = sessionStorage.getItem("cg_charades_level") || "all";
  let cgCharadesHintsRevealed = 0;
  let cgTimerSeconds = 180;
  let cgTimerRemaining = 180;
  let cgTimerHandle = null;
  let cgTimerRunning = false;
  let cgAudioCtx = null;
  let cgSoundMuted = sessionStorage.getItem("cg_sound_muted") === "1";
  let cgIndex = 0;
  let cgSudokuGrid = [];
  let cgSudokuSolution = [];
  let cgSudokuGiven = [];
  let cgSudokuSelected = -1;
  let cgSudokuCandidates = [];
  let cgSudokuHistory = [];
  let cgSudokuPencil = false;
  let cgSudokuTimer = 0;
  let cgSudokuTimerHandle = null;
  let cgSudokuDifficulty = "medium";
  let cgSudokuHintLevel = "medium";
  let cgCrosswordPuzzle = null;
  let cgCrosswordGrid = [];
  let cgCrosswordSelected = -1;
  let cgTicTacToeBoard = Array(9).fill("");
  let cgTicTacToeTurn = "X";
  let cgTicTacToeSize = 3;
  let cgTicTacToeHistory = [];
  let cgTicTacToeMode = "pvp";
  let cgTicTacToeDiff = "easy";
  let cgAnswers = [];
  let cgPrompts = [];
  let pendingChoice = "";
  let cgStreak = 0;
  let cgBestStreak = 0;
  let cgSessionId = "";
  let cgRespFilter = "";
  let gameSessionCounts = {};
  let knockBeat = 0;

  const CELEBRATE_EMOJI = ["🎉", "💕", "✨", "💖", "🌸", "⭐", "🥰", "💫", "🎈", "💗"];

  function artFor(g) {
    const gv = window.gameVisual;
    if (gv) {
      return {
        emoji: gv.emojiFor(g),
        style: gv.artStyleFor(g),
      };
    }
    return { emoji: "✨", style: "background:linear-gradient(145deg,#fce7f3,#fbcfe8);" };
  }

  function cardShell(emoji, artStyle, bodyHtml, attrs) {
    return (
      "<button type='button' class='admin-game-card' " +
      (attrs || "") +
      ">" +
      "<div class='g-art' style='" +
      escapeHtml(artStyle) +
      "'>" +
      emoji +
      "</div>" +
      "<div class='g-body'>" +
      bodyHtml +
      "</div></button>"
    );
  }

  function fireBurst() {
    const old = document.querySelector(".cg-burst");
    if (old) old.remove();
    const layer = document.createElement("div");
    layer.className = "cg-burst";
    const n = 18;
    for (let i = 0; i < n; i += 1) {
      const span = document.createElement("span");
      span.textContent = CELEBRATE_EMOJI[i % CELEBRATE_EMOJI.length];
      span.style.left = Math.random() * 100 + "%";
      span.style.animationDelay = Math.random() * 0.55 + "s";
      span.style.fontSize = 1.1 + Math.random() * 0.9 + "rem";
      layer.appendChild(span);
    }
    document.body.appendChild(layer);
    setTimeout(function () {
      layer.remove();
    }, 2200);
  }

  function shuffleArray(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = a[i];
      a[i] = a[j];
      a[j] = t;
    }
    return a;
  }

  function adminToken() {
    return sessionStorage.getItem(TOKEN_KEY) || "";
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function showAdminDash(on) {
    adminLogin.classList.toggle("admin-hidden", on);
    adminDash.classList.toggle("admin-hidden", !on);
  }

  function showAdminView(name) {
    viewHome.classList.toggle("admin-hidden", name !== "home");
    viewResponses.classList.toggle("admin-hidden", name !== "responses");
    if (viewDates) viewDates.classList.toggle("admin-hidden", name !== "dates");
    viewGame.classList.toggle("admin-hidden", name !== "game");
    viewGameResp.classList.toggle("admin-hidden", name !== "game-resp");
    if (name === "home") adminTitle.textContent = "Dashboard";
    if (name === "responses") adminTitle.textContent = "Date responses";
    if (name === "dates") adminTitle.textContent = "Unlock dates";
    if (name === "game" && activeGame) adminTitle.textContent = activeGame.title;
    if (name === "game-resp") {
      adminTitle.textContent = activeGame
        ? activeGame.title + " · responses"
        : "All game responses";
    }
  }

  function newSessionId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "s-" + Date.now() + "-" + Math.floor(Math.random() * 1e9);
  }

  async function persistGameSession(complete) {
    if (!activeGame || !cgAnswers.length || !adminToken()) return false;
    if (!cgSessionId) cgSessionId = newSessionId();
    try {
      const res = await fetch("/api/admin/game", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + adminToken(),
        },
        body: JSON.stringify({
          id: cgSessionId,
          game: activeGame.id,
          title: activeGame.title,
          mode: activeGame.mode,
          answers: cgAnswers,
          complete: !!complete,
        }),
      });
      const data = await res.json().catch(function () {
        return {};
      });
      if (data && data.ok && data.id) {
        cgSessionId = data.id;
        return true;
      }
      return false;
    } catch (e) {
      return false;
    }
  }

  function findGame(id) {
    for (let i = 0; i < COUPLE_GAMES.length; i += 1) {
      if (COUPLE_GAMES[i].id === id) return COUPLE_GAMES[i];
    }
    return null;
  }

  function isQuickSelectGame(g) {
    return (
      g.mode === "yesno" ||
      g.mode === "rather" ||
      g.mode === "never" ||
      g.mode === "mostlikely" ||
      g.mode === "knock" ||
      g.mode === "charades" ||
      g.mode === "firsttime" ||
      g.mode === "sudoku" ||
      g.mode === "crossword" ||
      g.mode === "tictactoe"
    );
  }

  function gameCardHtml(g) {
    const art = artFor(g);
    const n = gameSessionCounts[g.id] || 0;
    const respLabel = n ? "Responses · " + n : "Responses";
    const body =
      "<span class='g-kicker'>" +
      escapeHtml(g.kicker) +
      "</span>" +
      "<span class='g-title'>" +
      escapeHtml(g.title) +
      "</span>" +
      "<span class='g-desc'>" +
      escapeHtml(g.desc) +
      "</span>" +
      "<span class='g-actions'>" +
      "<span data-action='favorite'>" +
      (isFavorite(g.id) ? "★" : "☆") +
      "</span>" +
      "<span data-action='play'>Play</span>" +
      "<span data-action='responses'>" +
      escapeHtml(respLabel) +
      "</span>" +
      "</span>";
    return cardShell(
      art.emoji,
      art.style,
      body,
      "data-game='" + escapeHtml(g.id) + "' data-action='play'"
    );
  }

  function toolCardHtml(emoji, hue, kicker, title, desc, actionLabel, attrs) {
    const style =
      "background:linear-gradient(145deg,hsl(" +
      hue +
      " 70% 92%),hsl(" +
      ((hue + 40) % 360) +
      " 65% 84%));";
    const body =
      "<span class='g-kicker'>" +
      escapeHtml(kicker) +
      "</span>" +
      "<span class='g-title'>" +
      escapeHtml(title) +
      "</span>" +
      "<span class='g-desc'>" +
      desc +
      "</span>" +
      "<span class='g-actions'><span>" +
      escapeHtml(actionLabel) +
      "</span></span>";
    return cardShell(emoji, style, body, attrs);
  }

  function kickerEmoji(kicker) {
    const map = {
      Conversation: "💬",
      Guessing: "🎯",
      "Date night": "🌙",
      "Text / online": "📱",
      "Quiet night": "🕯️",
      "Truth or Dare": "🎲",
      "Hot & flirty": "🔥",
      "Intimate play": "💞",
      "Board night": "♟️",
      "Couch co-op": "🎮",
      "Getting comfortable": "🕊️",
      "Know you better": "🔍",
      "Deep bond": "🌊",
      "Arranged → bond": "🪷",
      "Heart & heat": "🌶️",
      "Extra spicy": "🔥",
      "Laugh together": "😂",
    };
    return map[kicker] || "✨";
  }

  function favoriteSet() {
    try {
      const raw = localStorage.getItem("cg_favorites");
      const arr = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(arr) ? arr : []);
    } catch (e) {
      return new Set();
    }
  }

  function unpinnedSet() {
    try {
      const raw = localStorage.getItem("cg_unpinned");
      const arr = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(arr) ? arr : []);
    } catch (e) {
      return new Set();
    }
  }

  function isFavorite(id) {
    if (id === "firsttime") {
      return !unpinnedSet().has(id);
    }
    return favoriteSet().has(id);
  }

  function toggleFavorite(id) {
    if (id === "firsttime") {
      const set = unpinnedSet();
      if (set.has(id)) set.delete(id);
      else set.add(id);
      try {
        localStorage.setItem("cg_unpinned", JSON.stringify(Array.from(set)));
      } catch (e) { /* ignore */ }
      return;
    }
    const set = favoriteSet();
    if (set.has(id)) set.delete(id);
    else set.add(id);
    try {
      localStorage.setItem("cg_favorites", JSON.stringify(Array.from(set)));
    } catch (e) { /* ignore */ }
  }

  function appendGamesByKicker(sections, list) {
    let lastKick = "";
    list.forEach(function (g) {
      if (g.kicker !== lastKick) {
        lastKick = g.kicker;
        sections.push(
          '<p class="admin-game-section">' +
            kickerEmoji(lastKick) +
            " " +
            escapeHtml(lastKick) +
            "</p>"
        );
      }
      sections.push(gameCardHtml(g));
    });
  }

  async function renderGameGrid() {
    const grid = document.getElementById("admin-game-grid");
    await refreshGameCounts();
    const sections = [];
    const favs = COUPLE_GAMES.filter(function (g) { return isFavorite(g.id); });
    const quick = [];
    const rest = [];
    COUPLE_GAMES.forEach(function (g) {
      if (isQuickSelectGame(g)) quick.push(g);
      else rest.push(g);
    });

    if (favs.length) {
      sections.push('<p class="admin-game-section">⭐ Favorites</p>');
      favs.forEach(function (g) { sections.push(gameCardHtml(g)); });
    }

    // Just-select (tap) games first
    if (quick.length) {
      sections.push(
        '<p class="admin-game-section">⚡ Just select · tap to answer</p>'
      );
      quick.forEach(function (g) {
        sections.push(gameCardHtml(g));
      });
    }

    appendGamesByKicker(sections, rest);

    sections.push(
      '<p class="admin-game-section">Tools</p>' +
        toolCardHtml(
          "🗓️",
          200,
          "Tool",
          "Unlock dates",
          "Open any Dec day early with admin PIN login.",
          "Manage",
          "data-tool='dates'"
        ) +
        toolCardHtml(
          "📊",
          250,
          "Tool",
          "All game responses",
          "Every tap from every couple game, in one place.",
          "Open",
          "data-tool='game-responses'"
        ) +
        toolCardHtml(
          "💌",
          340,
          "Tool",
          "Date responses",
          "Answers from the Dec date flow.",
          "Open",
          "data-tool='responses'"
        )
    );

    sections.push(
      '<p class="admin-game-section">Links</p>' +
        toolCardHtml(
          "💜",
          280,
          "Link",
          "Lovely couple games",
          "Open trylovely.app in a new tab.",
          "Open ↗",
          "data-href='https://trylovely.app/'"
        ) +
        toolCardHtml(
          "📋",
          190,
          "Link",
          "Aperi couple games",
          "Source list of the 21 games.",
          "Open ↗",
          "data-href='https://getaperi.com/blog/couple-games'"
        ) +
        toolCardHtml(
          "🔥",
          350,
          "Link",
          "Lovebae hot games",
          "Hot & flirty list inspiration.",
          "Open ↗",
          "data-href='https://lovebae.app/blog/hot-couple-games'"
        ) +
        toolCardHtml(
          "🎲",
          15,
          "Link",
          "The Knot Truth or Dare",
          "Couples ToD ideas & moods.",
          "Open ↗",
          "data-href='https://www.theknot.com/content/truth-or-dare-for-couples'"
        ) +
        toolCardHtml(
          "💞",
          320,
          "Link",
          "al Covo intimate games",
          "30 intimate game ideas list.",
          "Open ↗",
          "data-href='https://www.alcovo.co.uk/blog/30-intimate-games-for-couples-to-play'"
        ) +
        toolCardHtml(
          "♟️",
          150,
          "Link",
          "Board games for couples",
          "Hive, Jaipur, Patchwork & more.",
          "Open ↗",
          "data-href='https://www.lowkeycoffeesnobs.com/best-board-games-for-couples/'"
        ) +
        toolCardHtml(
          "🎮",
          250,
          "Link",
          "Reddit couple game ideas",
          "Local co-op Switch / PC thread.",
          "Open ↗",
          "data-href='https://www.reddit.com/r/gamingsuggestions/comments/1kndo91/any_recommendations_of_games_for_couples/'"
        )
    );

    grid.innerHTML = sections.join("");

    grid.querySelectorAll(".admin-game-card").forEach(function (btn) {
      btn.addEventListener("click", function (e) {
        const href = btn.getAttribute("data-href");
        if (href) {
          window.open(href, "_blank", "noopener,noreferrer");
          return;
        }
        if (btn.getAttribute("data-tool") === "responses") {
          showAdminView("responses");
          loadResponses();
          return;
        }
        if (btn.getAttribute("data-tool") === "game-responses") {
          activeGame = null;
          cgRespFilter = "";
          showAdminView("game-resp");
          loadGameResponses("");
          return;
        }
        if (btn.getAttribute("data-tool") === "dates") {
          showAdminView("dates");
          renderDateUnlockPanel();
          return;
        }
        const id = btn.getAttribute("data-game");
        const actionEl = e.target.closest("[data-action]");
        const action =
          (actionEl && actionEl.getAttribute("data-action")) ||
          btn.getAttribute("data-action") ||
          "play";
        const game = findGame(id);
        if (!game) return;
        if (action === "favorite") {
          toggleFavorite(id);
          renderGameGrid();
          return;
        }
        activeGame = game;
        if (action === "responses") {
          cgRespFilter = game.id;
          showAdminView("game-resp");
          loadGameResponses(game.id);
        } else {
          startCoupleGame(game);
          showAdminView("game");
        }
      });
    });
  }

  function isFsPreferred() {
    return sessionStorage.getItem(FS_KEY) === "1";
  }

  function syncFsButton() {
    const on = overlay.classList.contains("is-fs");
    if (!adminFsBtn) return;
    adminFsBtn.setAttribute("aria-pressed", on ? "true" : "false");
    adminFsBtn.textContent = on ? "Exit full" : "Full screen";
  }

  function setSheetFullscreen(on) {
    overlay.classList.toggle("is-fs", !!on);
    sessionStorage.setItem(FS_KEY, on ? "1" : "0");
    syncFsButton();
    const el = adminSheet || overlay;
    if (on) {
      const req =
        el.requestFullscreen ||
        el.webkitRequestFullscreen ||
        el.msRequestFullscreen;
      if (req) {
        try {
          const p = req.call(el);
          if (p && p.catch) p.catch(function () {});
        } catch (e) { /* ignore */ }
      }
    } else if (document.fullscreenElement || document.webkitFullscreenElement) {
      const exit =
        document.exitFullscreen ||
        document.webkitExitFullscreen ||
        document.msExitFullscreen;
      if (exit) {
        try {
          const p = exit.call(document);
          if (p && p.catch) p.catch(function () {});
        } catch (e) { /* ignore */ }
      }
    }
  }

  function openAdmin() {
    document.body.style.overflow = "hidden";
    overlay.classList.add("open");
    overlay.setAttribute("aria-hidden", "false");
    if (isFsPreferred()) setSheetFullscreen(true);
    else syncFsButton();
    if (adminToken()) {
      showAdminDash(true);
      showAdminView("home");
      renderGameGrid();
    } else {
      showAdminDash(false);
      adminTitle.textContent = "Admin";
      window.setTimeout(function () {
        document.getElementById("admin-pin").focus();
      }, 50);
    }
  }

  function closeAdmin() {
    stopCharadesTimer();
    setSheetFullscreen(false);
    overlay.classList.remove("open");
    document.body.style.overflow = "";
    overlay.setAttribute("aria-hidden", "true");
  }

  async function adminSignIn() {
    adminErr.textContent = "";
    const pin = document.getElementById("admin-pin").value;
    const res = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pin }),
    });
    const data = await res.json().catch(function () {
      return {};
    });
    if (!res.ok || !data.ok) {
      adminErr.textContent = "Wrong PIN.";
      return;
    }
    sessionStorage.setItem(TOKEN_KEY, data.token);
    document.getElementById("admin-pin").value = "";
    showAdminDash(true);
    showAdminView("home");
    renderGameGrid();
  }

  async function loadResponses() {
    adminStats.textContent = "Loading…";
    adminRows.innerHTML = "";
    adminEmpty.classList.add("admin-hidden");
    const res = await fetch("/api/admin/responses", {
      headers: { Authorization: "Bearer " + adminToken() },
    });
    if (res.status === 401) {
      sessionStorage.removeItem(TOKEN_KEY);
      showAdminDash(false);
      adminTitle.textContent = "Admin";
      adminErr.textContent = "Session expired — sign in again.";
      return;
    }
    const data = await res.json().catch(function () {
      return {};
    });
    if (!data.ok) {
      adminStats.textContent = "Could not load responses.";
      return;
    }
    const list = data.responses || [];
    adminStats.textContent =
      list.length + " response" + (list.length === 1 ? "" : "s");
    if (!list.length) {
      adminEmpty.classList.remove("admin-hidden");
      return;
    }
    adminRows.innerHTML = list
      .map(function (r) {
        const when = r.createdAt ? new Date(r.createdAt).toLocaleString() : "—";
        const tries = r.escapes != null ? r.escapes : r.tries;
        const meta = [r.country, (r.userAgent || "").slice(0, 40)]
          .filter(Boolean)
          .join(" · ");
        const answers = Array.isArray(r.answers) ? r.answers : [];
        const ansHtml = answers.length
          ? answers
              .map(function (a) {
                const tag = a.phase === "activities" ? " [plan]" : "";
                return (
                  escapeHtml(a.question) +
                  tag +
                  ": <strong>" +
                  escapeHtml(a.answer) +
                  "</strong>"
                );
              })
              .join("<br>")
          : "—";
        const note = (r.comment || "").trim();
        const noteHtml = note
          ? "<br><em>Note: " + escapeHtml(note) + "</em>"
          : "";
        return (
          "<tr>" +
          "<td>" +
          escapeHtml(when) +
          "</td>" +
          "<td>" +
          escapeHtml(r.dateLabel || r.dateDay) +
          "</td>" +
          "<td>" +
          escapeHtml(r.place) +
          "</td>" +
          "<td><span class='admin-badge'>" +
          escapeHtml(String(tries)) +
          "</span></td>" +
          "<td class='admin-meta'>" +
          ansHtml +
          noteHtml +
          "</td>" +
          "<td class='admin-meta'>" +
          escapeHtml(meta) +
          "</td>" +
          "</tr>"
        );
      })
      .join("");
  }

  async function refreshGameCounts() {
    if (!adminToken()) return;
    try {
      const res = await fetch("/api/admin/game", {
        headers: { Authorization: "Bearer " + adminToken() },
      });
      if (!res.ok) return;
      const data = await res.json().catch(function () {
        return {};
      });
      if (!data.ok) return;
      const counts = {};
      (data.sessions || []).forEach(function (s) {
        if (!s || !s.game) return;
        counts[s.game] = (counts[s.game] || 0) + 1;
      });
      gameSessionCounts = counts;
    } catch (e) {
      /* ignore */
    }
  }

  async function loadGameResponses(gameId) {
    const stats = document.getElementById("cg-resp-stats");
    const listEl = document.getElementById("cg-resp-list");
    const empty = document.getElementById("cg-resp-empty");
    const playBtn = document.getElementById("cg-resp-play");
    cgRespFilter = gameId || "";
    stats.textContent = "Loading…";
    listEl.innerHTML = "";
    empty.classList.add("admin-hidden");
    if (playBtn) playBtn.classList.toggle("admin-hidden", !cgRespFilter);

    const url = cgRespFilter
      ? "/api/admin/game?game=" + encodeURIComponent(cgRespFilter)
      : "/api/admin/game";
    const res = await fetch(url, {
      headers: { Authorization: "Bearer " + adminToken() },
    });
    if (res.status === 401) {
      sessionStorage.removeItem(TOKEN_KEY);
      showAdminDash(false);
      adminTitle.textContent = "Admin";
      adminErr.textContent = "Session expired — sign in again.";
      return;
    }
    const data = await res.json().catch(function () {
      return {};
    });
    if (!data.ok) {
      stats.textContent = "Could not load game sessions.";
      return;
    }
    const sessions = data.sessions || [];
    if (!cgRespFilter) {
      const counts = {};
      sessions.forEach(function (s) {
        if (!s || !s.game) return;
        counts[s.game] = (counts[s.game] || 0) + 1;
      });
      gameSessionCounts = counts;
    }
    const label = activeGame
      ? activeGame.title
      : cgRespFilter
        ? cgRespFilter
        : "All games";
    stats.textContent =
      sessions.length +
      " session" +
      (sessions.length === 1 ? "" : "s") +
      " · " +
      label;
    if (!sessions.length) {
      empty.textContent = cgRespFilter
        ? "No sessions for this game yet."
        : "No game responses yet — play any game to start tracking.";
      empty.classList.remove("admin-hidden");
      return;
    }
    listEl.innerHTML = sessions
      .map(function (s) {
        const when = s.updatedAt
          ? new Date(s.updatedAt).toLocaleString()
          : s.createdAt
            ? new Date(s.createdAt).toLocaleString()
            : "—";
        const answers = Array.isArray(s.answers) ? s.answers : [];
        const gameMeta = findGame(s.game);
        const title = s.title || (gameMeta && gameMeta.title) || s.game || "Game";
        const status = s.complete ? "Complete" : "Partial";
        const body = answers
          .map(function (a) {
            return (
              "<li>" +
              escapeHtml(a.question) +
              "<br><strong>" +
              escapeHtml(a.answer) +
              "</strong></li>"
            );
          })
          .join("");
        return (
          "<div class='tq-done' style='margin-bottom:1rem'>" +
          "<p class='admin-stats' style='margin:0'>" +
          escapeHtml(title) +
          " · " +
          escapeHtml(when) +
          " · " +
          answers.length +
          " answers · " +
          status +
          "</p>" +
          "<ul>" +
          body +
          "</ul></div>"
        );
      })
      .join("");
  }

  function firstTimeNeverSet() {
    try {
      const raw = localStorage.getItem("cg_firsttime_never");
      const arr = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(arr) ? arr : []);
    } catch (e) {
      return new Set();
    }
  }

  function addFirstTimeNever(q) {
    try {
      const set = firstTimeNeverSet();
      set.add(q);
      localStorage.setItem("cg_firsttime_never", JSON.stringify(Array.from(set)));
    } catch (e) { /* ignore */ }
  }

  function promptListFor(game) {
    if (game.daily) {
      const day = Math.floor(Date.now() / 86400000);
      const i = day % game.prompts.length;
      return [game.prompts[i]];
    }
    if (game.mode === "charades") {
      const list = game.prompts || [];
      if (cgCharadesLevel === "all") return list.slice();
      const filtered = list.filter(function (p) { return p.level === cgCharadesLevel; });
      return (filtered.length ? filtered : list).slice();
    }
    if (game.mode === "firsttime") {
      const never = firstTimeNeverSet();
      const list = (game.prompts || []).filter(function (p) {
        return !never.has(questionLabel(p));
      });
      return (list.length ? list : (game.prompts || []).slice()).slice();
    }
    return game.prompts.slice();
  }

  function questionLabel(p) {
    if (activeGame && activeGame.mode === "knock") {
      const who = (p && p.who) || "Somebody";
      if (knockBeat <= 0) return "Knock knock 🚪";
      if (knockBeat === 1) return who;
      return (p && p.punch) || "…";
    }
    if (p && p.a && p.b) {
      if (activeGame && activeGame.mode === "rather") return "Would you rather…";
      return p.a + "  OR  " + p.b;
    }
    return (p && p.q) || "—";
  }

  function pickVariant(list, salt) {
    if (!list || !list.length) return "";
    const n = Math.abs((salt || 0) + (cgIndex || 0) * 7);
    return list[n % list.length];
  }

  function defaultAnswersFor(mode, game, p) {
    const prompt = p || {};
    if (prompt.default || prompt.guess) {
      return {
        answer: String(prompt.default || ""),
        extra: String(prompt.guess || prompt.extra || ""),
      };
    }

    const q = String(prompt.q || "");
    const ql = q.toLowerCase();
    const id = (game && game.id) || "";
    const round = String(prompt.round || "").toLowerCase();
    const salt =
      (id.length || 0) +
      q.length +
      (cgAnswers ? cgAnswers.length : 0);

    if (mode === "rather") {
      return {
        answer: pickVariant(
          [
            "Because it feels more like us.",
            "That one sounds softer and more fun long-term.",
            "I can already picture us doing this.",
            "Honestly? Fewer regrets with this pick.",
          ],
          salt
        ),
        extra: "",
      };
    }

    if (mode === "story") {
      if (cgIndex === 0) {
        return {
          answer: pickVariant(
            [
              "On a quiet Thursday, we left our phones face-down and walked until the city felt new…",
              "It started with a shared umbrella, one wrong turn, and a bakery that shouldn't have been open…",
              "We made a tiny rule for the night: no plans, only curiosity — and then the train doors closed…",
            ],
            salt
          ),
          extra: "",
        };
      }
      if (cgIndex >= cgPrompts.length - 1) {
        return {
          answer: pickVariant(
            [
              "…and we saved the rest of the story for another night.",
              "…to be continued — same couch, next rainy evening.",
              "…and somehow that became our favorite almost-ending.",
            ],
            salt
          ),
          extra: "",
        };
      }
      const prev = cgAnswers[cgAnswers.length - 1];
      const seed = prev && prev.answer ? prev.answer.slice(0, 40) : "";
      return {
        answer: pickVariant(
          [
            "And because of that, we tried something slightly braver…",
            "Then you looked at me like you already knew the next beat…",
            "A tiny plot twist: we both wanted the same detour…",
            "Next, the world got quieter — just us and one good idea…",
          ],
          salt
        ) + (seed ? "" : ""),
        extra: "",
      };
    }

    if (mode === "rose") {
      if (/thorn/.test(ql)) {
        return {
          answer: pickVariant(
            [
              "A stretch of the day felt heavier than I expected — I'm glad I can say that here.",
              "Something small snagged my mood; naming it already helps.",
              "I carried a quiet worry longer than I needed to.",
            ],
            salt
          ),
          extra: "",
        };
      }
      if (/bud/.test(ql)) {
        return {
          answer: pickVariant(
            [
              "Looking forward to one unhurried hour with you this week.",
              "A soft plan: good food, no rush, and phones away for a bit.",
              "Something small I'm excited for — and doing it together.",
            ],
            salt
          ),
          extra: "",
        };
      }
      return {
        answer: pickVariant(
          [
            "A small win that still made me smile later.",
            "A moment that felt warm for no dramatic reason — just good.",
            "Hearing from you / being with you lifted the day.",
          ],
          salt
        ),
        extra: "",
      };
    }

    if (mode === "knowme") {
      let real = pickVariant(
        [
          "Something cozy and familiar — no overthinking.",
          "Whatever feels like home on a tired day.",
          "A simple favorite I return to without apology.",
        ],
        salt
      );
      if (/meal|food|snack|drink|eat|comfort/.test(ql)) {
        real = pickVariant(
          [
            "Warm noodles or rice when the day was long.",
            "Something salty + something sweet — no debate.",
            "A comfort meal I could eat on repeat.",
          ],
          salt
        );
      } else if (/movie|show|rewatch|song|music/.test(ql)) {
        real = pickVariant(
          [
            "A comfort rewatch I know by heart.",
            "Whatever we already quote at each other.",
            "Something soft that resets my brain.",
          ],
          salt
        );
      } else if (/fear|worry|shy|secret/.test(ql)) {
        real = pickVariant(
          [
            "Being misunderstood when I'm quiet.",
            "Missing a season of us because life got loud.",
            "Not saying the soft thing in time.",
          ],
          salt
        );
      } else if (/gift|compliment|love/.test(ql)) {
        real = pickVariant(
          [
            "A thoughtful little thing that proves you noticed.",
            "Words that feel specific — not generic praise.",
            "Time together without a clock watching us.",
          ],
          salt
        );
      } else if (/sunday|lazy|rain|plan|hobby/.test(ql)) {
        real = pickVariant(
          [
            "Slow morning, soft playlist, nowhere urgent to be.",
            "Errands turned into a tiny adventure together.",
            "One hobby attempt, lots of laughing, zero pressure.",
          ],
          salt
        );
      }
      return {
        answer: real,
        extra: pickVariant(
          [
            "I think you'll say something close to this.",
            "My guess: a cozy, slightly chaotic version of the truth.",
            "Probably the answer that sounds most like you.",
          ],
          salt + 3
        ),
      };
    }

    if (mode === "mirror") {
      let mine = pickVariant(
        [
          "Starting soft — coffee, no rush, and a plan we both like.",
          "Something simple that still feels special because it's us.",
          "A day with room to breathe and one good surprise.",
        ],
        salt
      );
      if (/saturday|weekend|trip|book/.test(ql)) {
        mine = pickVariant(
          [
            "Slow start, then one outing that feels like a mini trip.",
            "Somewhere new-ish nearby — food first, wandering second.",
            "A booked-but-loose plan: tickets optional, vibes required.",
          ],
          salt
        );
      } else if (/loved|love language|habit/.test(ql)) {
        mine = pickVariant(
          [
            "When you check in without me asking.",
            "Small consistent care beats grand gestures.",
            "Being chosen in the ordinary moments.",
          ],
          salt
        );
      } else if (/hard|fear|worry/.test(ql)) {
        mine = pickVariant(
          [
            "Keeping softness when we're both tired.",
            "Saying the hard thing kindly, not perfectly.",
            "Protecting us from noise that isn't ours.",
          ],
          salt
        );
      } else if (/proud/.test(ql)) {
        mine = pickVariant(
          [
            "How we repair after rough edges.",
            "Choosing each other on ordinary Tuesdays.",
            "Growing without losing the playfulness.",
          ],
          salt
        );
      }
      return {
        answer: mine,
        extra: pickVariant(
          [
            "I think you'll answer almost the same — with your twist.",
            "My guess for you: softer words, same heart.",
            "You'll probably name the version that feels safest.",
          ],
          salt + 5
        ),
      };
    }

    if (mode === "log") {
      if (/score|running|tally|result|won|winner|dealt/.test(ql)) {
        return {
          answer: pickVariant(
            ["You 1 — Me 0 (for now)", "Tied 1–1", "Me by a tiny margin", "Close — rematch incoming"],
            salt
          ),
          extra: "",
        };
      }
      if (/funny|banter|moment/.test(ql)) {
        return {
          answer: pickVariant(
            [
              "We both got dramatic about a tiny mistake.",
              "Unexpected laugh mid-turn — that counted as the win.",
              "Trash talk stayed cute. Barely.",
            ],
            salt
          ),
          extra: "",
        };
      }
      if (/category|puzzle|tonight|prompt/.test(ql)) {
        return {
          answer: pickVariant(
            ["Tonight's pick: keep it light and competitive.", "Same challenge, no spoilers until both done.", "Cozy category — high stakes teasing."],
            salt
          ),
          extra: "",
        };
      }
      return {
        answer: pickVariant(
          [
            "Logged — good round, better company.",
            "Done for this beat. Soft win either way.",
            "Noted. Ready for the next step together.",
          ],
          salt
        ),
        extra: "",
      };
    }

    // text + ToD-style prompts
    if (/^dare:|^dare\b|dare:/.test(ql) || round === "dare") {
      return {
        answer: pickVariant(
          [
            "Done ✓ — it felt silly in the best way.",
            "Completed — and yes, I laughed.",
            "Did it. Consent checked, vibes intact.",
            "Finished — your turn to match the energy.",
          ],
          salt
        ),
        extra: "",
      };
    }

    if (/truth:|^truth\b/.test(ql) || round === "truth") {
      return {
        answer: pickVariant(
          [
            "Honest answer: I'm softer about this than I pretend.",
            "The true version is quieter — and more you-shaped.",
            "I'll say the real thing: it matters more than I admit out loud.",
            "Truth: I want us to keep choosing the kind option.",
          ],
          salt
        ),
        extra: "",
      };
    }

    // Alphabet single-letter prompts
    if (/^[A-Z]$/.test(q.trim())) {
      const letter = q.trim().toUpperCase();
      const alphaDefaults = {
        A: "Adventure (even a tiny one)",
        B: "Breakfast in bed energy",
        C: "Coffee + conversation",
        D: "Dancing in the kitchen",
        E: "Early walks together",
        F: "Favorite shared snack",
        G: "Goodnight voice notes",
        H: "Holding hands without a reason",
        I: "Inside jokes only we get",
        J: "Joy that doesn't need an audience",
        K: "Kiss on the forehead",
        L: "Late-night talks",
        M: "Movie night under one blanket",
        N: "New place, same us",
        O: "One more song before bed",
        P: "Picnic plans (even indoors)",
        Q: "Quiet Sunday mornings",
        R: "Rainy-day rewatches",
        S: "Surprise little kindnesses",
        T: "Taking the long way home",
        U: "Us, unhurried",
        V: "Voice you use only with me",
        W: "Weekend with no agenda",
        X: "XOXO in a silly text",
        Y: "Yes to one spontaneous plan",
        Z: "Zoning out together, happily",
      };
      return { answer: alphaDefaults[letter] || letter + " — something that's ours", extra: "" };
    }

    if (/category for tonight/.test(ql)) {
      return {
        answer: pickVariant(
          [
            "Places we've loved",
            "Foods that feel like us",
            "Tiny nicknames & soft words",
            "Shared wins from this year",
          ],
          salt
        ),
        extra: "",
      };
    }

    if (/memory|moment \d|shared memory|timeline/.test(ql) || id === "timeline") {
      if (/order|disagree/.test(ql)) {
        return {
          answer: pickVariant(
            [
              "I think the order is close — we'll argue kindly about one.",
              "Moments 3 and 5 might be swapped in my head.",
              "We remember the feeling the same; the sequence might differ.",
            ],
            salt
          ),
          extra: "",
        };
      }
      return {
        answer: pickVariant(
          [
            "That night we laughed until it got quiet again.",
            "The first time a normal day felt like a favorite.",
            "A small trip / walk that still lives rent-free.",
            "When we chose each other without making a speech about it.",
          ],
          salt
        ),
        extra: "",
      };
    }

    if (/statement|lie|truth or lie|partner's guess|reveal/.test(ql) || id === "twolies") {
      if (/guess/.test(ql)) {
        return { answer: pickVariant(["2", "1", "3"], salt), extra: "" };
      }
      if (/reveal/.test(ql)) {
        return {
          answer: pickVariant(
            [
              "The lie was the flashiest one — the truths are quieter.",
              "Lie revealed; the true stories are better than the fake.",
            ],
            salt
          ),
          extra: "",
        };
      }
      return {
        answer: pickVariant(
          [
            "I once accidentally became the main character of a stranger's story.",
            "I have a tiny superstition I still half-believe.",
            "There's a skill I claim — and one I quietly fake.",
          ],
          salt
        ),
        extra: "",
      };
    }

    if (/song|music|soundtrack|playlist/.test(ql) || id === "songswap") {
      return {
        answer: pickVariant(
          [
            "A soft song that sounds like us on a good day.",
            "Something warm I'd put on while cooking with you.",
            "A track that makes ordinary moments feel cinematic.",
          ],
          salt
        ),
        extra: "",
      };
    }

    if (/photo|scavenger|prompt you|sent/.test(ql) || id === "scavenger") {
      return {
        answer: pickVariant(
          [
            "Found something that made me think of you instantly.",
            "Sent a little proof that I was paying attention today.",
            "A small visual 'thinking of us' — not perfect, just true.",
          ],
          salt
        ),
        extra: "",
      };
    }

    if (/wish|dream|future|hope|looking forward/.test(ql)) {
      return {
        answer: pickVariant(
          [
            "More unhurried time together — and one brave plan.",
            "A future that still leaves room for play.",
            "Us, steadier and softer, with adventures in between.",
          ],
          salt
        ),
        extra: "",
      };
    }

    if (/fear|worry|hard|need|unsure|regret/.test(ql)) {
      return {
        answer: pickVariant(
          [
            "I get quiet when I'm unsure — I'd love gentleness then.",
            "I worry about rushing past the good ordinary days.",
            "What I need most: patience, and knowing we're on the same team.",
          ],
          salt
        ),
        extra: "",
      };
    }

    if (/love|appreciate|proud|safe|favorite|joy|smile/.test(ql)) {
      return {
        answer: pickVariant(
          [
            "The way you make ordinary moments feel chosen.",
            "I feel safest when we're honest and kind at the same time.",
            "A small joy: being known without having to perform.",
          ],
          salt
        ),
        extra: "",
      };
    }

    if (/if |what if|would you|how would/.test(ql) || id === "whatif") {
      return {
        answer: pickVariant(
          [
            "I'd pick the option that keeps us curious and kind.",
            "Honestly? Something playful first — practical second.",
            "We'd figure it out together, probably laughing halfway through.",
          ],
          salt
        ),
        extra: "",
      };
    }

    // Warm general defaults for remaining text games
    return {
      answer: pickVariant(
        [
          "Keeping it honest: this one matters more than it looks.",
          "My soft answer — take it as a starting point.",
          "Something true and simple: I want more of us like this.",
          "I'd say the kind version out loud first.",
          "Real talk: closeness > looking impressive.",
        ],
        salt
      ),
      extra: "",
    };
  }

  function applyDefaultAnswers(mode) {
    const answer = document.getElementById("cg-answer");
    const extra = document.getElementById("cg-extra");
    if (!answer) return;
    const defs = defaultAnswersFor(mode, activeGame, cgPrompts[cgIndex]);
    if (!answer.classList.contains("admin-hidden")) {
      answer.value = defs.answer || "";
      answer.dataset.prefill = "1";
    } else {
      answer.value = "";
      delete answer.dataset.prefill;
    }
    if (extra && !document.getElementById("cg-extra-wrap").classList.contains("admin-hidden")) {
      extra.value = defs.extra || "";
      extra.dataset.prefill = "1";
    } else if (extra) {
      extra.value = "";
      delete extra.dataset.prefill;
    }
  }

  function cgShowPlay() {
    document.getElementById("cg-play").classList.remove("admin-hidden");
    document.getElementById("cg-done").classList.add("admin-hidden");
  }

  async function cgShowDone() {
    document.getElementById("cg-play").classList.add("admin-hidden");
    document.getElementById("cg-done").classList.remove("admin-hidden");
    const art = artFor(activeGame || {});
    const doneEmoji = document.getElementById("cg-done-emoji");
    if (doneEmoji) doneEmoji.textContent = art.emoji || "🎉";
    const doneHero = document.getElementById("cg-done-hero");
    if (doneHero) doneHero.style.cssText = art.style + "margin-bottom:0.75rem;";
    const answered = cgAnswers.filter(function (a) {
      return a.answer !== "(skipped)";
    }).length;
    const msg = document.getElementById("cg-done-msg");
    if (msg) {
      msg.textContent = "Saving responses…";
    }
    document.getElementById("cg-summary").innerHTML = cgAnswers
      .map(function (a) {
        return (
          "<li>" +
          escapeHtml(a.question) +
          "<br><strong>" +
          escapeHtml(a.answer) +
          "</strong></li>"
        );
      })
      .join("");
    fireBurst();
    const saved = await persistGameSession(true);
    if (msg) {
      msg.textContent = saved
        ? "Tracked · " +
          answered +
          " of " +
          cgAnswers.length +
          " answered" +
          (cgBestStreak > 1 ? " · best streak " + cgBestStreak : "") +
          "."
        : "Finished locally — could not sync responses. Check login and retry View responses.";
    }
  }

  function charadesFilteredPrompts() {
    if (!activeGame || activeGame.mode !== "charades") return [];
    const list = activeGame.prompts || [];
    if (cgCharadesLevel === "all") return list.slice();
    return list.filter(function (p) { return p.level === cgCharadesLevel; });
  }

  function ensureCharadesAudio() {
    if (cgAudioCtx) return cgAudioCtx;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) cgAudioCtx = new Ctx();
    } catch (e) { cgAudioCtx = null; }
    return cgAudioCtx;
  }

  function playCharadesBeep(freq, duration, volume) {
    if (cgSoundMuted) return;
    const ctx = ensureCharadesAudio();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq || 880;
      gain.gain.value = volume != null ? volume : 0.08;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + (duration || 0.12));
    } catch (e) { /* ignore */ }
  }

  function updateCharadesClock() {
    const clock = document.getElementById("cg-charades-clock");
    const hand = document.getElementById("cg-charades-hand");
    if (!clock) return;
    const total = cgTimerSeconds > 0 ? cgTimerSeconds : 1;
    const frac = Math.max(0, Math.min(1, cgTimerRemaining / total));
    const deg = Math.round((1 - frac) * 360);
    const half = Math.ceil(cgTimerSeconds / 2);
    let color = "#2f9e44";
    if (cgTimerRemaining <= 30) color = "#e03131";
    else if (cgTimerRemaining <= half) color = "#f59f00";
    clock.style.setProperty("--clock-color", color);
    if (hand) {
      hand.style.background = color;
      hand.style.transform = "rotate(" + deg + "deg)";
    }
  }

  function stopCharadesTimer() {
    if (cgTimerHandle) {
      clearInterval(cgTimerHandle);
      cgTimerHandle = null;
    }
    cgTimerRunning = false;
  }

  function updateCharadesTimerDisplay() {
    const el = document.getElementById("cg-charades-timer");
    if (!el) return;
    const m = Math.floor(cgTimerRemaining / 60);
    const sec = cgTimerRemaining % 60;
    el.textContent = String(m).padStart(2, "0") + ":" + String(sec).padStart(2, "0");
    if (cgTimerRemaining <= 0) el.classList.add("timeup");
    else el.classList.remove("timeup");
    updateCharadesClock();
  }

  function startCharadesTimer() {
    const ctx = ensureCharadesAudio();
    if (ctx && ctx.state === "suspended") { try { ctx.resume(); } catch (e) {} }
    stopCharadesTimer();
    if (cgTimerRemaining <= 0) cgTimerRemaining = cgTimerSeconds;
    updateCharadesTimerDisplay();
    cgTimerRunning = true;
    cgTimerHandle = setInterval(function () {
      if (cgTimerRemaining > 0) {
        cgTimerRemaining -= 1;
        updateCharadesTimerDisplay();
        if (cgTimerRemaining <= 30 && cgTimerRemaining > 0) {
          playCharadesBeep(cgTimerRemaining <= 10 ? 880 : 660, 0.08, 0.07);
        }
        if (cgTimerRemaining <= 0) {
          stopCharadesTimer();
          playCharadesBeep(440, 0.4, 0.12);
        }
      }
    }, 1000);
  }

  function pauseCharadesTimer() {
    stopCharadesTimer();
  }

  function toggleCharadesMute() {
    cgSoundMuted = !cgSoundMuted;
    sessionStorage.setItem("cg_sound_muted", cgSoundMuted ? "1" : "0");
    const btn = document.getElementById("cg-charades-mute");
    if (btn) btn.textContent = cgSoundMuted ? "🔇" : "🔊";
  }

  function resetCharadesTimer() {
    stopCharadesTimer();
    const input = document.getElementById("cg-charades-seconds");
    if (input) {
      const v = Number(input.value);
      if (Number.isFinite(v) && v >= 10) cgTimerSeconds = Math.min(600, v);
    }
    cgTimerRemaining = cgTimerSeconds;
    updateCharadesTimerDisplay();
  }

  function applyCharadesLevel(level) {
    cgCharadesLevel = level || "all";
    sessionStorage.setItem("cg_charades_level", cgCharadesLevel);
    const sel = document.getElementById("cg-charades-level");
    if (sel) sel.value = cgCharadesLevel;
    if (!activeGame || activeGame.mode !== "charades") return;
    const filtered = charadesFilteredPrompts();
    cgPrompts = filtered.length ? shuffleArray(filtered.slice()) : (activeGame.prompts || []).slice();
    cgIndex = 0;
    cgAnswers = [];
    cgSessionId = newSessionId();
    if (filtered.length) {
      persistGameSession(false);
    }
    renderCouplePrompt();
  }

  function revealCharadesHint() {
    if (!activeGame || activeGame.mode !== "charades") return;
    const p = cgPrompts[cgIndex];
    const hints = (p && Array.isArray(p.hints)) ? p.hints : (p && p.hint ? [p.hint] : []);
    if (cgCharadesHintsRevealed >= hints.length) return;
    // deduct time
    cgTimerRemaining = Math.max(0, cgTimerRemaining - 10);
    updateCharadesTimerDisplay();
    if (cgTimerRemaining <= 0) stopCharadesTimer();
    playCharadesBeep(520, 0.15, 0.09);
    cgCharadesHintsRevealed += 1;
    if (!cgTimerRunning) {
      startCharadesTimer();
    }
    const container = document.getElementById("cg-charades-hints");
    if (container) {
      const item = document.createElement("div");
      item.className = "cg-hint-item";
      item.innerHTML = "<strong>Hint " + cgCharadesHintsRevealed + ":</strong> " + escapeHtml(hints[cgCharadesHintsRevealed - 1]);
      container.appendChild(item);
    }
    const btn = document.getElementById("cg-charades-hint-btn");
    if (btn) {
      if (cgCharadesHintsRevealed >= hints.length) {
        btn.classList.add("admin-hidden");
      } else {
        btn.textContent = "Reveal hint " + (cgCharadesHintsRevealed + 1) + " (-10s)";
      }
    }
  }

  function charadesAdvance(label) {
    stopCharadesTimer();
    advanceCoupleGame(label);
    // reset hints
    const container = document.getElementById("cg-charades-hints");
    if (container) container.innerHTML = "";
    const btn = document.getElementById("cg-charades-hint-btn");
    if (btn) btn.classList.remove("admin-hidden");
    // reset timer for next; actor starts manually
    window.setTimeout(function () {
      resetCharadesTimer();
    }, 120);
  }



  function sudokuIdx(r, c) { return r * 9 + c; }

  function sudokuValid(grid, r, c, num) {
    for (let i = 0; i < 9; i += 1) {
      if (grid[sudokuIdx(r, i)] === num) return false;
      if (grid[sudokuIdx(i, c)] === num) return false;
    }
    const br = Math.floor(r / 3) * 3;
    const bc = Math.floor(c / 3) * 3;
    for (let i = 0; i < 3; i += 1) {
      for (let j = 0; j < 3; j += 1) {
        if (grid[sudokuIdx(br + i, bc + j)] === num) return false;
      }
    }
    return true;
  }

  function sudokuSolve(grid) {
    let idx = -1;
    for (let i = 0; i < 81; i += 1) {
      if (grid[i] === 0) { idx = i; break; }
    }
    if (idx === -1) return true;
    const r = Math.floor(idx / 9);
    const c = idx % 9;
    const nums = [1,2,3,4,5,6,7,8,9].sort(function () { return Math.random() - 0.5; });
    for (let k = 0; k < nums.length; k += 1) {
      const n = nums[k];
      if (sudokuValid(grid, r, c, n)) {
        grid[idx] = n;
        if (sudokuSolve(grid)) return true;
        grid[idx] = 0;
      }
    }
    return false;
  }

  function generateSudoku(difficulty) {
    const grid = new Array(81).fill(0);
    for (let b = 0; b < 3; b += 1) {
      const nums = [1,2,3,4,5,6,7,8,9].sort(function () { return Math.random() - 0.5; });
      let i = 0;
      for (let r = 0; r < 3; r += 1) {
        for (let c = 0; c < 3; c += 1) {
          grid[sudokuIdx(b * 3 + r, b * 3 + c)] = nums[i++];
        }
      }
    }
    sudokuSolve(grid);
    const solution = grid.slice();
    const puzzle = grid.slice();
    const removeMap = { easy: 32, medium: 42, hard: 52, expert: 58 };
    const removeCount = removeMap[difficulty] || 42;
    const positions = [];
    for (let i = 0; i < 81; i += 1) positions.push(i);
    positions.sort(function () { return Math.random() - 0.5; });
    for (let i = 0; i < removeCount; i += 1) {
      puzzle[positions[i]] = 0;
    }
    return { puzzle: puzzle, solution: solution };
  }

  function sudokuCandidatesMask(i) {
    return cgSudokuCandidates[i] || 0;
  }

  function sudokuSetCandidate(i, n, on) {
    if (!cgSudokuCandidates[i]) cgSudokuCandidates[i] = 0;
    if (on) cgSudokuCandidates[i] |= (1 << n);
    else cgSudokuCandidates[i] &= ~(1 << n);
  }

  function pushSudokuHistory() {
    cgSudokuHistory.push({
      grid: cgSudokuGrid.slice(),
      cands: cgSudokuCandidates.slice(),
    });
    if (cgSudokuHistory.length > 100) cgSudokuHistory.shift();
  }

  function undoSudoku() {
    const prev = cgSudokuHistory.pop();
    if (!prev) return;
    cgSudokuGrid = prev.grid.slice();
    cgSudokuCandidates = prev.cands.slice();
    renderSudoku();
    updateSudokuCounts();
  }

  function sudokuPeers(i) {
    const r = Math.floor(i / 9);
    const c = i % 9;
    const br = Math.floor(r / 3) * 3;
    const bc = Math.floor(c / 3) * 3;
    const set = new Set();
    for (let k = 0; k < 9; k += 1) {
      set.add(sudokuIdx(r, k));
      set.add(sudokuIdx(k, c));
    }
    for (let rr = 0; rr < 3; rr += 1) {
      for (let cc = 0; cc < 3; cc += 1) {
        set.add(sudokuIdx(br + rr, bc + cc));
      }
    }
    set.delete(i);
    return set;
  }

  function renderSudoku() {
    const gridEl = document.getElementById("cg-sudoku-grid");
    if (!gridEl) return;
    gridEl.innerHTML = "";
    const selectedVal = cgSudokuSelected >= 0 ? cgSudokuGrid[cgSudokuSelected] : 0;
    for (let i = 0; i < 81; i += 1) {
      const cell = document.createElement("div");
      cell.className = "sudoku-cell";
      if (cgSudokuGiven[i]) cell.classList.add("given");
      if (i === cgSudokuSelected) cell.classList.add("selected");
      if (cgSudokuSelected >= 0 && sudokuPeers(cgSudokuSelected).has(i)) cell.classList.add("peer");
      if (selectedVal && cgSudokuGrid[i] === selectedVal && i !== cgSudokuSelected) cell.classList.add("same-num");
      if (cgSudokuGrid[i] !== 0) {
        cell.textContent = cgSudokuGrid[i];
      } else {
        const mask = cgSudokuCandidates[i] || 0;
        if (mask) {
          const candDiv = document.createElement("div");
          candDiv.className = "cands";
          for (let n = 1; n <= 9; n += 1) {
            const sp = document.createElement("span");
            sp.textContent = (mask & (1 << n)) ? String(n) : "";
            candDiv.appendChild(sp);
          }
          cell.appendChild(candDiv);
        }
      }
      cell.setAttribute("data-idx", String(i));
      cell.addEventListener("click", function () {
        cgSudokuSelected = i;
        renderSudoku();
      });
      gridEl.appendChild(cell);
    }
    updateSudokuCounts();
  }

  function updateSudokuCounts() {
    const counts = [0,0,0,0,0,0,0,0,0,0];
    for (let i = 0; i < 81; i += 1) {
      if (cgSudokuGrid[i] !== 0) counts[cgSudokuGrid[i]] += 1;
    }
    for (let n = 1; n <= 9; n += 1) {
      const el = document.querySelector(".sudoku-count[data-count='" + n + "']");
      if (el) el.textContent = counts[n] < 9 ? " (" + (9 - counts[n]) + ")" : "";
    }
  }

  function removeCandidateFromPeers(idx, num) {
    const peers = sudokuPeers(idx);
    peers.forEach(function (p) {
      if (cgSudokuGrid[p] === 0) {
        sudokuSetCandidate(p, num, false);
      }
    });
  }

  function fillSudokuNumber(n) {
    if (cgSudokuSelected < 0) return;
    if (cgSudokuGiven[cgSudokuSelected]) return;
    pushSudokuHistory();
    if (n === 0) {
      cgSudokuGrid[cgSudokuSelected] = 0;
      cgSudokuCandidates[cgSudokuSelected] = 0;
    } else if (cgSudokuPencil) {
      cgSudokuGrid[cgSudokuSelected] = 0;
      const cur = cgSudokuCandidates[cgSudokuSelected] || 0;
      if (cur & (1 << n)) {
        sudokuSetCandidate(cgSudokuSelected, n, false);
      } else {
        sudokuSetCandidate(cgSudokuSelected, n, true);
      }
    } else {
      cgSudokuGrid[cgSudokuSelected] = n;
      cgSudokuCandidates[cgSudokuSelected] = 0;
      removeCandidateFromPeers(cgSudokuSelected, n);
    }
    renderSudoku();
  }

  function newSudokuPuzzle() {
    stopSudokuTimer();
    cgSudokuDifficulty = (document.getElementById("cg-sudoku-difficulty") && document.getElementById("cg-sudoku-difficulty").value) || "medium";
    const gen = generateSudoku(cgSudokuDifficulty);
    cgSudokuGrid = gen.puzzle.slice();
    cgSudokuSolution = gen.solution.slice();
    cgSudokuGiven = gen.puzzle.map(function (v) { return v !== 0; });
    cgSudokuCandidates = new Array(81).fill(0);
    cgSudokuHistory = [];
    cgSudokuSelected = -1;
    renderSudoku();
    startSudokuTimer();
    const status = document.getElementById("cg-sudoku-status");
    if (status) status.textContent = "New " + cgSudokuDifficulty + " puzzle.";
  }

  function checkSudoku() {
    const gridEl = document.getElementById("cg-sudoku-grid");
    if (!gridEl) return;
    let ok = true;
    let empty = false;
    for (let i = 0; i < 81; i += 1) {
      const cell = gridEl.children[i];
      if (!cell) continue;
      cell.classList.remove("error", "correct");
      if (cgSudokuGrid[i] === 0) { empty = true; ok = false; continue; }
      if (cgSudokuGrid[i] !== cgSudokuSolution[i]) {
        ok = false;
        cell.classList.add("error");
      } else {
        cell.classList.add("correct");
      }
    }
    const status = document.getElementById("cg-sudoku-status");
    if (status) {
      if (ok && !empty) {
        status.textContent = "Solved! 🎉";
        stopSudokuTimer();
        fireBurst();
        if (activeGame) {
          const nameInput = document.getElementById("cg-sudoku-name");
          const name = (nameInput && nameInput.value ? nameInput.value : "Anonymous").trim() || "Anonymous";
          advanceCoupleGame(JSON.stringify({ time: cgSudokuTimer, name: name }));
          window.setTimeout(loadSudokuLeaderboard, 300);
        }
      } else if (empty) {
        status.textContent = "Some cells are empty.";
      } else {
        status.textContent = "Some cells are wrong.";
      }
    }
  }

  function sudokuPossible(i) {
    const r = Math.floor(i / 9);
    const c = i % 9;
    const res = [];
    for (let n = 1; n <= 9; n += 1) {
      if (sudokuValid(cgSudokuGrid, r, c, n)) res.push(n);
    }
    return res;
  }

  function findHiddenSingle() {
    // check rows
    for (let r = 0; r < 9; r += 1) {
      for (let n = 1; n <= 9; n += 1) {
        const cells = [];
        for (let c = 0; c < 9; c += 1) {
          const i = sudokuIdx(r, c);
          if (cgSudokuGrid[i] === 0 && sudokuPossible(i).indexOf(n) !== -1) cells.push(i);
        }
        if (cells.length === 1) return { cell: cells[0], num: n, scope: "row " + (r + 1) };
      }
    }
    // check cols
    for (let c = 0; c < 9; c += 1) {
      for (let n = 1; n <= 9; n += 1) {
        const cells = [];
        for (let r = 0; r < 9; r += 1) {
          const i = sudokuIdx(r, c);
          if (cgSudokuGrid[i] === 0 && sudokuPossible(i).indexOf(n) !== -1) cells.push(i);
        }
        if (cells.length === 1) return { cell: cells[0], num: n, scope: "column " + (c + 1) };
      }
    }
    // check boxes
    for (let b = 0; b < 9; b += 1) {
      const br = Math.floor(b / 3) * 3;
      const bc = (b % 3) * 3;
      for (let n = 1; n <= 9; n += 1) {
        const cells = [];
        for (let r = 0; r < 3; r += 1) {
          for (let c = 0; c < 3; c += 1) {
            const i = sudokuIdx(br + r, bc + c);
            if (cgSudokuGrid[i] === 0 && sudokuPossible(i).indexOf(n) !== -1) cells.push(i);
          }
        }
        if (cells.length === 1) return { cell: cells[0], num: n, scope: "box " + (b + 1) };
      }
    }
    return null;
  }

  function hintSudoku() {
    const empties = [];
    for (let i = 0; i < 81; i += 1) {
      if (cgSudokuGrid[i] === 0) empties.push(i);
    }
    if (!empties.length) return;
    const status = document.getElementById("cg-sudoku-status");
    cgSudokuSelected = -1;

    if (cgSudokuHintLevel === "easy") {
      // reveal a naked single
      let chosen = -1;
      let possible = [];
      for (let i = 0; i < empties.length; i += 1) {
        const p = sudokuPossible(empties[i]);
        if (p.length === 1) { chosen = empties[i]; possible = p; break; }
      }
      if (chosen === -1) {
        let best = empties[0];
        let bestPoss = sudokuPossible(best);
        for (let i = 1; i < empties.length; i += 1) {
          const p = sudokuPossible(empties[i]);
          if (p.length < bestPoss.length) { best = empties[i]; bestPoss = p; }
        }
        chosen = best;
        possible = bestPoss;
      }
      pushSudokuHistory();
      const val = possible.length === 1 ? possible[0] : cgSudokuSolution[chosen];
      cgSudokuGrid[chosen] = val;
      cgSudokuCandidates[chosen] = 0;
      removeCandidateFromPeers(chosen, val);
      cgSudokuSelected = chosen;
      renderSudoku();
      const r = Math.floor(chosen / 9) + 1;
      const c = chosen % 9 + 1;
      if (status) status.textContent = "Easy hint: cell (" + r + "," + c + ") = " + val + ".";
      return;
    }

    if (cgSudokuHintLevel === "medium") {
      // show candidates for the cell with fewest possibilities
      let best = empties[0];
      let bestPoss = sudokuPossible(best);
      for (let i = 1; i < empties.length; i += 1) {
        const p = sudokuPossible(empties[i]);
        if (p.length < bestPoss.length) { best = empties[i]; bestPoss = p; }
      }
      const r = Math.floor(best / 9) + 1;
      const c = best % 9 + 1;
      cgSudokuSelected = best;
      renderSudoku();
      if (status) status.textContent = "Medium hint: cell (" + r + "," + c + ") can be " + bestPoss.join(", ") + ".";
      return;
    }

    if (cgSudokuHintLevel === "hard") {
      const hs = findHiddenSingle();
      if (hs) {
        const r = Math.floor(hs.cell / 9) + 1;
        const c = hs.cell % 9 + 1;
        cgSudokuSelected = hs.cell;
        renderSudoku();
        if (status) status.textContent = "Hard hint: in " + hs.scope + ", " + hs.num + " can only go in cell (" + r + "," + c + ").";
      } else {
        if (status) status.textContent = "Hard hint: no hidden single found; try eliminating candidates.";
      }
      return;
    }

    // hardest: strategic tip
    const tips = [
      "Look for a row, column, or box with many filled cells.",
      "Try scanning for a number that appears 8 times already.",
      "Use pencil marks to track remaining candidates.",
      "Check each 3x3 box for missing numbers.",
    ];
    if (status) status.textContent = "Hardest hint: " + tips[Math.floor(Math.random() * tips.length)];
  }

  function solveSudokuAll() {
    pushSudokuHistory();
    cgSudokuGrid = cgSudokuSolution.slice();
    cgSudokuCandidates = new Array(81).fill(0);
    renderSudoku();
    const status = document.getElementById("cg-sudoku-status");
    if (status) status.textContent = "Solved.";
  }

  function startSudokuTimer() {
    stopSudokuTimer();
    cgSudokuTimer = 0;
    const el = document.getElementById("cg-sudoku-timer");
    if (el) el.textContent = "00:00";
    cgSudokuTimerHandle = setInterval(function () {
      cgSudokuTimer += 1;
      const m = Math.floor(cgSudokuTimer / 60);
      const sec = cgSudokuTimer % 60;
      const el2 = document.getElementById("cg-sudoku-timer");
      if (el2) el2.textContent = String(m).padStart(2, "0") + ":" + String(sec).padStart(2, "0");
    }, 1000);
  }

  async function loadSudokuLeaderboard() {
    const listEl = document.getElementById("cg-sudoku-leaderboard-list");
    const wrap = document.getElementById("cg-sudoku-leaderboard");
    if (!listEl) return;
    if (wrap) wrap.classList.remove("admin-hidden");
    listEl.innerHTML = "<li>Loading…</li>";
    try {
      const res = await fetch("/api/admin/game?game=sudoku", {
        headers: { Authorization: "Bearer " + adminToken() },
      });
      const data = await res.json().catch(function () { return {}; });
      if (!data || !data.ok) {
        listEl.innerHTML = "<li>Could not load.</li>";
        return;
      }
      const rows = [];
      (data.sessions || []).forEach(function (sess) {
        (sess.answers || []).forEach(function (a) {
          try {
            const obj = JSON.parse(a.answer);
            if (obj && typeof obj.time === "number") {
              rows.push({ time: obj.time, name: obj.name || "Anonymous" });
            }
          } catch (e) { /* skip */ }
        });
      });
      rows.sort(function (x, y) { return x.time - y.time; });
      const top = rows.slice(0, 10);
      if (!top.length) {
        listEl.innerHTML = "<li>No times yet.</li>";
        return;
      }
      listEl.innerHTML = top.map(function (r, i) {
        const m = Math.floor(r.time / 60);
        const sec = r.time % 60;
        return "<li>" + (i + 1) + ". " + escapeHtml(r.name) + " — " + String(m).padStart(2, "0") + ":" + String(sec).padStart(2, "0") + "</li>";
      }).join("");
    } catch (e) {
      listEl.innerHTML = "<li>Could not load.</li>";
    }
  }

  function stopSudokuTimer() {
    if (cgSudokuTimerHandle) {
      clearInterval(cgSudokuTimerHandle);
      cgSudokuTimerHandle = null;
    }
  }


  const CROSSWORD_PUZZLES = [
    {
      size: 5,
      solution: "SPARE#####LEND#####", // not used; we'll use grid below
    },
  ];

  // We'll instead define puzzles as grid arrays.
  const CW_PUZZLES = {
    "movies": [
      {
        grid: ["T", "I", "T", "A", "N", "I", "#", "#", "#", "#", "G", "#", "#", "#", "#", "E", "#", "#", "#", "#", "R", "#", "#", "#", "#"],
        clues: {
          across: [{ num: 1, text: "Across (5 letters)", cells: [0, 1, 2, 3, 4] }],
          down: [{ num: 1, text: "Down (5 letters)", cells: [0, 5, 10, 15, 20] }],
        },
      },
      {
        grid: ["B", "R", "A", "I", "N", "L", "#", "#", "#", "#", "O", "#", "#", "#", "#", "O", "#", "#", "#", "#", "D", "#", "#", "#", "#"],
        clues: {
          across: [{ num: 1, text: "Across (5 letters)", cells: [0, 1, 2, 3, 4] }],
          down: [{ num: 1, text: "Down (5 letters)", cells: [0, 5, 10, 15, 20] }],
        },
      },
      {
        grid: ["S", "T", "A", "R", "S", "H", "#", "#", "#", "#", "I", "#", "#", "#", "#", "N", "#", "#", "#", "#", "E", "#", "#", "#", "#"],
        clues: {
          across: [{ num: 1, text: "Across (5 letters)", cells: [0, 1, 2, 3, 4] }],
          down: [{ num: 1, text: "Down (5 letters)", cells: [0, 5, 10, 15, 20] }],
        },
      },
      {
        grid: ["P", "L", "A", "N", "T", "O", "#", "#", "#", "#", "I", "#", "#", "#", "#", "N", "#", "#", "#", "#", "T", "#", "#", "#", "#"],
        clues: {
          across: [{ num: 1, text: "Across (5 letters)", cells: [0, 1, 2, 3, 4] }],
          down: [{ num: 1, text: "Down (5 letters)", cells: [0, 5, 10, 15, 20] }],
        },
      },
      {
        grid: ["C", "L", "O", "U", "D", "L", "#", "#", "#", "#", "I", "#", "#", "#", "#", "M", "#", "#", "#", "#", "B", "#", "#", "#", "#"],
        clues: {
          across: [{ num: 1, text: "Across (5 letters)", cells: [0, 1, 2, 3, 4] }],
          down: [{ num: 1, text: "Down (5 letters)", cells: [0, 5, 10, 15, 20] }],
        },
      },
    ],
    "hard": [
      {
        grid: ["A", "B", "Y", "S", "S", "C", "#", "#", "#", "#", "R", "#", "#", "#", "#", "I", "#", "#", "#", "#", "D", "#", "#", "#", "#"],
        clues: {
          across: [{ num: 1, text: "Across (5 letters)", cells: [0, 1, 2, 3, 4] }],
          down: [{ num: 1, text: "Down (5 letters)", cells: [0, 5, 10, 15, 20] }],
        },
      },
      {
        grid: ["C", "R", "Y", "P", "T", "R", "#", "#", "#", "#", "I", "#", "#", "#", "#", "S", "#", "#", "#", "#", "P", "#", "#", "#", "#"],
        clues: {
          across: [{ num: 1, text: "Across (5 letters)", cells: [0, 1, 2, 3, 4] }],
          down: [{ num: 1, text: "Down (5 letters)", cells: [0, 5, 10, 15, 20] }],
        },
      },
      {
        grid: ["D", "W", "A", "R", "F", "R", "#", "#", "#", "#", "O", "#", "#", "#", "#", "W", "#", "#", "#", "#", "N", "#", "#", "#", "#"],
        clues: {
          across: [{ num: 1, text: "Across (5 letters)", cells: [0, 1, 2, 3, 4] }],
          down: [{ num: 1, text: "Down (5 letters)", cells: [0, 5, 10, 15, 20] }],
        },
      },
      {
        grid: ["F", "L", "U", "F", "F", "R", "#", "#", "#", "#", "O", "#", "#", "#", "#", "S", "#", "#", "#", "#", "T", "#", "#", "#", "#"],
        clues: {
          across: [{ num: 1, text: "Across (5 letters)", cells: [0, 1, 2, 3, 4] }],
          down: [{ num: 1, text: "Down (5 letters)", cells: [0, 5, 10, 15, 20] }],
        },
      },
      {
        grid: ["G", "L", "Y", "P", "H", "R", "#", "#", "#", "#", "A", "#", "#", "#", "#", "S", "#", "#", "#", "#", "P", "#", "#", "#", "#"],
        clues: {
          across: [{ num: 1, text: "Across (5 letters)", cells: [0, 1, 2, 3, 4] }],
          down: [{ num: 1, text: "Down (5 letters)", cells: [0, 5, 10, 15, 20] }],
        },
      },
    ],
    "cartoons": [
      {
        grid: ["A", "S", "T", "R", "O", "N", "#", "#", "#", "#", "I", "#", "#", "#", "#", "M", "#", "#", "#", "#", "E", "#", "#", "#", "#"],
        clues: {
          across: [{ num: 1, text: "Across (5 letters)", cells: [0, 1, 2, 3, 4] }],
          down: [{ num: 1, text: "Down (5 letters)", cells: [0, 5, 10, 15, 20] }],
        },
      },
      {
        grid: ["T", "O", "M", "#", "#", "W", "#", "#", "#", "#", "E", "#", "#", "#", "#", "E", "#", "#", "#", "#", "T", "#", "#", "#", "#"],
        clues: {
          across: [{ num: 1, text: "Across (3 letters)", cells: [0, 1, 2] }],
          down: [{ num: 1, text: "Down (5 letters)", cells: [0, 5, 10, 15, 20] }],
        },
      },
      {
        grid: ["D", "O", "R", "A", "#", "O", "#", "#", "#", "#", "N", "#", "#", "#", "#", "A", "#", "#", "#", "#", "L", "#", "#", "#", "#"],
        clues: {
          across: [{ num: 1, text: "Across (4 letters)", cells: [0, 1, 2, 3] }],
          down: [{ num: 1, text: "Down (5 letters)", cells: [0, 5, 10, 15, 20] }],
        },
      },
      {
        grid: ["J", "E", "R", "R", "Y", "I", "#", "#", "#", "#", "M", "#", "#", "#", "#", "M", "#", "#", "#", "#", "Y", "#", "#", "#", "#"],
        clues: {
          across: [{ num: 1, text: "Across (5 letters)", cells: [0, 1, 2, 3, 4] }],
          down: [{ num: 1, text: "Down (5 letters)", cells: [0, 5, 10, 15, 20] }],
        },
      },
      {
        grid: ["P", "L", "U", "T", "O", "O", "#", "#", "#", "#", "I", "#", "#", "#", "#", "N", "#", "#", "#", "#", "T", "#", "#", "#", "#"],
        clues: {
          across: [{ num: 1, text: "Across (5 letters)", cells: [0, 1, 2, 3, 4] }],
          down: [{ num: 1, text: "Down (5 letters)", cells: [0, 5, 10, 15, 20] }],
        },
      },
    ],
    "actors": [
      {
        grid: ["A", "M", "I", "T", "#", "N", "#", "#", "#", "#", "I", "#", "#", "#", "#", "L", "#", "#", "#", "#", "#", "#", "#", "#", "#"],
        clues: {
          across: [{ num: 1, text: "Across (4 letters)", cells: [0, 1, 2, 3] }],
          down: [{ num: 1, text: "Down (4 letters)", cells: [0, 5, 10, 15] }],
        },
      },
      {
        grid: ["S", "A", "I", "F", "#", "H", "#", "#", "#", "#", "A", "#", "#", "#", "#", "H", "#", "#", "#", "#", "#", "#", "#", "#", "#"],
        clues: {
          across: [{ num: 1, text: "Across (4 letters)", cells: [0, 1, 2, 3] }],
          down: [{ num: 1, text: "Down (4 letters)", cells: [0, 5, 10, 15] }],
        },
      },
      {
        grid: ["A", "J", "A", "Y", "#", "K", "#", "#", "#", "#", "S", "#", "#", "#", "#", "H", "#", "#", "#", "#", "#", "#", "#", "#", "#"],
        clues: {
          across: [{ num: 1, text: "Across (4 letters)", cells: [0, 1, 2, 3] }],
          down: [{ num: 1, text: "Down (4 letters)", cells: [0, 5, 10, 15] }],
        },
      },
      {
        grid: ["R", "A", "N", "I", "#", "I", "#", "#", "#", "#", "S", "#", "#", "#", "#", "H", "#", "#", "#", "#", "I", "#", "#", "#", "#"],
        clues: {
          across: [{ num: 1, text: "Across (4 letters)", cells: [0, 1, 2, 3] }],
          down: [{ num: 1, text: "Down (5 letters)", cells: [0, 5, 10, 15, 20] }],
        },
      },
      {
        grid: ["H", "E", "M", "A", "#", "R", "#", "#", "#", "#", "I", "#", "#", "#", "#", "T", "#", "#", "#", "#", "H", "#", "#", "#", "#"],
        clues: {
          across: [{ num: 1, text: "Across (4 letters)", cells: [0, 1, 2, 3] }],
          down: [{ num: 1, text: "Down (5 letters)", cells: [0, 5, 10, 15, 20] }],
        },
      },
    ],
    "legends": [
      {
        grid: ["A", "S", "H", "O", "K", "K", "#", "#", "#", "#", "B", "#", "#", "#", "#", "A", "#", "#", "#", "#", "R", "#", "#", "#", "#"],
        clues: {
          across: [{ num: 1, text: "Across (5 letters)", cells: [0, 1, 2, 3, 4] }],
          down: [{ num: 1, text: "Down (5 letters)", cells: [0, 5, 10, 15, 20] }],
        },
      },
      {
        grid: ["H", "E", "R", "O", "#", "O", "#", "#", "#", "#", "N", "#", "#", "#", "#", "O", "#", "#", "#", "#", "R", "#", "#", "#", "#"],
        clues: {
          across: [{ num: 1, text: "Across (4 letters)", cells: [0, 1, 2, 3] }],
          down: [{ num: 1, text: "Down (5 letters)", cells: [0, 5, 10, 15, 20] }],
        },
      },
      {
        grid: ["B", "R", "A", "V", "E", "O", "#", "#", "#", "#", "L", "#", "#", "#", "#", "D", "#", "#", "#", "#", "#", "#", "#", "#", "#"],
        clues: {
          across: [{ num: 1, text: "Across (5 letters)", cells: [0, 1, 2, 3, 4] }],
          down: [{ num: 1, text: "Down (4 letters)", cells: [0, 5, 10, 15] }],
        },
      },
      {
        grid: ["G", "L", "O", "R", "Y", "R", "#", "#", "#", "#", "E", "#", "#", "#", "#", "A", "#", "#", "#", "#", "T", "#", "#", "#", "#"],
        clues: {
          across: [{ num: 1, text: "Across (5 letters)", cells: [0, 1, 2, 3, 4] }],
          down: [{ num: 1, text: "Down (5 letters)", cells: [0, 5, 10, 15, 20] }],
        },
      },
      {
        grid: ["Q", "U", "E", "S", "T", "U", "#", "#", "#", "#", "E", "#", "#", "#", "#", "E", "#", "#", "#", "#", "N", "#", "#", "#", "#"],
        clues: {
          across: [{ num: 1, text: "Across (5 letters)", cells: [0, 1, 2, 3, 4] }],
          down: [{ num: 1, text: "Down (5 letters)", cells: [0, 5, 10, 15, 20] }],
        },
      },
    ],
    "war": [
      {
        grid: ["T", "A", "N", "K", "#", "R", "#", "#", "#", "#", "O", "#", "#", "#", "#", "O", "#", "#", "#", "#", "P", "#", "#", "#", "#"],
        clues: {
          across: [{ num: 1, text: "Across (4 letters)", cells: [0, 1, 2, 3] }],
          down: [{ num: 1, text: "Down (5 letters)", cells: [0, 5, 10, 15, 20] }],
        },
      },
      {
        grid: ["G", "U", "N", "#", "#", "U", "#", "#", "#", "#", "A", "#", "#", "#", "#", "R", "#", "#", "#", "#", "D", "#", "#", "#", "#"],
        clues: {
          across: [{ num: 1, text: "Across (3 letters)", cells: [0, 1, 2] }],
          down: [{ num: 1, text: "Down (5 letters)", cells: [0, 5, 10, 15, 20] }],
        },
      },
      {
        grid: ["B", "O", "M", "B", "#", "R", "#", "#", "#", "#", "A", "#", "#", "#", "#", "V", "#", "#", "#", "#", "E", "#", "#", "#", "#"],
        clues: {
          across: [{ num: 1, text: "Across (4 letters)", cells: [0, 1, 2, 3] }],
          down: [{ num: 1, text: "Down (5 letters)", cells: [0, 5, 10, 15, 20] }],
        },
      },
      {
        grid: ["A", "R", "M", "Y", "#", "R", "#", "#", "#", "#", "M", "#", "#", "#", "#", "O", "#", "#", "#", "#", "R", "#", "#", "#", "#"],
        clues: {
          across: [{ num: 1, text: "Across (4 letters)", cells: [0, 1, 2, 3] }],
          down: [{ num: 1, text: "Down (5 letters)", cells: [0, 5, 10, 15, 20] }],
        },
      },
      {
        grid: ["S", "I", "E", "G", "E", "W", "#", "#", "#", "#", "O", "#", "#", "#", "#", "R", "#", "#", "#", "#", "D", "#", "#", "#", "#"],
        clues: {
          across: [{ num: 1, text: "Across (5 letters)", cells: [0, 1, 2, 3, 4] }],
          down: [{ num: 1, text: "Down (5 letters)", cells: [0, 5, 10, 15, 20] }],
        },
      },
    ],
  };
  const GUARDIAN_PUZZLE_17650 = {
    size: 13,
    grid: ["D", "I", "S", "O", "W", "N", "#", "S", "T", "A", "T", "U", "S", "I", "#", "O", "#", "I", "#", "T", "#", "H", "#", "R", "#", "P", "V", "I", "N", "T", "N", "E", "R", "#", "R", "H", "I", "N", "O", "E", "#", "A", "#", "E", "#", "A", "#", "U", "#", "N", "#", "O", "S", "C", "R", "U", "B", "#", "G", "I", "M", "M", "I", "C", "K", "T", "#", "#", "#", "A", "#", "E", "#", "#", "#", "T", "#", "Y", "#", "P", "T", "E", "R", "O", "D", "A", "C", "T", "Y", "L", "#", "S", "#", "A", "#", "#", "#", "I", "#", "H", "#", "#", "#", "G", "W", "E", "L", "F", "A", "R", "E", "#", "E", "I", "D", "E", "R", "I", "#", "L", "#", "L", "#", "N", "#", "R", "#", "E", "#", "O", "T", "A", "B", "O", "O", "#", "N", "O", "V", "E", "L", "T", "Y", "C", "#", "O", "#", "H", "#", "E", "#", "I", "#", "T", "#", "N", "H", "E", "Y", "D", "A", "Y", "#", "C", "L", "E", "A", "V", "E"],
    clues: {
      across: [
        { num: 1, text: "Wash one\u2019s hands of (6)", cells: [0, 1, 2, 3, 4, 5] },
        { num: 4, text: "Distinction (6)", cells: [7, 8, 9, 10, 11, 12] },
        { num: 9, text: "Merlot merchant? (7)", cells: [26, 27, 28, 29, 30, 31, 32] },
        { num: 10, text: "Black or white charger? (5)", cells: [34, 35, 36, 37, 38] },
        { num: 11, text: "Erase (5)", cells: [52, 53, 54, 55, 56] },
        { num: 12, text: "Stunt (7)", cells: [58, 59, 60, 61, 62, 63, 64] },
        { num: 13, text: "Prehistoric winger? (11)", cells: [79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89] },
        { num: 18, text: "Benefit (7)", cells: [104, 105, 106, 107, 108, 109, 110] },
        { num: 20, text: "Duck (5)", cells: [112, 113, 114, 115, 116] },
        { num: 22, text: "Verboten (5)", cells: [130, 131, 132, 133, 134] },
        { num: 23, text: "Uniqueness \u2013 kind of song (7)", cells: [136, 137, 138, 139, 140, 141, 142] },
        { num: 24, text: "Prime (6)", cells: [156, 157, 158, 159, 160, 161] },
        { num: 25, text: "Sever \u2013 stick (6)", cells: [163, 164, 165, 166, 167, 168] },
      ],
      down: [
        { num: 1, text: "Strip (6)", cells: [0, 13, 26, 39, 52, 65] },
        { num: 2, text: "Presence detection \u2013 roans (anag) (5)", cells: [2, 15, 28, 41, 54] },
        { num: 3, text: "Merlot server? (4,3)", cells: [4, 17, 30, 43, 56, 69, 82] },
        { num: 5, text: "Buzz (5)", cells: [8, 21, 34, 47, 60] },
        { num: 6, text: "(Holy) threesome (7)", cells: [10, 23, 36, 49, 62, 75, 88] },
        { num: 7, text: "Uncanny (6)", cells: [12, 25, 38, 51, 64, 77] },
        { num: 8, text: "Female actor (11)", cells: [19, 32, 45, 58, 71, 84, 97, 110, 123, 136, 149] },
        { num: 14, text: "Furniture item \u2013 lofty lad? (7)", cells: [80, 93, 106, 119, 132, 145, 158] },
        { num: 15, text: "Herb leaves with anise taste (7)", cells: [86, 99, 112, 125, 138, 151, 164] },
        { num: 16, text: "On-off device (6)", cells: [91, 104, 117, 130, 143, 156] },
        { num: 17, text: "Coastline projection (6)", cells: [103, 116, 129, 142, 155, 168] },
        { num: 19, text: "Hawaiian best wishes (5)", cells: [108, 121, 134, 147, 160] },
        { num: 21, text: "Fourth Greek letter (5)", cells: [114, 127, 140, 153, 166] },
      ],
    },
  };
  const GUARDIAN_PUZZLE_17651 = {
    size: 13,
    grid: ["#", "B", "R", "I", "N", "K", "M", "A", "N", "S", "H", "I", "P", "H", "#", "E", "#", "U", "#", "I", "#", "E", "#", "O", "#", "A", "O", "F", "F", "A", "L", "#", "N", "E", "W", "T", "O", "W", "N", "R", "#", "U", "#", "L", "#", "N", "#", "D", "#", "H", "#", "T", "N", "O", "S", "H", "#", "H", "O", "M", "E", "M", "A", "D", "E", "O", "#", "A", "#", "S", "#", "W", "#", "L", "#", "#", "#", "C", "F", "A", "L", "L", "O", "W", "#", "W", "H", "O", "O", "S", "H", "A", "#", "#", "#", "M", "#", "B", "#", "I", "#", "C", "#", "N", "F", "I", "R", "E", "B", "A", "L", "L", "#", "Y", "E", "T", "I", "R", "#", "E", "#", "R", "#", "O", "#", "A", "#", "A", "#", "C", "I", "N", "F", "L", "E", "C", "T", "#", "L", "I", "N", "G", "O", "C", "#", "I", "#", "R", "#", "C", "#", "M", "#", "I", "#", "N", "A", "S", "T", "R", "O", "P", "H", "Y", "S", "I", "C", "S", "#"],
    clues: {
      across: [
        { num: 1, text: "Tightrope-walking policy? (12)", cells: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] },
        { num: 9, text: "Entrails (5)", cells: [26, 27, 28, 29, 30] },
        { num: 10, text: "Post-war urban creation? (3,4)", cells: [32, 33, 34, 35, 36, 37, 38] },
        { num: 11, text: "Food (4)", cells: [52, 53, 54, 55] },
        { num: 12, text: "Not shop-bought (eg food) (4-4)", cells: [57, 58, 59, 60, 61, 62, 63, 64] },
        { num: 14, text: "As land without crops (6)", cells: [78, 79, 80, 81, 82, 83] },
        { num: 15, text: "Flow rapidly (6)", cells: [85, 86, 87, 88, 89, 90] },
        { num: 18, text: "Live wire (8)", cells: [104, 105, 106, 107, 108, 109, 110, 111] },
        { num: 20, text: "Sasquatch kin? (4)", cells: [113, 114, 115, 116] },
        { num: 22, text: "Attune \u2013 bend \u2013 turn course (7)", cells: [130, 131, 132, 133, 134, 135, 136] },
        { num: 23, text: "Jargon (5)", cells: [138, 139, 140, 141, 142] },
        { num: 24, text: "Science concerned with celestial observation (12)", cells: [156, 157, 158, 159, 160, 161, 162, 163, 164, 165, 166, 167] },
      ],
      down: [
        { num: 2, text: "A snubbing (7)", cells: [2, 15, 28, 41, 54, 67, 80] },
        { num: 3, text: "With non-existent value (4)", cells: [4, 17, 30, 43] },
        { num: 4, text: "Tiny swimmer (6)", cells: [6, 19, 32, 45, 58, 71] },
        { num: 5, text: "Indian metropolis (3,5)", cells: [8, 21, 34, 47, 60, 73, 86, 99] },
        { num: 6, text: "Fuss (3-2)", cells: [10, 23, 36, 49, 62] },
        { num: 7, text: "Removal van \u2013 innocent chap (anag) (12)", cells: [12, 25, 38, 51, 64, 77, 90, 103, 116, 129, 142, 155] },
        { num: 8, text: "East-facing part of continent (4,2,6)", cells: [13, 26, 39, 52, 65, 78, 91, 104, 117, 130, 143, 156] },
        { num: 13, text: "Wide headgear (8)", cells: [69, 82, 95, 108, 121, 134, 147, 160] },
        { num: 16, text: "Of Arctic or Antarctic waters? (7)", cells: [88, 101, 114, 127, 140, 153, 166] },
        { num: 17, text: "Smudge \u2013 ink ___ (6)", cells: [97, 110, 123, 136, 149, 162] },
        { num: 19, text: "Patch up (5)", cells: [106, 119, 132, 145, 158] },
        { num: 21, text: "Donation (4)", cells: [125, 138, 151, 164] },
      ],
    },
  };
  const GUARDIAN_PUZZLE_17652 = {
    size: 13,
    grid: ["F", "L", "Y", "I", "N", "G", "T", "R", "A", "P", "E", "Z", "E", "I", "#", "E", "#", "O", "#", "I", "#", "C", "#", "L", "#", "L", "G", "E", "L", "#", "R", "E", "C", "O", "N", "V", "E", "N", "E", "H", "#", "L", "#", "M", "#", "K", "#", "E", "#", "C", "#", "C", "T", "W", "O", "F", "A", "C", "E", "D", "#", "A", "T", "I", "T", "#", "#", "W", "#", "L", "#", "R", "#", "V", "#", "R", "#", "O", "W", "A", "F", "F", "L", "E", "#", "J", "U", "N", "I", "O", "R", "O", "#", "I", "#", "Y", "#", "R", "#", "V", "#", "C", "#", "#", "M", "A", "N", "X", "#", "R", "E", "B", "U", "F", "F", "E", "D", "B", "#", "T", "#", "E", "#", "G", "#", "Z", "#", "E", "#", "O", "A", "Q", "U", "A", "P", "L", "A", "N", "E", "#", "N", "E", "W", "T", "#", "N", "#", "E", "#", "I", "#", "L", "#", "C", "#", "N", "S", "P", "A", "C", "E", "I", "N", "V", "A", "D", "E", "R", "S"],
    clues: {
      across: [
        { num: 1, text: "Big-top swinger? (6,7)", cells: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] },
        { num: 8, text: "Come together (3)", cells: [26, 27, 28] },
        { num: 9, text: "Come together again (9)", cells: [30, 31, 32, 33, 34, 35, 36, 37, 38] },
        { num: 10, text: "As Janus? (3-5)", cells: [52, 53, 54, 55, 56, 57, 58, 59] },
        { num: 11, text: "Active (2,2)", cells: [61, 62, 63, 64] },
        { num: 13, text: "Blabber (6)", cells: [78, 79, 80, 81, 82, 83] },
        { num: 14, text: "Young(ster) (6)", cells: [85, 86, 87, 88, 89, 90] },
        { num: 16, text: "Cat breed (4)", cells: [104, 105, 106, 107] },
        { num: 17, text: "Knocked back (8)", cells: [109, 110, 111, 112, 113, 114, 115, 116] },
        { num: 20, text: "Steer (car) over puddle with little traction (9)", cells: [130, 131, 132, 133, 134, 135, 136, 137, 138] },
        { num: 21, text: "Just hatched? (3)", cells: [140, 141, 142] },
        { num: 22, text: "1980s zapping game (5,8)", cells: [156, 157, 158, 159, 160, 161, 162, 163, 164, 165, 166, 167, 168] },
      ],
      down: [
        { num: 1, text: "Donnybrook (5)", cells: [0, 13, 26, 39, 52] },
        { num: 2, text: "Tropical fish (9,4)", cells: [2, 15, 28, 41, 54, 67, 80, 93, 106, 119, 132, 145, 158] },
        { num: 3, text: "By and large (8)", cells: [4, 17, 30, 43, 56, 69, 82, 95] },
        { num: 4, text: "Heart (6)", cells: [6, 19, 32, 45, 58, 71] },
        { num: 5, text: "Spots (4)", cells: [8, 21, 34, 47] },
        { num: 6, text: "Charged barrier (8,5)", cells: [10, 23, 36, 49, 62, 75, 88, 101, 114, 127, 140, 153, 166] },
        { num: 7, text: "Voter (7)", cells: [12, 25, 38, 51, 64, 77, 90] },
        { num: 12, text: "Buzzing instrument (8)", cells: [73, 86, 99, 112, 125, 138, 151, 164] },
        { num: 13, text: "Marsupials (7)", cells: [78, 91, 104, 117, 130, 143, 156] },
        { num: 15, text: "Once more acquire \u2013 regina (anag) (6)", cells: [97, 110, 123, 136, 149, 162] },
        { num: 18, text: "Uplands (going the other way?) (5)", cells: [116, 129, 142, 155, 168] },
        { num: 19, text: "Sword type (4)", cells: [121, 134, 147, 160] },
      ],
    },
  };
  const GUARDIAN_PUZZLE_17653 = {
    size: 13,
    grid: ["U", "N", "I", "O", "N", "J", "A", "C", "K", "#", "P", "#", "J", "#", "O", "#", "O", "#", "O", "#", "O", "#", "M", "O", "J", "O", "P", "O", "P", "P", "Y", "C", "O", "C", "K", "#", "W", "#", "B", "#", "K", "#", "S", "#", "K", "#", "K", "#", "I", "D", "E", "S", "S", "#", "B", "#", "B", "E", "L", "L", "E", "#", "E", "#", "W", "M", "A", "I", "N", "L", "Y", "#", "E", "M", "B", "R", "Y", "O", "A", "#", "L", "#", "E", "#", "#", "#", "O", "#", "K", "#", "R", "R", "E", "L", "I", "E", "F", "#", "S", "T", "R", "E", "E", "T", "T", "#", "A", "#", "P", "I", "X", "I", "E", "#", "G", "#", "H", "C", "U", "B", "A", "#", "R", "#", "Z", "#", "O", "#", "A", "#", "A", "#", "O", "#", "M", "E", "Z", "Z", "A", "N", "I", "N", "E", "R", "I", "N", "K", "#", "U", "#", "L", "#", "U", "#", "T", "#", "D", "#", "G", "#", "S", "P", "E", "E", "D", "S", "T", "E", "R"],
    clues: {
      across: [
        { num: 1, text: "UK standard \u2013 commonly \u2013 nautically? (5,4)", cells: [0, 1, 2, 3, 4, 5, 6, 7, 8] },
        { num: 8, text: "Personal charm (4)", cells: [22, 23, 24, 25] },
        { num: 9, text: "Hokum (9)", cells: [26, 27, 28, 29, 30, 31, 32, 33, 34] },
        { num: 10, text: "March time? (4)", cells: [48, 49, 50, 51] },
        { num: 13, text: "Beauty (5)", cells: [56, 57, 58, 59, 60] },
        { num: 15, text: "On the whole (6)", cells: [65, 66, 67, 68, 69, 70] },
        { num: 16, text: "Unborn or unhatched offspring (6)", cells: [72, 73, 74, 75, 76, 77] },
        { num: 17, text: "Load off one\u2019s mind (6)", cells: [91, 92, 93, 94, 95, 96] },
        { num: 19, text: "Easy ___ \u2013 setter (anag) (6)", cells: [98, 99, 100, 101, 102, 103] },
        { num: 20, text: "Mythical being (5)", cells: [108, 109, 110, 111, 112] },
        { num: 21, text: "Largest Caribbean island (4)", cells: [117, 118, 119, 120] },
        { num: 24, text: "Level of building (9)", cells: [134, 135, 136, 137, 138, 139, 140, 141, 142] },
        { num: 25, text: "Icy surface (4)", cells: [143, 144, 145, 146] },
        { num: 26, text: "Sports car (9)", cells: [160, 161, 162, 163, 164, 165, 166, 167, 168] },
      ],
      down: [
        { num: 2, text: "Recess (4)", cells: [1, 14, 27, 40] },
        { num: 3, text: "Butterfingers\u2019 announcement (4)", cells: [3, 16, 29, 42] },
        { num: 4, text: "Two legs on four legs? (6)", cells: [5, 18, 31, 44, 57, 70] },
        { num: 5, text: "Bivalve (6)", cells: [7, 20, 33, 46, 59, 72] },
        { num: 6, text: "Potential source or scene of violence, disaster, etc (6,3)", cells: [10, 23, 36, 49, 62, 75, 88, 101, 114] },
        { num: 7, text: "Inflexible rule follower (9)", cells: [12, 25, 38, 51, 64, 77, 90, 103, 116] },
        { num: 11, text: "Plastic for shopping? (5,4)", cells: [52, 65, 78, 91, 104, 117, 130, 143, 156] },
        { num: 12, text: "Stagnant pool or backwater (9)", cells: [54, 67, 80, 93, 106, 119, 132, 145, 158] },
        { num: 13, text: "Sound of electrical device (5)", cells: [56, 69, 82, 95, 108] },
        { num: 14, text: "Dramatise events or feelings (5)", cells: [60, 73, 86, 99, 112] },
        { num: 18, text: "Motivate \u2013 mountaintop conflagration? (4,2)", cells: [96, 109, 122, 135, 148, 161] },
        { num: 19, text: "Spit when cooking (6)", cells: [98, 111, 124, 137, 150, 163] },
        { num: 22, text: "Burden (of proof) (4)", cells: [126, 139, 152, 165] },
        { num: 23, text: "Cost of a hand? \u2013 neat (anag) (4)", cells: [128, 141, 154, 167] },
      ],
    },
  };
  const GUARDIAN_PUZZLE_17654 = {
    size: 13,
    grid: ["C", "O", "W", "S", "L", "I", "P", "#", "R", "#", "C", "#", "T", "A", "#", "U", "#", "A", "#", "R", "E", "A", "L", "I", "T", "Y", "P", "E", "R", "F", "U", "M", "E", "#", "Y", "#", "N", "#", "R", "O", "#", "S", "#", "N", "#", "C", "H", "O", "L", "E", "R", "A", "N", "O", "T", "E", "D", "#", "I", "#", "F", "#", "M", "#", "N", "#", "K", "#", "#", "R", "E", "S", "I", "S", "T", "A", "N", "T", "#", "R", "#", "#", "Y", "#", "#", "#", "U", "#", "#", "I", "#", "W", "A", "S", "H", "B", "A", "S", "I", "N", "#", "#", "N", "#", "A", "#", "L", "#", "A", "#", "I", "#", "S", "H", "R", "E", "W", "S", "P", "O", "U", "S", "A", "L", "#", "H", "#", "E", "#", "I", "H", "#", "P", "#", "K", "#", "E", "D", "I", "T", "I", "O", "N", "U", "M", "P", "T", "E", "E", "N", "#", "N", "#", "G", "#", "C", "P", "#", "Y", "#", "T", "#", "T", "W", "E", "E", "N", "I", "E"],
    clues: {
      across: [
        { num: 1, text: "Yellow flower (7)", cells: [0, 1, 2, 3, 4, 5, 6] },
        { num: 8, text: "Truth? (7)", cells: [19, 20, 21, 22, 23, 24, 25] },
        { num: 9, text: "Eau de Cologne? (7)", cells: [26, 27, 28, 29, 30, 31, 32] },
        { num: 10, text: "Disease caught from contaminated water etc (7)", cells: [45, 46, 47, 48, 49, 50, 51] },
        { num: 11, text: "Respected (5)", cells: [52, 53, 54, 55, 56] },
        { num: 13, text: "Not keen \u2013 star inset (anag) (9)", cells: [69, 70, 71, 72, 73, 74, 75, 76, 77] },
        { num: 15, text: "Ablutions bowl (9)", cells: [91, 92, 93, 94, 95, 96, 97, 98, 99] },
        { num: 18, text: "Mouselike mammal (5)", cells: [112, 113, 114, 115, 116] },
        { num: 21, text: "Conjugal (7)", cells: [117, 118, 119, 120, 121, 122, 123] },
        { num: 22, text: "Version (7)", cells: [136, 137, 138, 139, 140, 141, 142] },
        { num: 23, text: "Incalculable (7)", cells: [143, 144, 145, 146, 147, 148, 149] },
        { num: 24, text: "Twelve-year-old? (7)", cells: [162, 163, 164, 165, 166, 167, 168] },
      ],
      down: [
        { num: 1, text: "Castrated fowl (5)", cells: [0, 13, 26, 39, 52] },
        { num: 2, text: "Austrian banger? (5)", cells: [2, 15, 28, 41, 54] },
        { num: 3, text: "Where dirty linen dropped? (7,6)", cells: [4, 17, 30, 43, 56, 69, 82, 95, 108, 121, 134, 147, 160] },
        { num: 4, text: "Conspectus \u2013 cripes (anag) (6)", cells: [6, 19, 32, 45, 58, 71] },
        { num: 5, text: "Person bringing comfort (who\u2019s beaming?) (3,2,8)", cells: [8, 21, 34, 47, 60, 73, 86, 99, 112, 125, 138, 151, 164] },
        { num: 6, text: "Flicks (6)", cells: [10, 23, 36, 49, 62, 75] },
        { num: 7, text: "Absolute ruler (6)", cells: [12, 25, 38, 51, 64, 77] },
        { num: 12, text: "Gumbo (4)", cells: [53, 66, 79, 92] },
        { num: 14, text: "Three threes (4)", cells: [76, 89, 102, 115] },
        { num: 15, text: "Do kitchen chore (4,2)", cells: [91, 104, 117, 130, 143, 156] },
        { num: 16, text: "Careless (6)", cells: [93, 106, 119, 132, 145, 158] },
        { num: 17, text: "Unforthcoming (6)", cells: [97, 110, 123, 136, 149, 162] },
        { num: 19, text: "Rule (5)", cells: [114, 127, 140, 153, 166] },
        { num: 20, text: "Flinch (5)", cells: [116, 129, 142, 155, 168] },
      ],
    },
  };
  const GUARDIAN_PUZZLE_17655 = {
    size: 13,
    grid: ["#", "B", "L", "A", "C", "K", "P", "E", "P", "P", "E", "R", "#", "S", "#", "I", "#", "A", "#", "O", "#", "R", "#", "T", "#", "S", "H", "Y", "P", "E", "R", "B", "O", "L", "E", "#", "H", "O", "E", "U", "#", "#", "#", "R", "#", "D", "#", "S", "#", "I", "#", "E", "T", "A", "T", "T", "Y", "#", "L", "I", "S", "S", "O", "M", "E", "T", "#", "U", "#", "O", "#", "E", "#", "#", "#", "P", "#", "Y", "L", "A", "R", "Y", "N", "X", "#", "A", "C", "T", "I", "V", "E", "E", "#", "B", "#", "#", "#", "B", "#", "A", "#", "A", "#", "T", "C", "H", "O", "W", "D", "E", "R", "#", "M", "A", "N", "G", "O", "O", "#", "P", "#", "E", "#", "E", "#", "P", "#", "#", "#", "E", "C", "U", "R", "#", "B", "E", "E", "R", "B", "E", "L", "L", "Y", "K", "#", "O", "#", "I", "#", "Z", "#", "E", "#", "A", "#", "E", "#", "S", "P", "O", "T", "T", "E", "D", "D", "I", "C", "K", "#"],
    clues: {
      across: [
        { num: 1, text: "Ground powder (5,6)", cells: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
        { num: 9, text: "Overstatement (9)", cells: [26, 27, 28, 29, 30, 31, 32, 33, 34] },
        { num: 10, text: "Tiller / weeder (3)", cells: [36, 37, 38] },
        { num: 11, text: "Squalid and mangy (5)", cells: [52, 53, 54, 55, 56] },
        { num: 13, text: "Lithe (7)", cells: [58, 59, 60, 61, 62, 63, 64] },
        { num: 14, text: "Voice producer (6)", cells: [78, 79, 80, 81, 82, 83] },
        { num: 15, text: "Agile (6)", cells: [85, 86, 87, 88, 89, 90] },
        { num: 18, text: "Fishy soup or stew (7)", cells: [104, 105, 106, 107, 108, 109, 110] },
        { num: 20, text: "Tropical fruit (5)", cells: [112, 113, 114, 115, 116] },
        { num: 21, text: "Contemptible dog (3)", cells: [130, 131, 132] },
        { num: 22, text: "Anything but a six-pack after quaffing a six-pack? (4,5)", cells: [134, 135, 136, 137, 138, 139, 140, 141, 142] },
        { num: 24, text: "British pud (7,4)", cells: [157, 158, 159, 160, 161, 162, 163, 164, 165, 166, 167] },
      ],
      down: [
        { num: 2, text: "Cheek (3)", cells: [2, 15, 28] },
        { num: 3, text: "Continue (5,2)", cells: [4, 17, 30, 43, 56, 69, 82] },
        { num: 4, text: "Obedient dog? (6)", cells: [6, 19, 32, 45, 58, 71] },
        { num: 5, text: "Push (5)", cells: [8, 21, 34, 47, 60] },
        { num: 6, text: "East African (9)", cells: [10, 23, 36, 49, 62, 75, 88, 101, 114] },
        { num: 7, text: "Feathered projectile (11)", cells: [13, 26, 39, 52, 65, 78, 91, 104, 117, 130, 143] },
        { num: 8, text: "Get along (3,3,2,3)", cells: [25, 38, 51, 64, 77, 90, 103, 116, 129, 142, 155] },
        { num: 12, text: "Jet-engine in which turbine coupled to propeller (9)", cells: [54, 67, 80, 93, 106, 119, 132, 145, 158] },
        { num: 16, text: "Scout\u2019s supporter? (4,3)", cells: [86, 99, 112, 125, 138, 151, 164] },
        { num: 17, text: "Cakewalk (6)", cells: [97, 110, 123, 136, 149, 162] },
        { num: 19, text: "Deficiency (of money) (5)", cells: [108, 121, 134, 147, 160] },
        { num: 23, text: "Type of resin (3)", cells: [140, 153, 166] },
      ],
    },
  };
  const GUARDIAN_PUZZLE_17656 = {
    size: 13,
    grid: ["S", "Q", "U", "A", "R", "E", "B", "A", "S", "H", "I", "N", "G", "#", "U", "#", "I", "#", "A", "#", "U", "#", "A", "#", "O", "#", "Z", "E", "R", "O", "#", "S", "U", "D", "A", "N", "E", "S", "E", "#", "E", "#", "L", "#", "T", "#", "I", "#", "G", "#", "E", "#", "E", "N", "G", "I", "N", "E", "R", "O", "O", "M", "#", "#", "#", "#", "B", "#", "#", "#", "R", "#", "#", "#", "A", "#", "V", "#", "D", "E", "A", "C", "O", "N", "#", "B", "A", "N", "G", "E", "R", "#", "E", "#", "U", "#", "#", "#", "L", "#", "#", "#", "R", "#", "#", "#", "#", "P", "R", "I", "S", "O", "N", "C", "A", "M", "P", "#", "J", "#", "T", "#", "C", "#", "W", "#", "O", "#", "O", "#", "F", "I", "L", "I", "P", "I", "N", "O", "#", "R", "O", "U", "X", "#", "V", "#", "E", "#", "L", "#", "U", "#", "G", "#", "T", "#", "R", "E", "D", "S", "K", "Y", "A", "T", "N", "I", "G", "H", "T"],
    clues: {
      across: [
        { num: 1, text: "Parade-ground activity (6-7)", cells: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] },
        { num: 8, text: "Not even one (4)", cells: [26, 27, 28, 29] },
        { num: 9, text: "From Northeast Africa (8)", cells: [31, 32, 33, 34, 35, 36, 37, 38] },
        { num: 10, text: "Source of power (6,4)", cells: [52, 53, 54, 55, 56, 57, 58, 59, 60, 61] },
        { num: 12, text: "Ordained Christian minister (6)", cells: [78, 79, 80, 81, 82, 83] },
        { num: 14, text: "Chipolata, eg (6)", cells: [85, 86, 87, 88, 89, 90] },
        { num: 15, text: "Stalag? (6,4)", cells: [107, 108, 109, 110, 111, 112, 113, 114, 115, 116] },
        { num: 19, text: "Male Manila native (8)", cells: [130, 131, 132, 133, 134, 135, 136, 137] },
        { num: 20, text: "Sauce thickener (4)", cells: [139, 140, 141, 142] },
        { num: 21, text: "Delightful scene for shepherds? (3,3,2,5)", cells: [156, 157, 158, 159, 160, 161, 162, 163, 164, 165, 166, 167, 168] },
      ],
      down: [
        { num: 2, text: "Colony chief? (5,3)", cells: [1, 14, 27, 40, 53, 66, 79, 92] },
        { num: 3, text: "Garlicky sauce (5)", cells: [3, 16, 29, 42, 55] },
        { num: 4, text: "On the right of a map? \u2013 nearest (anag) (7)", cells: [5, 18, 31, 44, 57, 70, 83] },
        { num: 5, text: "Sound (5)", cells: [7, 20, 33, 46, 59] },
        { num: 6, text: "Word-guessing game (7)", cells: [9, 22, 35, 48, 61, 74, 87] },
        { num: 7, text: "Conk (4)", cells: [11, 24, 37, 50] },
        { num: 11, text: "It, say (8)", cells: [76, 89, 102, 115, 128, 141, 154, 167] },
        { num: 13, text: "Knockout fixtures (3,4)", cells: [81, 94, 107, 120, 133, 146, 159] },
        { num: 14, text: "Huge feast (4-3)", cells: [85, 98, 111, 124, 137, 150, 163] },
        { num: 16, text: "In frosty manner (5)", cells: [109, 122, 135, 148, 161] },
        { num: 17, text: "Welsh dog? (5)", cells: [113, 126, 139, 152, 165] },
        { num: 18, text: "Jazz or swing music \u2013 Harlem jargon? (4)", cells: [118, 131, 144, 157] },
      ],
    },
  };
  const GUARDIAN_PUZZLES = [GUARDIAN_PUZZLE_17650, GUARDIAN_PUZZLE_17651, GUARDIAN_PUZZLE_17652, GUARDIAN_PUZZLE_17653, GUARDIAN_PUZZLE_17654, GUARDIAN_PUZZLE_17655, GUARDIAN_PUZZLE_17656];

  // Make every mode use the big Guardian-style 13x13 puzzles
  for (const m of Object.keys(CW_PUZZLES)) {
    CW_PUZZLES[m] = GUARDIAN_PUZZLES;
  }
  function newCrosswordPuzzle() {
    const modeSel = document.getElementById("cg-crossword-mode");
    const mode = modeSel ? modeSel.value : "movies";
    if (mode === "guardian") {
      const gi = Math.floor(Math.random() * GUARDIAN_PUZZLES.length);
      cgCrosswordPuzzle = GUARDIAN_PUZZLES[gi];
    } else {
      const list = CW_PUZZLES[mode] || CW_PUZZLES.movies;
      const idx = Math.floor(Math.random() * list.length);
      cgCrosswordPuzzle = list[idx];
    }
    cgCrosswordGrid = cgCrosswordPuzzle.grid.map(function (ch) { return ch === "#" ? "#" : ""; });
    renderCrossword();
    const status = document.getElementById("cg-crossword-status");
    if (status) status.textContent = "New " + mode + " puzzle ready.";
  }

  function renderCrossword() {
    const gridEl = document.getElementById("cg-crossword-grid");
    if (!gridEl || !cgCrosswordPuzzle) return;
    gridEl.innerHTML = "";
    const size = cgCrosswordPuzzle.size || 5;
    const total = size * size;
    gridEl.style.gridTemplateColumns = "repeat(" + size + ", 1fr)";
    const sol = cgCrosswordPuzzle.grid;
    // compute start cells for numbering
    const starts = new Set();
    if (cgCrosswordPuzzle.clues) {
      (cgCrosswordPuzzle.clues.across || []).forEach(function (cl) { starts.add(cl.cells[0]); });
      (cgCrosswordPuzzle.clues.down || []).forEach(function (cl) { starts.add(cl.cells[0]); });
    }
    const cellNumber = {};
    if (cgCrosswordPuzzle.clues) {
      (cgCrosswordPuzzle.clues.across || []).forEach(function (cl) { cellNumber[cl.cells[0]] = cl.num; });
      (cgCrosswordPuzzle.clues.down || []).forEach(function (cl) { cellNumber[cl.cells[0]] = cl.num; });
    }

    for (let i = 0; i < total; i += 1) {
      const cell = document.createElement("div");
      cell.className = "crossword-cell";
      if (sol[i] === "#") {
        cell.classList.add("blocked");
      } else {
        if (cellNumber[i]) {
          const numSpan = document.createElement("span");
          numSpan.className = "cell-num";
          numSpan.textContent = String(cellNumber[i]);
          cell.appendChild(numSpan);
        }
        const input = document.createElement("input");
        input.type = "text";
        input.maxLength = 1;
        input.value = cgCrosswordGrid[i] === "#" ? "" : cgCrosswordGrid[i];
        input.setAttribute("data-idx", String(i));
        input.addEventListener("focus", function () {
          cgCrosswordSelected = i;
          renderCrossword();
        });
        input.addEventListener("input", function () {
          let v = input.value.toUpperCase().replace(/[^A-Z]/g, "");
          input.value = v;
          cgCrosswordGrid[i] = v || "";
        });
        cell.appendChild(input);
        if (i === cgCrosswordSelected) cell.classList.add("selected");
      }
      gridEl.appendChild(cell);
    }
    // clues
    const cluesEl = document.getElementById("cg-crossword-clues");
    if (cluesEl) {
      let html = "<h4>Across</h4><ul>";
      cgCrosswordPuzzle.clues.across.forEach(function (cl) {
        html += "<li><strong>" + cl.num + ".</strong> " + escapeHtml(cl.text) + "</li>";
      });
      html += "</ul><h4>Down</h4><ul>";
      cgCrosswordPuzzle.clues.down.forEach(function (cl) {
        html += "<li><strong>" + cl.num + ".</strong> " + escapeHtml(cl.text) + "</li>";
      });
      html += "</ul>";
      cluesEl.innerHTML = html;
    }
  }

  function ticTacToeWinLength(size) {
    if (size <= 3) return 3;
    if (size === 4) return 4;
    return 5;
  }

  function ticTacToeWinner(b, size) {
    size = size || cgTicTacToeSize;
    const winLen = ticTacToeWinLength(size);
    const dirs = [[0,1],[1,0],[1,1],[1,-1]];
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        const idx = r * size + c;
        if (!b[idx]) continue;
        for (const [dr, dc] of dirs) {
          const cells = [idx];
          let ok = true;
          for (let k = 1; k < winLen; k += 1) {
            const nr = r + dr * k;
            const nc = c + dc * k;
            if (nr < 0 || nr >= size || nc < 0 || nc >= size) { ok = false; break; }
            const ni = nr * size + nc;
            if (b[ni] !== b[idx]) { ok = false; break; }
            cells.push(ni);
          }
          if (ok && cells.length === winLen) {
            return { winner: b[idx], line: cells };
          }
        }
      }
    }
    if (b.every(function (x) { return x; })) return { winner: "draw", line: null };
    return null;
  }

  function renderTicTacToe() {
    const gridEl = document.getElementById("cg-tictactoe-grid");
    if (!gridEl) return;
    const size = cgTicTacToeSize;
    gridEl.innerHTML = "";
    gridEl.style.gridTemplateColumns = "repeat(" + size + ", 1fr)";
    const total = size * size;
    if (cgTicTacToeBoard.length !== total) {
      cgTicTacToeBoard = Array(total).fill("");
    }
    cgTicTacToeBoard.forEach(function (val, i) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tictactoe-cell" + (val === "X" ? " x" : val === "O" ? " o" : "");
      btn.textContent = val;
      btn.addEventListener("click", function () {
        const res = ticTacToeWinner(cgTicTacToeBoard, size);
        if (val || (res && res.winner)) return;
        cgTicTacToeBoard[i] = cgTicTacToeTurn;
        cgTicTacToeHistory.push(i);
        cgTicTacToeTurn = cgTicTacToeTurn === "X" ? "O" : "X";
        renderTicTacToe();
        if (cgTicTacToeMode === "ai" && cgTicTacToeTurn === "O") {
          setTimeout(aiTicTacToeMove, 250);
        }
      });
      gridEl.appendChild(btn);
    });
    const res = ticTacToeWinner(cgTicTacToeBoard, size);
    // overlay line
    const oldOverlay = gridEl.querySelector(".tt-overlay");
    if (oldOverlay) oldOverlay.remove();
    if (res && res.winner && res.winner !== "draw" && res.line) {
      const first = res.line[0];
      const last = res.line[res.line.length - 1];
      const r1 = Math.floor(first / size), c1 = first % size;
      const r2 = Math.floor(last / size), c2 = last % size;
      const x1 = (c1 + 0.5) / size * 100;
      const y1 = (r1 + 0.5) / size * 100;
      const x2 = (c2 + 0.5) / size * 100;
      const y2 = (r2 + 0.5) / size * 100;
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("class", "tt-overlay");
      svg.setAttribute("viewBox", "0 0 100 100");
      svg.style.position = "absolute";
      svg.style.inset = "0";
      svg.style.width = "100%";
      svg.style.height = "100%";
      svg.style.pointerEvents = "none";
      const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
      line.setAttribute("x1", String(x1));
      line.setAttribute("y1", String(y1));
      line.setAttribute("x2", String(x2));
      line.setAttribute("y2", String(y2));
      line.setAttribute("stroke", "#22c55e");
      line.setAttribute("stroke-width", "4");
      line.setAttribute("stroke-linecap", "round");
      svg.appendChild(line);
      gridEl.appendChild(svg);
    }
    const status = document.getElementById("cg-tictactoe-status");
    const winLen = ticTacToeWinLength(size);
    if (status) {
      if (!res) status.textContent = "Rule: get " + winLen + " in a row. " + cgTicTacToeTurn + "'s turn";
      else if (res.winner === "draw") status.textContent = "Rule: get " + winLen + " in a row. Draw!";
      else status.textContent = "Rule: get " + winLen + " in a row. " + res.winner + " wins!";
    }
  }

  function undoTicTacToe() {
    if (!cgTicTacToeHistory.length) return;
    const i = cgTicTacToeHistory.pop();
    cgTicTacToeBoard[i] = "";
    cgTicTacToeTurn = cgTicTacToeTurn === "X" ? "O" : "X";
    renderTicTacToe();
  }

  function aiTicTacToeMove() {
    const size = cgTicTacToeSize;
    const total = size * size;
    const empties = [];
    for (let i = 0; i < total; i += 1) if (!cgTicTacToeBoard[i]) empties.push(i);
    if (!empties.length) return;
    let move = null;
    if (cgTicTacToeDiff === "easy") {
      move = empties[Math.floor(Math.random() * empties.length)];
    } else {
      let bestScore = -Infinity;
      for (const i of empties) {
        cgTicTacToeBoard[i] = "O";
        const score = minimaxTicTacToe(cgTicTacToeBoard, size, 0, false, 4);
        cgTicTacToeBoard[i] = "";
        if (score > bestScore) { bestScore = score; move = i; }
      }
    }
    if (move === null) move = empties[0];
    cgTicTacToeBoard[move] = "O";
    cgTicTacToeHistory.push(move);
    cgTicTacToeTurn = "X";
    renderTicTacToe();
  }

  function minimaxTicTacToe(board, size, depth, isMax, maxDepth) {
    const res = ticTacToeWinner(board, size);
    if (res) {
      if (res.winner === "O") return 100 - depth;
      if (res.winner === "X") return depth - 100;
      return 0;
    }
    if (depth >= maxDepth) return heuristicTicTacToe(board, size);
    const empties = [];
    for (let i = 0; i < board.length; i += 1) if (!board[i]) empties.push(i);
    if (isMax) {
      let best = -Infinity;
      for (const i of empties) {
        board[i] = "O";
        best = Math.max(best, minimaxTicTacToe(board, size, depth + 1, false, maxDepth));
        board[i] = "";
      }
      return best;
    }
    let best = Infinity;
    for (const i of empties) {
      board[i] = "X";
      best = Math.min(best, minimaxTicTacToe(board, size, depth + 1, true, maxDepth));
      board[i] = "";
    }
    return best;
  }

  function heuristicTicTacToe(board, size) {
    const winLen = ticTacToeWinLength(size);
    let score = 0;
    const dirs = [[0,1],[1,0],[1,1],[1,-1]];
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        for (const [dr, dc] of dirs) {
          let o = 0, x = 0;
          let valid = true;
          for (let k = 0; k < winLen; k += 1) {
            const nr = r + dr * k, nc = c + dc * k;
            if (nr < 0 || nr >= size || nc < 0 || nc >= size) { valid = false; break; }
            const v = board[nr * size + nc];
            if (v === "O") o += 1;
            else if (v === "X") x += 1;
          }
          if (!valid) continue;
          if (x === 0) score += Math.pow(o, 2);
          if (o === 0) score -= Math.pow(x, 2);
        }
      }
    }
    return score;
  }

  function newTicTacToe(size) {
    if (size) cgTicTacToeSize = Number(size);
    const total = cgTicTacToeSize * cgTicTacToeSize;
    cgTicTacToeBoard = Array(total).fill("");
    cgTicTacToeTurn = "X";
    cgTicTacToeHistory = [];
    renderTicTacToe();
  }

  function checkCrossword() {
    const gridEl = document.getElementById("cg-crossword-grid");
    if (!gridEl || !cgCrosswordPuzzle) return;
    const sol = cgCrosswordPuzzle.grid;
    let ok = true;
    let empty = false;
    const size2 = cgCrosswordPuzzle.size || 5;
    const total2 = size2 * size2;
    for (let i = 0; i < total2; i += 1) {
      if (sol[i] === "#") continue;
      const cell = gridEl.children[i];
      const input = cell ? cell.querySelector("input") : null;
      const val = input ? input.value.toUpperCase() : "";
      cgCrosswordGrid[i] = val;
      if (!val) { empty = true; ok = false; continue; }
      cell.classList.remove("error", "correct");
      if (val !== sol[i]) { ok = false; cell.classList.add("error"); }
      else cell.classList.add("correct");
    }
    const status = document.getElementById("cg-crossword-status");
    if (status) {
      if (ok && !empty) {
        status.textContent = "Solved! 🎉";
        fireBurst();
        if (activeGame) advanceCoupleGame("Solved ✅");
      } else if (empty) {
        status.textContent = "Some cells are empty.";
      } else {
        status.textContent = "Some cells are wrong.";
      }
    }
  }

  function hintCrossword() {
    if (!cgCrosswordPuzzle) return;
    const sol = cgCrosswordPuzzle.grid;
    const size3 = cgCrosswordPuzzle.size || 5;
    const total3 = size3 * size3;
    const empties = [];
    for (let i = 0; i < total3; i += 1) {
      if (sol[i] !== "#" && cgCrosswordGrid[i] !== sol[i]) empties.push(i);
    }
    if (!empties.length) return;
    const idx = empties[Math.floor(Math.random() * empties.length)];
    cgCrosswordGrid[idx] = sol[idx];
    renderCrossword();
    const status = document.getElementById("cg-crossword-status");
    if (status) status.textContent = "Hint revealed.";
  }

  function setupModeUI(mode) {
    const choice = document.getElementById("cg-choice-row");
    const answer = document.getElementById("cg-answer");
    const extraWrap = document.getElementById("cg-extra-wrap");
    const extra = document.getElementById("cg-extra");
    const saveBtn = document.getElementById("cg-save");
    const charadesWrap = document.getElementById("cg-charades-wrap");
    const charadesPoster = document.getElementById("cg-charades-poster");
    const sudokuWrap = document.getElementById("cg-sudoku-wrap");
    const crosswordWrap = document.getElementById("cg-crossword-wrap");
    const tictactoeWrap = document.getElementById("cg-tictactoe-wrap");
    pendingChoice = "";
    choice.innerHTML = "";
    choice.classList.add("admin-hidden");
    choice.classList.remove("rather-cards");
    extraWrap.classList.add("admin-hidden");
    answer.classList.remove("admin-hidden");
    saveBtn.classList.remove("admin-hidden");
    if (charadesWrap) charadesWrap.classList.add("admin-hidden");
    if (charadesPoster) charadesPoster.classList.add("admin-hidden");
    if (sudokuWrap) sudokuWrap.classList.add("admin-hidden");
    if (crosswordWrap) crosswordWrap.classList.add("admin-hidden");
    if (tictactoeWrap) tictactoeWrap.classList.add("admin-hidden");
    answer.value = "";
    extra.value = "";

    if (mode === "yesno") {
      choice.classList.remove("admin-hidden");
      answer.classList.add("admin-hidden");
      saveBtn.classList.add("admin-hidden");
      choice.innerHTML =
        "<button type='button' class='admin-btn' data-pick='Yes'>Yes 💚</button>" +
        "<button type='button' class='admin-btn rf-no' data-pick='No'>No 🙈</button>";
    } else if (mode === "never") {
      choice.classList.remove("admin-hidden");
      answer.classList.add("admin-hidden");
      saveBtn.classList.add("admin-hidden");
      choice.innerHTML =
        "<button type='button' class='admin-btn' data-pick='I have'>I have 🙋</button>" +
        "<button type='button' class='admin-btn rf-no' data-pick='Never'>Never 🙅</button>";
    } else if (mode === "mostlikely") {
      choice.classList.remove("admin-hidden");
      answer.classList.add("admin-hidden");
      saveBtn.classList.add("admin-hidden");
      choice.innerHTML =
        "<button type='button' class='admin-btn' data-pick='Me'>Me 🙋</button>" +
        "<button type='button' class='admin-btn' data-pick='You'>You 👉</button>" +
        "<button type='button' class='admin-btn rf-no' data-pick='Both'>Both 💑</button>";
    } else if (mode === "rather") {
      choice.classList.remove("admin-hidden");
      choice.classList.add("rather-cards");
      answer.classList.add("admin-hidden");
      saveBtn.classList.add("admin-hidden");
      const p = cgPrompts[cgIndex] || {};
      choice.innerHTML =
        "<button type='button' class='rather-card' data-pick='A'>" +
        "<span class='rc-tag'>Option A</span>" +
        escapeHtml(p.a || "A") +
        "</button>" +
        "<button type='button' class='rather-card' data-pick='B'>" +
        "<span class='rc-tag'>Option B</span>" +
        escapeHtml(p.b || "B") +
        "</button>";
    } else if (mode === "knock") {
      choice.classList.remove("admin-hidden");
      answer.classList.add("admin-hidden");
      saveBtn.classList.add("admin-hidden");
      const p = cgPrompts[cgIndex] || {};
      const who = p.who || "Somebody";
      if (knockBeat <= 0) {
        choice.innerHTML =
          "<button type='button' class='admin-btn' data-knock='next'>Who's there? 👀</button>";
      } else if (knockBeat === 1) {
        choice.innerHTML =
          "<button type='button' class='admin-btn' data-knock='next'>" +
          escapeHtml(who) +
          " who?</button>";
      } else {
        choice.classList.add("rather-cards");
        choice.innerHTML =
          "<button type='button' class='rather-card' data-pick='😂 Funny'>" +
          "<span class='rc-tag'>Tap</span>😂 Funny</button>" +
          "<button type='button' class='rather-card' data-pick='😍 Love'>" +
          "<span class='rc-tag'>Tap</span>😍 Love</button>" +
          "<button type='button' class='rather-card' data-pick='😐 Next'>" +
          "<span class='rc-tag'>Tap</span>😐 Next</button>" +
          "<button type='button' class='rather-card' data-pick='🤦 Groan'>" +
          "<span class='rc-tag'>Tap</span>🤦 Groan</button>";
      }
    } else if (mode === "charades") {
      answer.classList.add("admin-hidden");
      saveBtn.classList.add("admin-hidden");
      if (charadesWrap) charadesWrap.classList.remove("admin-hidden");
      if (charadesPoster) charadesPoster.classList.remove("admin-hidden");
    } else if (mode === "firsttime") {
      answer.classList.add("admin-hidden");
      saveBtn.classList.add("admin-hidden");
      choice.classList.remove("admin-hidden");
      choice.innerHTML =
        "<button type='button' class='admin-btn' data-pick='Yes'>Yes ✅</button>" +
        "<button type='button' class='admin-btn rf-no' data-pick='No'>No 🙅</button>" +
        "<button type='button' class='admin-btn' data-pick='Want to do it'>Want to do it 💭</button>" +
        "<button type='button' class='admin-btn' data-pick='Try it now'>Try it now 🔥</button>" +
        "<button type='button' class='admin-btn ghost' data-pick='Not interested'>Not interested 🚫</button>" +
        "<button type='button' class='admin-btn ghost' data-pick='Skip'>Skip ⏭️</button>" +
        "<button type='button' class='admin-btn rf-no' data-pick='Never'>Never 🙅‍♂️</button>";
    } else if (mode === "sudoku") {
      answer.classList.add("admin-hidden");
      saveBtn.classList.add("admin-hidden");
      choice.classList.add("admin-hidden");
      if (sudokuWrap) sudokuWrap.classList.remove("admin-hidden");
      try { newSudokuPuzzle(); } catch (e) { console.error("sudoku err", e); }
    } else if (mode === "crossword") {
      answer.classList.add("admin-hidden");
      saveBtn.classList.add("admin-hidden");
      choice.classList.add("admin-hidden");
      const cwWrap = document.getElementById("cg-crossword-wrap");
      if (cwWrap) cwWrap.classList.remove("admin-hidden");
      newCrosswordPuzzle();
    } else if (mode === "tictactoe") {
      answer.classList.add("admin-hidden");
      saveBtn.classList.add("admin-hidden");
      choice.classList.add("admin-hidden");
      const ttWrap = document.getElementById("cg-tictactoe-wrap");
      if (ttWrap) ttWrap.classList.remove("admin-hidden");
      newTicTacToe();
    }

    choice.querySelectorAll("[data-knock]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        knockBeat += 1;
        renderCouplePrompt();
      });
    });

    choice.querySelectorAll("[data-pick]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const pick = btn.getAttribute("data-pick");
        if (mode === "rather") {
          const chosen =
            pick === "A"
              ? "A: " + (cgPrompts[cgIndex].a || "")
              : "B: " + (cgPrompts[cgIndex].b || "");
          advanceCoupleGame(chosen);
          return;
        }
        advanceCoupleGame(pick);
      });
    });
  }

  function updateStreakUi() {
    const el = document.getElementById("cg-streak");
    if (!el) return;
    if (cgStreak >= 2) {
      el.textContent = "🔥 Streak " + cgStreak;
    } else if (cgBestStreak >= 2) {
      el.textContent = "Best " + cgBestStreak;
    } else {
      el.textContent = "";
    }
  }

  function renderCouplePrompt() {
    if (activeGame && activeGame.mode === "daily") {
      const games = (window.COUPLE_GAMES || []).filter(function (g) { return g.mode !== "daily"; });
      if (games.length) {
        const day = Math.floor(Date.now() / 86400000);
        activeGame = games[day % games.length];
      }
    }
    const p = cgPrompts[cgIndex];
    const art = artFor(activeGame);
    const hero = document.getElementById("cg-hero");
    const heroEmoji = document.getElementById("cg-hero-emoji");
    const bar = document.getElementById("cg-bar");
    if (hero) hero.style.cssText = art.style;
    if (heroEmoji) {
      heroEmoji.textContent = "";
      heroEmoji.style.display = "none";
    }
    const pct = Math.round((cgIndex / Math.max(cgPrompts.length, 1)) * 100);
    if (bar) bar.style.width = pct + "%";

    const roundEl = document.getElementById("cg-round");
    if (p && p.round) {
      roundEl.textContent = p.round;
      roundEl.classList.remove("admin-hidden");
    } else {
      roundEl.textContent = activeGame.kicker || "";
      roundEl.classList.toggle("admin-hidden", !activeGame.kicker);
    }
    if (activeGame.mode === "knock") {
      const beatLabel =
        knockBeat <= 0 ? "Knock knock" : knockBeat === 1 ? "Who's there" : "Punchline";
      document.getElementById("cg-progress").textContent =
        "Joke " +
        (cgIndex + 1) +
        " of " +
        cgPrompts.length +
        " · " +
        beatLabel;
    } else {
      document.getElementById("cg-progress").textContent =
        "Question " + (cgIndex + 1) + " of " + cgPrompts.length;
    }
    if (activeGame && activeGame.mode === "charades") {
      cgCharadesHintsRevealed = 0;
      const hintsContainer = document.getElementById("cg-charades-hints");
      if (hintsContainer) hintsContainer.innerHTML = "";
      const hintBtn = document.getElementById("cg-charades-hint-btn");
      const p0 = cgPrompts[cgIndex];
      const hints = (p0 && Array.isArray(p0.hints)) ? p0.hints : [];
      if (hintBtn) {
        if (hints.length) {
          hintBtn.classList.remove("admin-hidden");
          hintBtn.textContent = "Reveal hint 1 (-10s)";
        } else {
          hintBtn.classList.add("admin-hidden");
        }
      }
      const imgEl = document.getElementById("cg-charades-poster-img");
      if (imgEl) imgEl.src = (p && p.poster) ? p.poster : "";
      const titleEl = document.getElementById("cg-charades-poster-title");
      if (titleEl) titleEl.textContent = (p && p.q) ? p.q : "";
      const snippetEl = document.getElementById("cg-charades-snippet");
      if (snippetEl) snippetEl.textContent = (p && p.snippet) ? p.snippet : "";
      const roundEl2 = document.getElementById("cg-round");
      if (roundEl2) {
        roundEl2.textContent = (p && p.level ? p.level.toUpperCase() : "MOVIE");
        roundEl2.classList.remove("admin-hidden");
      }
      const badge = document.getElementById("cg-charades-level-badge");
      if (badge) badge.textContent = p && p.level ? p.level : "";
      const progressEl = document.getElementById("cg-progress");
      if (progressEl) progressEl.textContent = "Movie " + (cgIndex + 1) + " of " + cgPrompts.length;
      resetCharadesTimer();
    }

    const qEl = document.getElementById("cg-question");
    qEl.textContent = questionLabel(p);
    const wrap = document.getElementById("cg-q-wrap");
    if (wrap) {
      wrap.classList.remove("pop");
      void wrap.offsetWidth;
      wrap.classList.add("pop");
    }
    updateStreakUi();
    document.getElementById("cg-tip").textContent = activeGame.tip || "";
    setupModeUI(activeGame.mode);
    const ans = document.getElementById("cg-answer");
    if (!ans.classList.contains("admin-hidden")) {
      ans.focus();
      if (ans.dataset.prefill === "1" && ans.value) {
        try {
          ans.select();
        } catch (e) {}
      }
    }
  }

  function startCoupleGame(game) {
    activeGame = game;
    cgIndex = 0;
    cgAnswers = [];
    cgStreak = 0;
    cgBestStreak = 0;
    knockBeat = 0;
    cgSessionId = newSessionId();
    cgPrompts = promptListFor(game);
    if (!game.daily && cgPrompts.length > 1) {
      cgPrompts = shuffleArray(cgPrompts);
    }
    cgShowPlay();
    renderCouplePrompt();
  }

  function advanceCoupleGame(answerText) {
    const p = cgPrompts[cgIndex];
    if (activeGame && activeGame.mode === "firsttime" && String(answerText) === "Never") {
      addFirstTimeNever(questionLabel(p));
    }
    let q;
    if (activeGame && activeGame.mode === "knock") {
      q =
        "Knock knock → " +
        ((p && p.who) || "?") +
        " → " +
        ((p && p.punch) || "");
    } else {
      q = questionLabel(p);
      if (p && p.round) q = "[" + p.round + "] " + q;
    }
    const text = String(answerText).slice(0, 800);
    cgAnswers.push({ question: q, answer: text });
    if (text === "(skipped)") {
      cgStreak = 0;
    } else {
      cgStreak += 1;
      if (cgStreak > cgBestStreak) cgBestStreak = cgStreak;
      if (cgStreak > 0 && cgStreak % 5 === 0) fireBurst();
    }
    cgIndex += 1;
    knockBeat = 0;
    const finished = cgIndex >= cgPrompts.length;
    if (!finished) {
      persistGameSession(false);
      renderCouplePrompt();
      return;
    }
    const bar = document.getElementById("cg-bar");
    if (bar) bar.style.width = "100%";
    cgShowDone();
  }

  function submitTextAnswer() {
    const mode = activeGame.mode;
    const raw = String(document.getElementById("cg-answer").value || "").trim();
    const extra = String(document.getElementById("cg-extra").value || "").trim();

    if (mode === "rather") {
      if (!pendingChoice) return;
      const why = raw ? " — " + raw : "";
      advanceCoupleGame(pendingChoice + why);
      return;
    }
    if (mode === "knowme") {
      if (!raw) {
        document.getElementById("cg-answer").focus();
        return;
      }
      advanceCoupleGame(
        "Guess: " + (extra || "(none)") + " | Real: " + raw
      );
      return;
    }
    if (mode === "mirror") {
      if (!raw) {
        document.getElementById("cg-answer").focus();
        return;
      }
      advanceCoupleGame(
        "Me: " + raw + " | Guess for them: " + (extra || "(none)")
      );
      return;
    }
    if (!raw) {
      document.getElementById("cg-answer").focus();
      return;
    }
    advanceCoupleGame(raw);
  }

  document.getElementById("cg-save").addEventListener("click", submitTextAnswer);
  document.getElementById("cg-skip").addEventListener("click", function () {
    advanceCoupleGame("(skipped)");
  });

  (function wireCrossword() {
    const checkBtn = document.getElementById("cg-crossword-check");
    if (checkBtn) checkBtn.addEventListener("click", checkCrossword);
    const hintBtn = document.getElementById("cg-crossword-hint");
    if (hintBtn) hintBtn.addEventListener("click", hintCrossword);
    const newBtn = document.getElementById("cg-crossword-new");
    if (newBtn) newBtn.addEventListener("click", newCrosswordPuzzle);
    const modeSel = document.getElementById("cg-crossword-mode");
    if (modeSel) modeSel.addEventListener("change", newCrosswordPuzzle);
    const ttReset = document.getElementById("cg-tictactoe-reset");
    if (ttReset) ttReset.addEventListener("click", newTicTacToe);
    const ttUndo = document.getElementById("cg-tictactoe-undo");
    if (ttUndo) ttUndo.addEventListener("click", undoTicTacToe);
    const ttSize = document.getElementById("cg-tictactoe-size");
    if (ttSize) ttSize.addEventListener("change", function () { newTicTacToe(ttSize.value); });
    const ttMode = document.getElementById("cg-tictactoe-mode");
    if (ttMode) ttMode.addEventListener("change", function () { cgTicTacToeMode = ttMode.value; newTicTacToe(cgTicTacToeSize); });
    const ttDiff = document.getElementById("cg-tictactoe-diff");
    if (ttDiff) ttDiff.addEventListener("change", function () { cgTicTacToeDiff = ttDiff.value; });
  })();

  (function wireSudoku() {
    const pad = document.getElementById("cg-sudoku-pad");
    if (pad) {
      pad.querySelectorAll("[data-num]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          const n = Number(btn.getAttribute("data-num"));
          fillSudokuNumber(n);
        });
      });
    }
    const checkBtn = document.getElementById("cg-sudoku-check");
    if (checkBtn) checkBtn.addEventListener("click", checkSudoku);
    const hintBtn = document.getElementById("cg-sudoku-hint");
    const hintLevels = document.getElementById("cg-sudoku-hint-levels");
    if (hintBtn && hintLevels) {
      hintBtn.addEventListener("click", function () {
        hintLevels.classList.toggle("admin-hidden");
      });
      hintLevels.querySelectorAll("[data-hint-level]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          const level = btn.getAttribute("data-hint-level");
          cgSudokuHintLevel = level;
          const sel = document.getElementById("cg-sudoku-hint-level");
          if (sel) sel.value = level;
          hintLevels.classList.add("admin-hidden");
          hintSudoku();
        });
      });
    }
    const undoBtn = document.getElementById("cg-sudoku-undo");
    if (undoBtn) undoBtn.addEventListener("click", undoSudoku);
    const newBtn = document.getElementById("cg-sudoku-new");
    if (newBtn) newBtn.addEventListener("click", newSudokuPuzzle);
    const solveBtn = document.getElementById("cg-sudoku-solve");
    if (solveBtn) solveBtn.addEventListener("click", solveSudokuAll);
    const lbBtn = document.getElementById("cg-sudoku-leaderboard-btn");
    if (lbBtn) lbBtn.addEventListener("click", loadSudokuLeaderboard);
    const pencilBtn = document.getElementById("cg-sudoku-pencil");
    if (pencilBtn) {
      pencilBtn.addEventListener("click", function () {
        cgSudokuPencil = !cgSudokuPencil;
        pencilBtn.textContent = cgSudokuPencil ? "Pencil: On" : "Pencil: Off";
        pencilBtn.classList.toggle("pencil-on", cgSudokuPencil);
      });
    }
    const diffSel = document.getElementById("cg-sudoku-difficulty");
    if (diffSel) {
      diffSel.addEventListener("change", newSudokuPuzzle);
    }
    const hintLevelSel = document.getElementById("cg-sudoku-hint-level");
    if (hintLevelSel) {
      hintLevelSel.value = cgSudokuHintLevel;
      hintLevelSel.addEventListener("change", function () {
        cgSudokuHintLevel = hintLevelSel.value;
      });
    }
  })();

  (function wireCharades() {
    const levelSel = document.getElementById("cg-charades-level");
    if (levelSel) {
      levelSel.value = cgCharadesLevel;
      levelSel.addEventListener("change", function () {
        applyCharadesLevel(levelSel.value);
      });
    }
    const secInput = document.getElementById("cg-charades-seconds");
    if (secInput) {
      secInput.value = String(cgTimerSeconds);
      secInput.addEventListener("change", function () {
        const v = Number(secInput.value);
        if (Number.isFinite(v) && v >= 10) {
          cgTimerSeconds = Math.min(600, v);
          cgTimerRemaining = cgTimerSeconds;
          updateCharadesTimerDisplay();
        }
      });
    }
    const startBtn = document.getElementById("cg-charades-start");
    if (startBtn) startBtn.addEventListener("click", startCharadesTimer);
    const pauseBtn = document.getElementById("cg-charades-pause");
    if (pauseBtn) pauseBtn.addEventListener("click", pauseCharadesTimer);
    const resetBtn = document.getElementById("cg-charades-reset");
    if (resetBtn) resetBtn.addEventListener("click", resetCharadesTimer);
    const muteBtn = document.getElementById("cg-charades-mute");
    if (muteBtn) {
      muteBtn.textContent = cgSoundMuted ? "🔇" : "🔊";
      muteBtn.addEventListener("click", toggleCharadesMute);
    }
    const hintBtn = document.getElementById("cg-charades-hint-btn");
    if (hintBtn) hintBtn.addEventListener("click", revealCharadesHint);
    const gotBtn = document.getElementById("cg-charades-got");
    if (gotBtn) gotBtn.addEventListener("click", function () { charadesAdvance("Guessed ✅"); });
    const passBtn = document.getElementById("cg-charades-pass");
    if (passBtn) passBtn.addEventListener("click", function () { charadesAdvance("Passed ⏭️"); });
    const timeupBtn = document.getElementById("cg-charades-timeup");
    if (timeupBtn) timeupBtn.addEventListener("click", function () { charadesAdvance("Time up ⏰"); });
  })();
  const shuffleBtn = document.getElementById("cg-shuffle");
  if (shuffleBtn) {
    shuffleBtn.addEventListener("click", function () {
      if (!activeGame || activeGame.daily) return;
      const remaining = cgPrompts.slice(cgIndex);
      if (remaining.length < 2) return;
      const shuffled = shuffleArray(remaining);
      cgPrompts = cgPrompts.slice(0, cgIndex).concat(shuffled);
      renderCouplePrompt();
    });
  }
  document.getElementById("cg-restart").addEventListener("click", function () {
    if (!activeGame) return;
    if (cgAnswers.length) persistGameSession(false);
    startCoupleGame(activeGame);
  });
  document.getElementById("cg-again").addEventListener("click", function () {
    if (activeGame) startCoupleGame(activeGame);
  });
  document.getElementById("cg-view-resp").addEventListener("click", function () {
    if (!activeGame) return;
    persistGameSession(false);
    cgRespFilter = activeGame.id;
    showAdminView("game-resp");
    loadGameResponses(activeGame.id);
  });
  document.getElementById("cg-to-resp").addEventListener("click", function () {
    if (!activeGame) return;
    cgRespFilter = activeGame.id;
    showAdminView("game-resp");
    loadGameResponses(activeGame.id);
  });
  document.getElementById("cg-to-dash").addEventListener("click", function () {
    showAdminView("home");
    renderGameGrid();
  });
  document.getElementById("admin-back-game").addEventListener("click", function () {
    if (cgAnswers.length) persistGameSession(false);
    showAdminView("home");
    renderGameGrid();
  });
  document.getElementById("admin-back-game-resp").addEventListener("click", function () {
    showAdminView("home");
    renderGameGrid();
  });
  document.getElementById("cg-resp-play").addEventListener("click", function () {
    const g = activeGame || findGame(cgRespFilter);
    if (!g) return;
    activeGame = g;
    startCoupleGame(g);
    showAdminView("game");
  });
  document.getElementById("cg-resp-refresh").addEventListener("click", function () {
    loadGameResponses(cgRespFilter || (activeGame && activeGame.id) || "");
  });
  async function renderDateUnlockPanel() {
    const list = document.getElementById("date-unlock-list");
    if (!list) return;
    const api = window.DateUnlock;
    if (!api) {
      list.innerHTML =
        "<p class='admin-stats'>Date unlock API not ready — refresh the page.</p>";
      return;
    }
    if (api.sync) await api.sync();
    const labels = {
      6: "Sun 6 Dec",
      7: "Mon 7 Dec",
      8: "Tue 8 Dec",
      9: "Wed 9 Dec",
      10: "Thu 10 Dec",
      11: "Fri 11 Dec",
      12: "Sat 12 Dec",
    };
    const codes = api.codes || {};
    list.innerHTML = api.days
      .map(function (day) {
        const forced = api.isForceUnlocked(day);
        const open = api.isDateUnlocked(day);
        const scheduleOpen = open && !forced;
        const status = forced
          ? "Key / admin open"
          : scheduleOpen
            ? "Open by schedule"
            : "Locked";
        const code = codes[day] || "—";
        const hue = 320 + ((day - 6) * 18) % 60;
        return toolCardHtml(
          forced ? "🔓" : open ? "☀️" : "🔒",
          hue,
          status,
          labels[day] || "Dec " + day,
          "Key: <strong>" +
            escapeHtml(code) +
            "</strong><br>" +
            (forced
              ? "Tap to lock again on all devices."
              : open
                ? "Already open on schedule."
                : "Tap to unlock everywhere (or share the key)."),
          forced ? "Lock" : open ? "Open" : "Unlock",
          "data-unlock-day='" + day + "'"
        );
      })
      .join("");

    list.querySelectorAll("[data-unlock-day]").forEach(function (btn) {
      btn.addEventListener("click", async function () {
        const day = Number(btn.getAttribute("data-unlock-day"));
        const forced = api.isForceUnlocked(day);
        if (forced) await api.setForceUnlocked(day, false);
        else if (!api.isDateUnlocked(day)) await api.setForceUnlocked(day, true);
        renderDateUnlockPanel();
      });
    });
  }

  const backDates = document.getElementById("admin-back-dates");
  if (backDates) {
    backDates.addEventListener("click", function () {
      showAdminView("home");
    });
  }
  const unlockAllBtn = document.getElementById("date-unlock-all");
  if (unlockAllBtn) {
    unlockAllBtn.addEventListener("click", async function () {
      if (window.DateUnlock) await window.DateUnlock.unlockAll();
      renderDateUnlockPanel();
    });
  }
  const unlockClearBtn = document.getElementById("date-unlock-clear");
  if (unlockClearBtn) {
    unlockClearBtn.addEventListener("click", async function () {
      if (window.DateUnlock) await window.DateUnlock.clearForce();
      renderDateUnlockPanel();
    });
  }

  document.getElementById("admin-back-responses").addEventListener("click", function () {
    showAdminView("home");
  });

  document.getElementById("admin-fab").addEventListener("click", openAdmin);
  document.getElementById("admin-close").addEventListener("click", closeAdmin);
  if (adminFsBtn) {
    adminFsBtn.addEventListener("click", function () {
      setSheetFullscreen(!overlay.classList.contains("is-fs"));
    });
  }
  document.addEventListener("fullscreenchange", syncFsButton);
  document.addEventListener("webkitfullscreenchange", syncFsButton);
  overlay.addEventListener("click", function (e) {
    if (e.target === overlay && !overlay.classList.contains("is-fs")) closeAdmin();
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && overlay.classList.contains("open")) {
      if (overlay.classList.contains("is-fs")) {
        setSheetFullscreen(false);
        return;
      }
      closeAdmin();
    }
  });
  document.getElementById("admin-login-btn").addEventListener("click", adminSignIn);
  document.getElementById("admin-pin").addEventListener("keydown", function (e) {
    if (e.key === "Enter") adminSignIn();
  });
  document.getElementById("admin-refresh").addEventListener("click", loadResponses);
  document.getElementById("admin-logout").addEventListener("click", function () {
    sessionStorage.removeItem(TOKEN_KEY);
    showAdminDash(false);
    adminTitle.textContent = "Admin";
  });
})();
