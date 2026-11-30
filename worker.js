/**
 * Static assets + response logging API + admin read.
 * Bindings: ASSETS, RESPONSES (KV), ADMIN_PIN (secret)
 */

const INDEX_KEY = "index";
const GAME_INDEX_KEY = "game:index";
const DATE_UNLOCK_KEY = "date:force_unlocks";
const MAX_RESPONSES = 500;
const MAX_GAMES = 500;

/** Shared unlock codes — same on every device after redeem */
const DATE_UNLOCK_CODES = {
  "20261206": 6,
  "202612Seven": 7,
  "202612Eight": 8,
  "202612Nine": 9,
  "202612Ten": 10,
  "202612Eleven": 11,
  "202612Twelve": 12,
};

function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extra,
    },
  });
}

function clip(value, n) {
  return String(value ?? "").trim().slice(0, n);
}

async function hmacHex(secret, message) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(message)
  );
  return [...new Uint8Array(sig)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function makeToken(env) {
  const exp = Date.now() + 8 * 60 * 60 * 1000;
  const sig = await hmacHex(env.ADMIN_PIN || "unset", "sess:" + exp);
  return exp + "." + sig;
}

async function checkToken(env, token) {
  if (!env.ADMIN_PIN || !token || typeof token !== "string") return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const exp = Number(parts[0]);
  if (!Number.isFinite(exp) || Date.now() > exp) return false;
  const expected = await hmacHex(env.ADMIN_PIN, "sess:" + exp);
  return expected === parts[1];
}

function safeEqual(a, b) {
  const x = String(a);
  const y = String(b);
  if (x.length !== y.length) return false;
  let out = 0;
  for (let i = 0; i < x.length; i += 1) out |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return out === 0;
}

async function handleSubmit(request, env) {
  if (!env.RESPONSES) {
    return json({ ok: false, error: "storage_not_configured" }, 503);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "invalid_json" }, 400);
  }

  const dateDay = Number(body.dateDay);
  const place = clip(body.place, 20);
  const escapes = Math.max(0, Math.min(999, Number(body.escapes) || 0));
  const dateLabel = clip(body.dateLabel, 80);

  if (![6, 7, 8, 9, 10, 11, 12].includes(dateDay) || !["Home", "Out"].includes(place)) {
    return json({ ok: false, error: "invalid_payload" }, 400);
  }

  const answers = [];
  const allowedAnswers = {
    Yes: true,
    No: true,
    "Always yes for lifetime": true,
  };
  if (Array.isArray(body.answers)) {
    for (const row of body.answers.slice(0, 80)) {
      const question = clip(row && row.question, 160);
      const answer = clip(row && row.answer, 40);
      const phase = clip(row && row.phase, 20);
      if (!question) continue;
      if (!allowedAnswers[answer]) continue;
      const item = { question, answer };
      if (phase) item.phase = phase;
      answers.push(item);
    }
  }

  const comment = clip(body.comment, 800);

  const id = crypto.randomUUID();
  const record = {
    id,
    dateDay,
    dateLabel: dateLabel || String(dateDay),
    place,
    escapes,
    tries: escapes,
    answers,
    comment,
    createdAt: new Date().toISOString(),
    userAgent: clip(request.headers.get("User-Agent"), 240),
    country: clip(request.cf && request.cf.country, 8),
  };

  await env.RESPONSES.put("r:" + id, JSON.stringify(record));

  let index = [];
  try {
    index = JSON.parse((await env.RESPONSES.get(INDEX_KEY)) || "[]");
    if (!Array.isArray(index)) index = [];
  } catch {
    index = [];
  }
  index.unshift(id);
  if (index.length > MAX_RESPONSES) index = index.slice(0, MAX_RESPONSES);
  await env.RESPONSES.put(INDEX_KEY, JSON.stringify(index));

  return json({ ok: true, id });
}

async function handleLogin(request, env) {
  if (!env.ADMIN_PIN) {
    return json({ ok: false, error: "admin_pin_not_set" }, 503);
  }
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "invalid_json" }, 400);
  }
  const pin = clip(body.pin, 128);
  if (!pin || !safeEqual(pin, env.ADMIN_PIN)) {
    return json({ ok: false, error: "bad_pin" }, 401);
  }
  const token = await makeToken(env);
  return json({ ok: true, token });
}

