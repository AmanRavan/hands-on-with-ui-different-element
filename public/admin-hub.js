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
    return (
      "<button type='button' class='admin-game-card' data-game='" +
      escapeHtml(g.id) +
      "' data-action='play'>" +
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
      "</span></button>"
    );
  }

  function appendGamesByKicker(sections, list) {
    let lastKick = "";
    list.forEach(function (g) {
      if (g.kicker !== lastKick) {
        lastKick = g.kicker;
        sections.push(
          '<p class="admin-game-section">' + escapeHtml(lastKick) + "</p>"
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
        '<p class="admin-game-section">Just select · tap to answer</p>'
      );
      quick.forEach(function (g) {
        sections.push(gameCardHtml(g));
      });
    }

    appendGamesByKicker(sections, rest);

    sections.push(
      '<p class="admin-game-section">Tools</p>' +
        "<button type='button' class='admin-game-card' data-tool='dates'>" +
        "<span class='g-kicker'>Tool</span>" +
        "<span class='g-title'>Unlock dates</span>" +
        "<span class='g-desc'>Open any Dec day early with admin PIN login.</span>" +
        "<span class='g-actions'><span>Manage</span></span></button>" +
        "<button type='button' class='admin-game-card' data-tool='responses'>" +
        "<span class='g-kicker'>Tool</span>" +
        "<span class='g-title'>Date responses</span>" +
        "<span class='g-desc'>Answers from the Dec date flow.</span>" +
        "<span class='g-actions'><span>Open</span></span></button>"
    );

    sections.push(
      '<p class="admin-game-section">Links</p>' +
        "<button type='button' class='admin-game-card' data-href='https://trylovely.app/'>" +
        "<span class='g-kicker'>Link</span>" +
        "<span class='g-title'>Lovely couple games</span>" +
        "<span class='g-desc'>Open trylovely.app in a new tab.</span>" +
        "<span class='g-actions'><span>Open ↗</span></span></button>" +
        "<button type='button' class='admin-game-card' data-href='https://getaperi.com/blog/couple-games'>" +
        "<span class='g-kicker'>Link</span>" +
        "<span class='g-title'>Aperi couple games</span>" +
        "<span class='g-desc'>Source list of the 21 games.</span>" +
        "<span class='g-actions'><span>Open ↗</span></span></button>" +
        "<button type='button' class='admin-game-card' data-href='https://lovebae.app/blog/hot-couple-games'>" +
        "<span class='g-kicker'>Link</span>" +
        "<span class='g-title'>Lovebae hot games</span>" +
        "<span class='g-desc'>Hot & flirty list inspiration.</span>" +
        "<span class='g-actions'><span>Open ↗</span></span></button>" +
        "<button type='button' class='admin-game-card' data-href='https://www.theknot.com/content/truth-or-dare-for-couples'>" +
        "<span class='g-kicker'>Link</span>" +
        "<span class='g-title'>The Knot Truth or Dare</span>" +
        "<span class='g-desc'>Couples ToD ideas & moods.</span>" +
        "<span class='g-actions'><span>Open ↗</span></span></button>" +
        "<button type='button' class='admin-game-card' data-href='https://www.alcovo.co.uk/blog/30-intimate-games-for-couples-to-play'>" +
        "<span class='g-kicker'>Link</span>" +
        "<span class='g-title'>al Covo intimate games</span>" +
        "<span class='g-desc'>30 intimate game ideas list.</span>" +
        "<span class='g-actions'><span>Open ↗</span></span></button>" +
        "<button type='button' class='admin-game-card' data-href='https://www.lowkeycoffeesnobs.com/best-board-games-for-couples/'>" +
        "<span class='g-kicker'>Link</span>" +
        "<span class='g-title'>Board games for couples</span>" +
        "<span class='g-desc'>Hive, Jaipur, Patchwork & more.</span>" +
        "<span class='g-actions'><span>Open ↗</span></span></button>" +
        "<button type='button' class='admin-game-card' data-href='https://www.reddit.com/r/gamingsuggestions/comments/1kndo91/any_recommendations_of_games_for_couples/'>" +
        "<span class='g-kicker'>Link</span>" +
        "<span class='g-title'>Reddit couple game ideas</span>" +
        "<span class='g-desc'>Local co-op Switch / PC thread.</span>" +
        "<span class='g-actions'><span>Open ↗</span></span></button>"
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
    if (p.a && p.b) return p.a + "  OR  " + p.b;
    return p.q || "—";
  }

  function cgShowPlay() {
    document.getElementById("cg-play").classList.remove("admin-hidden");
    document.getElementById("cg-done").classList.add("admin-hidden");
  }

  function cgShowDone() {
    document.getElementById("cg-play").classList.add("admin-hidden");
    document.getElementById("cg-done").classList.remove("admin-hidden");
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
        "<button type='button' class='admin-btn' data-pick='Yes'>Yes</button>" +
        "<button type='button' class='admin-btn rf-no' data-pick='No'>No</button>";
    } else if (mode === "never") {
      choice.classList.remove("admin-hidden");
      answer.classList.add("admin-hidden");
      saveBtn.classList.add("admin-hidden");
      choice.innerHTML =
        "<button type='button' class='admin-btn' data-pick='I have'>I have</button>" +
        "<button type='button' class='admin-btn rf-no' data-pick='Never'>Never</button>";
    } else if (mode === "mostlikely") {
      choice.classList.remove("admin-hidden");
      answer.classList.add("admin-hidden");
      saveBtn.classList.add("admin-hidden");
      choice.innerHTML =
        "<button type='button' class='admin-btn' data-pick='Me'>Me</button>" +
        "<button type='button' class='admin-btn' data-pick='You'>You</button>" +
        "<button type='button' class='admin-btn rf-no' data-pick='Both'>Both</button>";
    } else if (mode === "rather") {
      choice.classList.remove("admin-hidden");
      answer.placeholder = "Optional: why?";
      const p = cgPrompts[cgIndex] || {};
      choice.innerHTML =
        "<button type='button' class='admin-btn' data-pick='A'>" +
        escapeHtml((p.a || "A").slice(0, 42)) +
        "</button>" +
        "<button type='button' class='admin-btn rf-no' data-pick='B'>" +
        escapeHtml((p.b || "B").slice(0, 42)) +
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
          pendingChoice = pick === "A" ? "A: " + (cgPrompts[cgIndex].a || "") : "B: " + (cgPrompts[cgIndex].b || "");
          choice.querySelectorAll("[data-pick]").forEach(function (b) {
            b.style.outline = b === btn ? "2px solid var(--accent)" : "";
          });
          return;
        }
        advanceCoupleGame(pick);
      });
    });
  }

  function renderCouplePrompt() {
    const p = cgPrompts[cgIndex];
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
    document.getElementById("cg-question").textContent = questionLabel(p);
    document.getElementById("cg-tip").textContent = activeGame.tip || "";
    setupModeUI(activeGame.mode);
    const ans = document.getElementById("cg-answer");
    if (!ans.classList.contains("admin-hidden")) ans.focus();
  }

  function startCoupleGame(game) {
    activeGame = game;
    cgIndex = 0;
    cgAnswers = [];
    cgPrompts = promptListFor(game);
    cgShowPlay();
    renderCouplePrompt();
  }

  function advanceCoupleGame(answerText) {
    const p = cgPrompts[cgIndex];
    let q = questionLabel(p);
    if (p && p.round) q = "[" + p.round + "] " + q;
    cgAnswers.push({ question: q, answer: String(answerText).slice(0, 800) });
    cgIndex += 1;
    if (cgIndex >= cgPrompts.length) {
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
        return (
          "<button type='button' class='admin-game-card' data-unlock-day='" +
          day +
          "'>" +
          "<span class='g-kicker'>" +
          escapeHtml(status) +
          "</span>" +
          "<span class='g-title'>" +
          escapeHtml(labels[day] || "Dec " + day) +
          "</span>" +
          "<span class='g-desc'>Key: <strong>" +
          escapeHtml(code) +
          "</strong><br>" +
          (forced
            ? "Tap to lock again on all devices."
            : open
              ? "Already open on schedule."
              : "Tap to unlock everywhere (or share the key).") +
          "</span>" +
          "<span class='g-actions'><span>" +
          (forced ? "Lock" : open ? "Open" : "Unlock") +
          "</span></span></button>"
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
