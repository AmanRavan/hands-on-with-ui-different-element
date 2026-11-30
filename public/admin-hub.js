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
  let cgIndex = 0;
  let cgAnswers = [];
  let cgPrompts = [];
  let pendingChoice = "";
  let cgStreak = 0;
  let cgBestStreak = 0;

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
    if (name === "game-resp" && activeGame) {
      adminTitle.textContent = activeGame.title + " · responses";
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
      g.mode === "mostlikely"
    );
  }

  function gameCardHtml(g) {
    const art = artFor(g);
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
      "<span data-action='play'>Play</span>" +
      "<span data-action='responses'>Responses</span>" +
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
    };
    return map[kicker] || "✨";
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

  function renderGameGrid() {
    const grid = document.getElementById("admin-game-grid");
    const sections = [];
    const quick = [];
    const rest = [];
    COUPLE_GAMES.forEach(function (g) {
      if (isQuickSelectGame(g)) quick.push(g);
      else rest.push(g);
    });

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
        activeGame = game;
        if (action === "responses") {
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
    setSheetFullscreen(false);
    overlay.classList.remove("open");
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

  async function loadGameResponses(gameId) {
    const stats = document.getElementById("cg-resp-stats");
    const listEl = document.getElementById("cg-resp-list");
    const empty = document.getElementById("cg-resp-empty");
    stats.textContent = "Loading…";
    listEl.innerHTML = "";
    empty.classList.add("admin-hidden");
    const res = await fetch(
      "/api/admin/game?game=" + encodeURIComponent(gameId),
      { headers: { Authorization: "Bearer " + adminToken() } }
    );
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
    stats.textContent =
      sessions.length +
      " session" +
      (sessions.length === 1 ? "" : "s") +
      " · " +
      (activeGame ? activeGame.title : gameId);
    if (!sessions.length) {
      empty.classList.remove("admin-hidden");
      return;
    }
    listEl.innerHTML = sessions
      .map(function (s) {
        const when = s.createdAt ? new Date(s.createdAt).toLocaleString() : "—";
        const answers = Array.isArray(s.answers) ? s.answers : [];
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
          escapeHtml(when) +
          " · " +
          answers.length +
          " answers</p>" +
          "<ul>" +
          body +
          "</ul></div>"
        );
      })
      .join("");
  }

  function promptListFor(game) {
    if (game.daily) {
      const day = Math.floor(Date.now() / 86400000);
      const i = day % game.prompts.length;
      return [game.prompts[i]];
    }
    return game.prompts.slice();
  }

  function questionLabel(p) {
    if (p && p.a && p.b) {
      if (activeGame && activeGame.mode === "rather") return "Would you rather…";
      return p.a + "  OR  " + p.b;
    }
    return (p && p.q) || "—";
  }

  function cgShowPlay() {
    document.getElementById("cg-play").classList.remove("admin-hidden");
    document.getElementById("cg-done").classList.add("admin-hidden");
  }

  function cgShowDone() {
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
      msg.textContent =
        "Session saved — " +
        answered +
        " of " +
        cgAnswers.length +
        " answered" +
        (cgBestStreak > 1 ? " · best streak " + cgBestStreak : "") +
        ".";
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
  }

  function setupModeUI(mode) {
    const choice = document.getElementById("cg-choice-row");
    const answer = document.getElementById("cg-answer");
    const extraWrap = document.getElementById("cg-extra-wrap");
    const extra = document.getElementById("cg-extra");
    const saveBtn = document.getElementById("cg-save");
    pendingChoice = "";
    choice.innerHTML = "";
    choice.classList.add("admin-hidden");
    choice.classList.remove("rather-cards");
    extraWrap.classList.add("admin-hidden");
    answer.classList.remove("admin-hidden");
    saveBtn.classList.remove("admin-hidden");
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
      answer.placeholder = "Optional: why?";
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
    } else if (mode === "knowme") {
      extraWrap.classList.remove("admin-hidden");
      document.querySelector("#cg-extra-wrap label").textContent = "Partner's guess";
      extra.placeholder = "What do you think they'll say?";
      answer.placeholder = "Real answer";
    } else if (mode === "mirror") {
      extraWrap.classList.remove("admin-hidden");
      document.querySelector("#cg-extra-wrap label").textContent = "Guess for partner";
      extra.placeholder = "What will they answer?";
      answer.placeholder = "Your answer";
    } else if (mode === "rose" || mode === "story" || mode === "log" || mode === "text") {
      answer.placeholder =
        mode === "story"
          ? "Next sentence…"
          : mode === "log"
            ? "Log this beat…"
            : "Your answer…";
    }

    choice.querySelectorAll("[data-pick]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const pick = btn.getAttribute("data-pick");
        if (mode === "rather") {
          pendingChoice =
            pick === "A"
              ? "A: " + (cgPrompts[cgIndex].a || "")
              : "B: " + (cgPrompts[cgIndex].b || "");
          choice.querySelectorAll("[data-pick]").forEach(function (b) {
            b.style.outline = b === btn ? "2px solid var(--accent)" : "";
            b.style.transform = b === btn ? "translateY(-2px)" : "";
          });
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
    const p = cgPrompts[cgIndex];
    const art = artFor(activeGame);
    const hero = document.getElementById("cg-hero");
    const heroEmoji = document.getElementById("cg-hero-emoji");
    const bar = document.getElementById("cg-bar");
    if (hero) hero.style.cssText = art.style;
    if (heroEmoji) heroEmoji.textContent = art.emoji;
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
    document.getElementById("cg-progress").textContent =
      "Question " + (cgIndex + 1) + " of " + cgPrompts.length;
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
    if (!ans.classList.contains("admin-hidden")) ans.focus();
  }

  function startCoupleGame(game) {
    activeGame = game;
    cgIndex = 0;
    cgAnswers = [];
    cgStreak = 0;
    cgBestStreak = 0;
    cgPrompts = promptListFor(game);
    if (!game.daily && cgPrompts.length > 1) {
      cgPrompts = shuffleArray(cgPrompts);
    }
    cgShowPlay();
    renderCouplePrompt();
  }

  function advanceCoupleGame(answerText) {
    const p = cgPrompts[cgIndex];
    let q = questionLabel(p);
    if (p && p.round) q = "[" + p.round + "] " + q;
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
    if (cgIndex >= cgPrompts.length) {
      const bar = document.getElementById("cg-bar");
      if (bar) bar.style.width = "100%";
      cgShowDone();
      fetch("/api/admin/game", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + adminToken(),
        },
        body: JSON.stringify({ game: activeGame.id, answers: cgAnswers }),
      }).catch(function () {});
      return;
    }
    renderCouplePrompt();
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
    if (activeGame) startCoupleGame(activeGame);
  });
  document.getElementById("cg-again").addEventListener("click", function () {
    if (activeGame) startCoupleGame(activeGame);
  });
  document.getElementById("cg-view-resp").addEventListener("click", function () {
    if (!activeGame) return;
    showAdminView("game-resp");
    loadGameResponses(activeGame.id);
  });
  document.getElementById("cg-to-resp").addEventListener("click", function () {
    if (!activeGame) return;
    showAdminView("game-resp");
    loadGameResponses(activeGame.id);
  });
  document.getElementById("cg-to-dash").addEventListener("click", function () {
    showAdminView("home");
  });
  document.getElementById("admin-back-game").addEventListener("click", function () {
    showAdminView("home");
  });
  document.getElementById("admin-back-game-resp").addEventListener("click", function () {
    showAdminView("home");
  });
  document.getElementById("cg-resp-play").addEventListener("click", function () {
    if (!activeGame) return;
    startCoupleGame(activeGame);
    showAdminView("game");
  });
  document.getElementById("cg-resp-refresh").addEventListener("click", function () {
    if (activeGame) loadGameResponses(activeGame.id);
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