async function handleList(request, env) {
  if (!env.RESPONSES) {
    return json({ ok: false, error: "storage_not_configured" }, 503);
  }
  const auth = request.headers.get("Authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!(await checkToken(env, token))) {
    return json({ ok: false, error: "unauthorized" }, 401);
  }

  let index = [];
  try {
    index = JSON.parse((await env.RESPONSES.get(INDEX_KEY)) || "[]");
    if (!Array.isArray(index)) index = [];
  } catch {
    index = [];
  }

  const responses = [];
  for (const id of index.slice(0, 200)) {
    const raw = await env.RESPONSES.get("r:" + id);
    if (!raw) continue;
    try {
      responses.push(JSON.parse(raw));
    } catch {
      /* skip */
    }
  }

  return json({ ok: true, count: responses.length, responses });
}

async function requireAdmin(request, env) {
  const auth = request.headers.get("Authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  return checkToken(env, token);
}

async function handleGameSubmit(request, env) {
  if (!env.RESPONSES) {
    return json({ ok: false, error: "storage_not_configured" }, 503);
  }
  if (!(await requireAdmin(request, env))) {
    return json({ ok: false, error: "unauthorized" }, 401);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "invalid_json" }, 400);
  }

  const game = clip(body.game, 64);
  if (!game) {
    return json({ ok: false, error: "invalid_game" }, 400);
  }

  const answers = [];
  if (Array.isArray(body.answers)) {
    for (const row of body.answers.slice(0, 1000)) {
      const question = clip(row && row.question, 280);
      const answer = clip(row && row.answer, 800);
      if (!question || !answer) continue;
      answers.push({ question, answer });
    }
  }

  let id = clip(body.id, 64);
  let createdAt = new Date().toISOString();
  let isNew = true;

  if (id) {
    const existingRaw = await env.RESPONSES.get("g:" + id);
    if (existingRaw) {
      try {
        const existing = JSON.parse(existingRaw);
        if (existing && existing.type === "game" && existing.game === game) {
          isNew = false;
          createdAt = existing.createdAt || createdAt;
        } else {
          id = "";
        }
      } catch {
        id = "";
      }
    }
  }
  if (!id) id = crypto.randomUUID();

  const record = {
    id,
    type: "game",
    game,
    title: clip(body.title, 120) || game,
    mode: clip(body.mode, 32),
    answers,
    complete: !!body.complete,
    updatedAt: new Date().toISOString(),
    createdAt,
    userAgent: clip(request.headers.get("User-Agent"), 240),
    country: clip(request.cf && request.cf.country, 8),
  };

  await env.RESPONSES.put("g:" + id, JSON.stringify(record));

  if (isNew) {
    let index = [];
    try {
      index = JSON.parse((await env.RESPONSES.get(GAME_INDEX_KEY)) || "[]");
      if (!Array.isArray(index)) index = [];
    } catch {
      index = [];
    }
    index.unshift(id);
    if (index.length > MAX_GAMES) index = index.slice(0, MAX_GAMES);
    await env.RESPONSES.put(GAME_INDEX_KEY, JSON.stringify(index));
  }

  return json({ ok: true, id, complete: record.complete, answers: answers.length });
}

async function handleGameList(request, env) {
  if (!env.RESPONSES) {
    return json({ ok: false, error: "storage_not_configured" }, 503);
  }
  if (!(await requireAdmin(request, env))) {
    return json({ ok: false, error: "unauthorized" }, 401);
  }

  const url = new URL(request.url);
  const filterGame = clip(url.searchParams.get("game"), 64);

  let index = [];
  try {
    index = JSON.parse((await env.RESPONSES.get(GAME_INDEX_KEY)) || "[]");
    if (!Array.isArray(index)) index = [];
  } catch {
    index = [];
  }

  const sessions = [];
  for (const id of index.slice(0, 300)) {
    const raw = await env.RESPONSES.get("g:" + id);
    if (!raw) continue;
    try {
      const row = JSON.parse(raw);
      if (filterGame && row.game !== filterGame) continue;
      sessions.push(row);
      if (sessions.length >= 100) break;
    } catch {
      /* skip */
    }
  }

  return json({ ok: true, count: sessions.length, sessions });
}

async function readForceUnlocks(env) {
  try {
    const raw = JSON.parse((await env.RESPONSES.get(DATE_UNLOCK_KEY)) || "[]");
    if (!Array.isArray(raw)) return [];
    return raw
      .map(Number)
      .filter((d) => d >= 6 && d <= 12)
      .sort((a, b) => a - b);
  } catch {
    return [];
  }
}

async function writeForceUnlocks(env, days) {
  const clean = [...new Set(days.map(Number).filter((d) => d >= 6 && d <= 12))].sort(
    (a, b) => a - b
  );
  await env.RESPONSES.put(DATE_UNLOCK_KEY, JSON.stringify(clean));
  return clean;
}

async function handleDateUnlockList(env) {
  if (!env.RESPONSES) {
    return json({ ok: false, error: "storage_not_configured" }, 503);
  }
  const days = await readForceUnlocks(env);
  return json({ ok: true, days });
}

async function handleDateUnlockCode(request, env) {
  if (!env.RESPONSES) {
    return json({ ok: false, error: "storage_not_configured" }, 503);
  }
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "invalid_json" }, 400);
  }
  const code = clip(body.code, 40);
  const day = DATE_UNLOCK_CODES[code];
  if (!day) {
    return json({ ok: false, error: "bad_code" }, 401);
  }
  const days = await readForceUnlocks(env);
  if (days.indexOf(day) === -1) days.push(day);
  const saved = await writeForceUnlocks(env, days);
  return json({ ok: true, day, days: saved });
}

async function handleAdminDateUnlock(request, env) {
  if (!env.RESPONSES) {
    return json({ ok: false, error: "storage_not_configured" }, 503);
  }
  if (!(await requireAdmin(request, env))) {
    return json({ ok: false, error: "unauthorized" }, 401);
  }
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "invalid_json" }, 400);
  }

  if (body.clear) {
    await writeForceUnlocks(env, []);
    return json({ ok: true, days: [] });
  }
  if (body.all) {
    const days = await writeForceUnlocks(env, [6, 7, 8, 9, 10, 11, 12]);
    return json({ ok: true, days });
  }

  const day = Number(body.day);
  if (![6, 7, 8, 9, 10, 11, 12].includes(day)) {
    return json({ ok: false, error: "invalid_day" }, 400);
  }
  let days = await readForceUnlocks(env);
  const on = body.on !== false;
  days = days.filter((d) => d !== day);
  if (on) days.push(day);
  days = await writeForceUnlocks(env, days);
  return json({
    ok: true,
    days,
    codes: {
      6: "20261206",
      7: "202612Seven",
      8: "202612Eight",
      9: "202612Nine",
      10: "202612Ten",
      11: "202612Eleven",
      12: "202612Twelve",
    },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/response" && request.method === "POST") {
      return handleSubmit(request, env);
    }
    if (url.pathname === "/api/admin/login" && request.method === "POST") {
      return handleLogin(request, env);
    }
    if (url.pathname === "/api/admin/responses" && request.method === "GET") {
      return handleList(request, env);
    }
    if (url.pathname === "/api/admin/game" && request.method === "POST") {
      return handleGameSubmit(request, env);
    }
    if (url.pathname === "/api/admin/game" && request.method === "GET") {
      return handleGameList(request, env);
    }
    if (url.pathname === "/api/date-unlocks" && request.method === "GET") {
      return handleDateUnlockList(env);
    }
    if (url.pathname === "/api/date-unlock" && request.method === "POST") {
      return handleDateUnlockCode(request, env);
    }
    if (url.pathname === "/api/admin/date-unlock" && request.method === "POST") {
      return handleAdminDateUnlock(request, env);
    }
    if (url.pathname.startsWith("/api/")) {
      return json({ ok: false, error: "not_found" }, 404);
    }

    // Static site
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response("Assets binding missing", { status: 500 });
  },
};
