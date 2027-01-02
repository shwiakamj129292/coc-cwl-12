const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const { DatabaseSync } = require("node:sqlite");

class TestStatement {
  constructor(database, sql) {
    this.database = database;
    this.sql = sql;
    this.values = [];
  }

  bind(...values) {
    this.values = values;
    return this;
  }

  first() {
    return this.database.prepare(this.sql).get(...this.values) || null;
  }

  all() {
    return { results: this.database.prepare(this.sql).all(...this.values) };
  }

  run() {
    const result = this.database.prepare(this.sql).run(...this.values);
    return { meta: { changes: Number(result.changes) } };
  }
}

class TestD1 {
  // skip：要跳过的迁移文件名列表，用于模拟线上漏执行某个迁移的数据库。
  constructor(skip = []) {
    this.database = new DatabaseSync(":memory:");
    const migrationsDir = path.join(__dirname, "../migrations");
    const migrations = fs.readdirSync(migrationsDir)
      .filter(name => name.endsWith(".sql"))
      .filter(name => !skip.includes(name))
      .sort();
    for (const name of migrations) {
      this.database.exec(fs.readFileSync(path.join(migrationsDir, name), "utf8"));
    }
  }

  prepare(sql) {
    return new TestStatement(this.database, sql);
  }

  batch(statements) {
    this.database.exec("BEGIN IMMEDIATE");
    try {
      const results = statements.map(statement => statement.run());
      this.database.exec("COMMIT");
      return Promise.resolve(results);
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }
  }
}

const workerPath = path.join(__dirname, "../functions/api/[[path]].js");
const workerSource = fs.readFileSync(workerPath, "utf8");
const workerUrl = `data:text/javascript;base64,${Buffer.from(workerSource).toString("base64")}`;
const workerEntrySource = fs.readFileSync(path.join(__dirname, "../worker.js"), "utf8");

async function readJson(response) {
  return response.json();
}

async function loadWorker() {
  const { onRequest, runMaintenance } = await import(workerUrl);
  const factory = new Function(
    "onRequest",
    "runMaintenance",
    workerEntrySource
      .replace(/^import \{ onRequest, runMaintenance \} from ".+";\s*/m, "")
      .replace("export default {", "return {")
  );
  return factory(onRequest, runMaintenance);
}

async function runApi(onRequest, env, route, options = {}) {
  const request = new Request(`https://signup.test${route}`, options);
  return onRequest({ request, env });
}

test("Worker serves built assets instead of rewriting them to index.html", async () => {
  const worker = await loadWorker();
  const requestedPaths = [];
  const env = {
    ASSETS: {
      async fetch(request) {
        const path = new URL(request.url).pathname;
        requestedPaths.push(path);
        return new Response(path, {
          headers: { "content-type": path.endsWith(".css") ? "text/css" : "text/html" }
        });
      }
    }
  };

  const cssResponse = await worker.fetch(new Request("https://signup.test/assets/app.css"), env);
  assert.equal(await cssResponse.text(), "/assets/app.css");
  assert.equal(cssResponse.headers.get("content-type"), "text/css");

  const homeResponse = await worker.fetch(new Request("https://signup.test/"), env);
  assert.equal(await homeResponse.text(), "/index.html");

  // robots.txt / sitemap.xml 含 "."，应直连静态资源而不是被改写成 index.html。
  const robotsResponse = await worker.fetch(new Request("https://signup.test/robots.txt"), env);
  assert.equal(await robotsResponse.text(), "/robots.txt");
  const sitemapResponse = await worker.fetch(new Request("https://signup.test/sitemap.xml"), env);
  assert.equal(await sitemapResponse.text(), "/sitemap.xml");

  assert.deepEqual(requestedPaths, ["/assets/app.css", "/index.html", "/robots.txt", "/sitemap.xml"]);
});

test("Pages API seeds data, enforces ownership and capacity, and archives reset", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1(), ADMIN_PASSWORD: "test-strong-password" };

  let response = await runApi(onRequest, env, "/api/state");
  let state = await readJson(response);
  assert.equal(state.clans.length, 7);
  assert.equal(state.clans.reduce((n, clan) => n + clan.players.length, 0), 44);

  const tokenA = (await readJson(await runApi(onRequest, env, "/api/device", {
    method: "POST"
  }))).deviceToken;
  const tokenB = (await readJson(await runApi(onRequest, env, "/api/device", {
    method: "POST"
  }))).deviceToken;

  const signup = async (token, name, role = "main") => runApi(onRequest, env, "/api/signup", {
    method: "POST",
    headers: { "content-type": "application/json", "x-device-token": token },
    body: JSON.stringify({ clanId: "xiyang", name, role, th: "19本" })
  });

  response = await signup(tokenA, "User A");
  assert.equal(response.status, 200);
  const entryId = (await readJson(response)).entryId;

  state = await readJson(await runApi(onRequest, env, "/api/state", {
    headers: { "x-device-token": tokenB }
  }));
  const publicEntry = state.clans.find(clan => clan.id === "xiyang")
    .players.find(entry => entry.id === entryId);
  assert.equal(Object.hasOwn(publicEntry, "ownerToken"), false);

  response = await runApi(onRequest, env, `/api/entries/${entryId}`, {
    method: "PATCH",
    headers: { "content-type": "application/json", "x-device-token": tokenB },
    body: JSON.stringify({ name: "forged", th: "19本" })
  });
  assert.equal(response.status, 403);

  response = await runApi(onRequest, env, `/api/entries/${entryId}`, {
    method: "PATCH",
    headers: { "content-type": "application/json", "x-device-token": tokenA },
    body: JSON.stringify({ name: "User A edited", th: "19本" })
  });
  assert.equal(response.status, 200);

  assert.equal((await signup(tokenB, "User B")).status, 200);
  assert.equal((await signup(tokenB, "User C")).status, 409);

  response = await runApi(onRequest, env, "/api/admin/login", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": "192.0.2.1" },
    body: JSON.stringify({ password: "wrong-password" })
  });
  assert.equal(response.status, 401);

  response = await runApi(onRequest, env, "/api/admin/login", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": "192.0.2.1" },
    body: JSON.stringify({ password: "test-strong-password" })
  });
  assert.equal(response.status, 200);
  const { adminToken } = await readJson(response);
  const adminHeaders = { authorization: `Bearer ${adminToken}` };

  response = await runApi(onRequest, env, "/api/logs", { headers: adminHeaders });
  const entryLogs = (await readJson(response)).logs;
  assert.ok(entryLogs.length >= 3);
  // 每条日志都带原始毫秒时间戳 ts，供前端按「日期 / 时间范围」精确筛选（time 为本地化展示串）。
  assert.ok(entryLogs.every(l => Number.isFinite(l.ts) && l.ts > 0), "每条日志都应带数值型 ts 时间戳");
  // 「全能审计」：报名的增 / 改也留存完整数据 JSON（payload），日后可据此核对 / 找回。
  const addEntryLog = entryLogs.find(l => l.type === "ADD" && String(l.details).includes("User A"));
  assert.ok(addEntryLog && addEntryLog.payload, "新增报名日志应带完整数据 payload");
  assert.ok(addEntryLog.payload.includes("User A") && addEntryLog.payload.includes("\"role\":\"main\""), "报名 payload 应含昵称与角色");
  const editEntryLog = entryLogs.find(l => l.type === "EDIT" && String(l.details).includes("修改报名"));
  assert.ok(editEntryLog && editEntryLog.payload && editEntryLog.payload.includes("User A edited"), "修改报名日志应含修改前后完整数据");

  response = await runApi(onRequest, env, "/api/settings", {
    method: "PUT",
    headers: { ...adminHeaders, "content-type": "application/json" },
    body: JSON.stringify({ mainTitle: "测试联赛", subTitle: "测试副标题" })
  });
  assert.equal(response.status, 200);

  response = await runApi(onRequest, env, "/api/ranks", {
    method: "PUT",
    headers: { ...adminHeaders, "content-type": "application/json" },
    body: JSON.stringify({ rankOptions: [{ value: "传奇", label: "传奇", color: "indigo" }] })
  });
  assert.equal(response.status, 200);

  response = await runApi(onRequest, env, "/api/clans/bingjingling", {
    method: "PUT",
    headers: { ...adminHeaders, "content-type": "application/json" },
    body: JSON.stringify({
      name: "冰精灵测试",
      tag: "#2QJPQ88LJ",
      rank: "水晶2",
      category: "水晶2",
      capacity: 30,
      time: "12月1号",
      requirement: "测试条件"
    })
  });
  assert.equal(response.status, 200);

  response = await runApi(onRequest, env, `/api/entries/${entryId}/move`, {
    method: "POST",
    headers: { ...adminHeaders, "content-type": "application/json" },
    body: JSON.stringify({ direction: "toSub" })
  });
  assert.equal(response.status, 200);

  response = await runApi(onRequest, env, "/api/reset", {
    method: "POST",
    headers: adminHeaders
  });
  assert.equal(response.status, 200);
  assert.equal((await readJson(response)).archived, true);

  // 「全能审计」：部落改动 / 报名升降 / 清空名单也都留存完整数据 payload，可据此核对 / 找回。
  const finalLogs = (await readJson(await runApi(onRequest, env, "/api/logs", { headers: adminHeaders }))).logs;
  const clanLog = finalLogs.find(l => l.type === "EDIT" && String(l.details).includes("更新了部落信息"));
  assert.ok(clanLog && clanLog.payload && clanLog.payload.includes("冰精灵测试"), "部落改动日志应含完整数据");
  const moveLog = finalLogs.find(l => l.type === "EDIT" && String(l.details).includes("转为替补"));
  assert.ok(moveLog && moveLog.payload && moveLog.payload.includes("\"to\":\"sub\""), "报名升降日志应含完整数据");
  const resetLog = finalLogs.find(l => l.type === "REMOVE" && String(l.details).includes("清空"));
  assert.ok(resetLog && resetLog.payload && resetLog.payload.includes("archived"), "清空名单日志应含完整数据");

  response = await runApi(onRequest, env, "/api/archives", { headers: adminHeaders });
  const archives = (await readJson(response)).archives;
  assert.equal(archives.length, 1);

  response = await runApi(onRequest, env, `/api/archives/${archives[0].id}`, {
    headers: adminHeaders
  });
  assert.equal(response.status, 200);
  const archive = await readJson(response);
  assert.equal(archive.data.meta.mainTitle, "测试联赛");
  assert.equal(archive.data.clans.find(clan => clan.id === "bingjingling").name, "冰精灵测试");
  assert.ok(archive.data.clans.find(clan => clan.id === "xiyang").subs
    .some(entry => entry.id === entryId));

  for (let attempt = 0; attempt < 8; attempt += 1) {
    await runApi(onRequest, env, "/api/admin/login", {
      method: "POST",
      headers: { "content-type": "application/json", "cf-connecting-ip": "192.0.2.2" },
      body: JSON.stringify({ password: "wrong-password" })
    });
  }
  response = await runApi(onRequest, env, "/api/admin/login", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": "192.0.2.2" },
    body: JSON.stringify({ password: "wrong-password" })
  });
  assert.equal(response.status, 429);

  response = await runApi(onRequest, env, "/api/unknown");
  assert.equal(response.status, 404);
});

test("system preset entries are admin-only and admin session tokens are redacted from logs", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1(), ADMIN_PASSWORD: "preset-admin-password" };
  const publicState = await readJson(await runApi(onRequest, env, "/api/state"));
  const preset = publicState.clans[0].players[0];
  assert.equal(Object.hasOwn(preset, "ownerToken"), false);

  const deviceToken = (await readJson(await runApi(onRequest, env, "/api/device", {
    method: "POST"
  }))).deviceToken;
  const guestHeaders = { "content-type": "application/json", "x-device-token": deviceToken };
  let response = await runApi(onRequest, env, `/api/entries/${preset.id}`, {
    method: "PATCH",
    headers: guestHeaders,
    body: JSON.stringify({ name: "Unauthorized edit", th: "" })
  });
  assert.equal(response.status, 403);
  response = await runApi(onRequest, env, `/api/entries/${preset.id}`, {
    method: "DELETE",
    headers: { "x-device-token": deviceToken }
  });
  assert.equal(response.status, 403);

  const login = await readJson(await runApi(onRequest, env, "/api/admin/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ password: env.ADMIN_PASSWORD })
  }));
  const adminHeaders = { authorization: `Bearer ${login.adminToken}`, "content-type": "application/json" };
  response = await runApi(onRequest, env, `/api/entries/${preset.id}`, {
    method: "PATCH",
    headers: adminHeaders,
    body: JSON.stringify({ name: "Admin maintained", th: "" })
  });
  assert.equal(response.status, 200);

  const adminState = await readJson(await runApi(onRequest, env, "/api/state?full=1", {
    headers: adminHeaders
  }));
  const updatedPreset = adminState.clans[0].players.find(entry => entry.id === preset.id);
  assert.equal(updatedPreset.ownerToken, "#SYS_PRESET");

  const storedLog = env.DB.prepare("SELECT token FROM logs ORDER BY id DESC LIMIT 1").first();
  assert.equal(storedLog.token, "#ADMIN");
  env.DB.prepare(
    "INSERT INTO logs(time, type, clan, details, operator, token) VALUES(?, 'EDIT', 'test', 'legacy log', '管理员', ?)"
  ).bind(Date.now(), login.adminToken).run();
  const logsResponse = await readJson(await runApi(onRequest, env, "/api/logs", {
    headers: { authorization: `Bearer ${login.adminToken}` }
  }));
  assert.ok(logsResponse.logs.some(log => log.token === "#ADMIN"));
  assert.equal(JSON.stringify(logsResponse).includes(login.adminToken), false);
});

test("admin log redaction migration scrubs previously stored session tokens", () => {
  const db = new TestD1();
  const oldSession = "a".repeat(48);
  db.prepare("INSERT INTO sessions(token, created_at, expires_at) VALUES(?, ?, ?)")
    .bind(oldSession, Date.now(), Date.now() + 60_000).run();
  db.prepare(
    "INSERT INTO logs(time, type, clan, details, operator, token) VALUES(?, 'EDIT', 'test', 'old admin action', '管理员', ?)"
  ).bind(Date.now(), oldSession).run();

  const migration = fs.readFileSync(
    path.join(__dirname, "../migrations/0003_redact_admin_session_logs.sql"),
    "utf8"
  );
  db.database.exec(migration);
  assert.equal(
    db.prepare("SELECT token FROM logs WHERE details = 'old admin action'").first().token,
    "#ADMIN"
  );
});

test("substitute capacity is enforced for signup and admin moves without exposing the cap", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1(), ADMIN_PASSWORD: "sub-capacity-password" };
  const deviceToken = (await readJson(await runApi(onRequest, env, "/api/device", {
    method: "POST"
  }))).deviceToken;
  const signupResponse = await runApi(onRequest, env, "/api/signup", {
    method: "POST",
    headers: { "content-type": "application/json", "x-device-token": deviceToken },
    body: JSON.stringify({ clanId: "xiyang", name: "Main player", role: "main", th: "" })
  });
  assert.equal(signupResponse.status, 200);
  const { entryId } = await readJson(signupResponse);

  for (let index = 0; index < 30; index += 1) {
    env.DB.prepare(
      "INSERT INTO entries(id, clan_id, role, name, owner_token, created_at) VALUES(?, 'xiyang', 'sub', ?, ?, ?)"
    ).bind(`sub-cap-${index}`, `Sub ${index}`, deviceToken, Date.now() + index).run();
  }

  const login = await readJson(await runApi(onRequest, env, "/api/admin/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ password: env.ADMIN_PASSWORD })
  }));
  let response = await runApi(onRequest, env, `/api/entries/${entryId}/move`, {
    method: "POST",
    headers: { authorization: `Bearer ${login.adminToken}`, "content-type": "application/json" },
    body: JSON.stringify({ direction: "toSub" })
  });
  assert.equal(response.status, 409);
  assert.equal((await readJson(response)).error, "sub_full");

  response = await runApi(onRequest, env, "/api/signup", {
    method: "POST",
    headers: { "content-type": "application/json", "x-device-token": deviceToken },
    body: JSON.stringify({ clanId: "xiyang", name: "One too many", role: "sub", th: "" })
  });
  assert.equal(response.status, 409);
  const error = await readJson(response);
  assert.equal(error.error, "sub_full");
  assert.equal(error.message.includes("30"), false);
});

test("full state refresh returns owner tokens even when the revision is unchanged", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1(), ADMIN_PASSWORD: "full-state-test-password" };
  const deviceToken = (await readJson(await runApi(onRequest, env, "/api/device", {
    method: "POST"
  }))).deviceToken;
  const signupResponse = await runApi(onRequest, env, "/api/signup", {
    method: "POST",
    headers: { "content-type": "application/json", "x-device-token": deviceToken },
    body: JSON.stringify({ clanId: "xiyang", name: "Full State User", role: "sub", th: "" })
  });
  assert.equal(signupResponse.status, 200);
  const { entryId } = await readJson(signupResponse);

  const publicState = await readJson(await runApi(onRequest, env, "/api/state"));
  const loginResponse = await runApi(onRequest, env, "/api/admin/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ password: env.ADMIN_PASSWORD })
  });
  const { adminToken } = await readJson(loginResponse);
  const adminHeaders = { authorization: `Bearer ${adminToken}` };

  const staleResponse = await readJson(await runApi(
    onRequest, env, `/api/state?rev=${publicState.rev}`, { headers: adminHeaders }
  ));
  assert.equal(staleResponse.unchanged, true);

  const fullState = await readJson(await runApi(
    onRequest, env, `/api/state?full=1&rev=${publicState.rev}`, { headers: adminHeaders }
  ));
  const entry = fullState.clans.find(clan => clan.id === "xiyang")
    .subs.find(item => item.id === entryId);
  assert.equal(entry.ownerToken, deviceToken);
});

test("one-time admin setup stores a hash, consumes its code, and enables login", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1() };
  const setupCode = "a".repeat(64);
  const password = "safe-test-password-2026";
  await env.DB.prepare("INSERT INTO settings(key, value) VALUES('admin_setup_token', ?)")
    .bind(setupCode).run();

  let response = await runApi(onRequest, env, "/api/admin/setup/status");
  assert.deepEqual(await readJson(response), { available: true, tokenRequired: true });

  response = await runApi(onRequest, env, "/api/admin/setup", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": "192.0.2.20" },
    body: JSON.stringify({ token: "b".repeat(64), password })
  });
  assert.equal(response.status, 403);

  response = await runApi(onRequest, env, "/api/admin/setup", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": "192.0.2.20" },
    body: JSON.stringify({ token: setupCode, password })
  });
  assert.equal(response.status, 200);
  const setupResult = await readJson(response);
  assert.ok(setupResult.adminToken);

  const passwordRow = await env.DB.prepare(
    "SELECT value FROM settings WHERE key = 'adminPasswordHash'"
  ).first();
  assert.match(passwordRow.value, /^10000\$/);
  assert.equal(passwordRow.value.includes(password), false);
  assert.equal(await env.DB.prepare(
    "SELECT value FROM settings WHERE key = 'admin_setup_token'"
  ).first(), null);
  response = await runApi(onRequest, env, "/api/admin/setup/status");
  assert.deepEqual(await readJson(response), { available: false, tokenRequired: false });

  response = await runApi(onRequest, env, "/api/admin/login", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": "192.0.2.20" },
    body: JSON.stringify({ password: "wrong-password" })
  });
  assert.equal(response.status, 401);

  response = await runApi(onRequest, env, "/api/admin/login", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": "192.0.2.20" },
    body: JSON.stringify({ password })
  });
  assert.equal(response.status, 200);

  response = await runApi(onRequest, env, "/api/admin/setup", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": "192.0.2.20" },
    body: JSON.stringify({ token: setupCode, password: "another-safe-password-2026" })
  });
  assert.equal(response.status, 409);
});

test("first-run admin setup fails closed until a one-time token is configured", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1() };
  const setupCode = "d".repeat(64);
  const password = "bootstrap-password-2026";

  let response = await runApi(onRequest, env, "/api/admin/setup/status");
  assert.deepEqual(await readJson(response), { available: true, tokenRequired: true });

  response = await runApi(onRequest, env, "/api/admin/setup", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": "192.0.2.40" },
    body: JSON.stringify({ password })
  });
  assert.equal(response.status, 503);

  env.ADMIN_SETUP_TOKEN = setupCode;
  response = await runApi(onRequest, env, "/api/admin/setup", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": "192.0.2.40" },
    body: JSON.stringify({ token: setupCode, password })
  });
  assert.equal(response.status, 200);
  assert.ok((await readJson(response)).adminToken);

  // Once configured, setup must be locked (409), and login with the new password works.
  response = await runApi(onRequest, env, "/api/admin/setup", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": "192.0.2.40" },
    body: JSON.stringify({ password: "another-bootstrap-password-2026" })
  });
  assert.equal(response.status, 409);

  response = await runApi(onRequest, env, "/api/admin/setup/status");
  assert.deepEqual(await readJson(response), { available: false, tokenRequired: false });

  response = await runApi(onRequest, env, "/api/admin/login", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": "192.0.2.40" },
    body: JSON.stringify({ password })
  });
  assert.equal(response.status, 200);
});

test("env ADMIN_SETUP_TOKEN is accepted as the one-time setup code", async () => {
  const { onRequest } = await import(workerUrl);
  const setupCode = "c".repeat(64);
  const env = { DB: new TestD1(), ADMIN_SETUP_TOKEN: setupCode };
  const password = "env-token-password-2026";

  let response = await runApi(onRequest, env, "/api/admin/setup/status");
  assert.deepEqual(await readJson(response), { available: true, tokenRequired: true });

  response = await runApi(onRequest, env, "/api/admin/setup", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": "192.0.2.50" },
    body: JSON.stringify({ password })
  });
  assert.equal(response.status, 403);

  response = await runApi(onRequest, env, "/api/admin/setup", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": "192.0.2.50" },
    body: JSON.stringify({ token: setupCode, password })
  });
  assert.equal(response.status, 200);
});

test("ADMIN_PASSWORD takes priority over a stale stored password hash", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1(), ADMIN_PASSWORD: "env-secret-password" };
  // Simulate a hash left in the database by an earlier one-time setup.
  const staleHash = `210000$${"ab".repeat(16)}$${"cd".repeat(32)}`;
  await env.DB.prepare("INSERT INTO settings(key, value) VALUES('adminPasswordHash', ?)")
    .bind(staleHash).run();

  let response = await runApi(onRequest, env, "/api/admin/login", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": "192.0.2.30" },
    body: JSON.stringify({ password: "env-secret-password" })
  });
  assert.equal(response.status, 200);
  const { adminToken } = await readJson(response);
  assert.ok(adminToken);

  response = await runApi(onRequest, env, "/api/admin/login", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": "192.0.2.30" },
    body: JSON.stringify({ password: "some-other-password" })
  });
  assert.equal(response.status, 401);

  response = await runApi(onRequest, env, "/api/admin/password", {
    method: "PUT",
    headers: { authorization: `Bearer ${adminToken}`, "content-type": "application/json" },
    body: JSON.stringify({
      oldPassword: env.ADMIN_PASSWORD,
      newPassword: "replacement-secret-password"
    })
  });
  assert.equal(response.status, 409);
  assert.match((await readJson(response)).error, /ADMIN_PASSWORD Secret/);
});

test("no default admin password works when nothing is configured", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1() };

  const response = await runApi(onRequest, env, "/api/admin/login", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": "192.0.2.60" },
    body: JSON.stringify({ password: "XXXX" })
  });
  assert.equal(response.status, 401);
  assert.deepEqual(
    await readJson(await runApi(onRequest, env, "/api/admin/setup/status")),
    { available: true, tokenRequired: true }
  );
});

test("admin can change the password via PUT /api/admin/password", async () => {
  const { onRequest } = await import(workerUrl);
  const setupCode = "e".repeat(64);
  const env = { DB: new TestD1(), ADMIN_SETUP_TOKEN: setupCode };
  const oldPassword = "initial-safe-password-2026";
  const newPassword = "my-new-strong-password-2026";

  let response = await runApi(onRequest, env, "/api/admin/setup", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": "192.0.2.70" },
    body: JSON.stringify({ token: setupCode, password: oldPassword })
  });
  assert.equal(response.status, 200);
  const { adminToken } = await readJson(response);
  const adminHeaders = { authorization: `Bearer ${adminToken}`, "content-type": "application/json" };

  // Wrong old password must be rejected.
  response = await runApi(onRequest, env, "/api/admin/password", {
    method: "PUT",
    headers: adminHeaders,
    body: JSON.stringify({ oldPassword: "wrong", newPassword })
  });
  assert.equal(response.status, 401);

  // New password too short must be rejected.
  response = await runApi(onRequest, env, "/api/admin/password", {
    method: "PUT",
    headers: adminHeaders,
    body: JSON.stringify({ oldPassword, newPassword: "short" })
  });
  assert.equal(response.status, 400);

  // Successful change.
  response = await runApi(onRequest, env, "/api/admin/password", {
    method: "PUT",
    headers: adminHeaders,
    body: JSON.stringify({ oldPassword, newPassword })
  });
  assert.equal(response.status, 200);

  // The old password no longer works.
  response = await runApi(onRequest, env, "/api/admin/login", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": "192.0.2.70" },
    body: JSON.stringify({ password: oldPassword })
  });
  assert.equal(response.status, 401);

  // New password works.
  response = await runApi(onRequest, env, "/api/admin/login", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": "192.0.2.70" },
    body: JSON.stringify({ password: newPassword })
  });
  assert.equal(response.status, 200);
});

test("deleting an entry preserves the owner's device token in the audit log", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1(), ADMIN_PASSWORD: "delete-preserve-password" };

  const tokenA = (await readJson(await runApi(onRequest, env, "/api/device", {
    method: "POST"
  }))).deviceToken;

  let response = await runApi(onRequest, env, "/api/signup", {
    method: "POST",
    headers: { "content-type": "application/json", "x-device-token": tokenA },
    body: JSON.stringify({ clanId: "xiyang", name: "Preserve Me", role: "main", th: "19本" })
  });
  assert.equal(response.status, 200);
  const entryId = (await readJson(response)).entryId;

  response = await runApi(onRequest, env, "/api/admin/login", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": "192.0.2.80" },
    body: JSON.stringify({ password: "delete-preserve-password" })
  });
  assert.equal(response.status, 200);
  const adminHeaders = { authorization: `Bearer ${(await readJson(response)).adminToken}` };

  // Admin removes the signup; the entry is gone but its device token must survive in logs.
  response = await runApi(onRequest, env, `/api/entries/${entryId}`, {
    method: "DELETE",
    headers: adminHeaders
  });
  assert.equal(response.status, 200);

  response = await runApi(onRequest, env, "/api/state");
  const state = await readJson(response);
  assert.equal(state.clans.find(clan => clan.id === "xiyang")
    .players.some(entry => entry.id === entryId), false);

  response = await runApi(onRequest, env, "/api/logs", { headers: adminHeaders });
  const logs = (await readJson(response)).logs;
  const removal = logs.find(log => log.type === "REMOVE" && log.token === tokenA);
  assert.ok(removal, "REMOVE log should retain the owner's device token");
  assert.ok(removal.details.includes("Preserve Me"));
});

test("only service-issued or previously bound device tokens can sign up", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1() };

  // 格式非法的令牌（非 #U- 开头或含非法字符）必须被拒绝。
  let response = await runApi(onRequest, env, "/api/signup", {
    method: "POST",
    headers: { "content-type": "application/json", "x-device-token": "not-a-token" },
    body: JSON.stringify({ clanId: "xiyang", name: "Bad", role: "main", th: "19本" })
  });
  assert.equal(response.status, 400);

  // 格式正确但未签发、也未绑定历史报名的令牌仍必须被拒绝。
  response = await runApi(onRequest, env, "/api/signup", {
    method: "POST",
    headers: { "content-type": "application/json", "x-device-token": "#U-DEADBEEF" },
    body: JSON.stringify({ clanId: "xiyang", name: "AutoRegistered", role: "sub", th: "" })
  });
  assert.equal(response.status, 403);
  assert.equal(env.DB.prepare("SELECT token FROM device_tokens WHERE token = ?")
    .bind("#U-DEADBEEF").first(), null);

  // Migration-era tokens already attached to an entry remain valid.
  env.DB.prepare(
    "INSERT INTO entries(id, clan_id, role, name, owner_token, created_at) VALUES(?, ?, ?, ?, ?, ?)"
  ).bind("legacy-token-entry", "xiyang", "sub", "Legacy", "#U-LEGACY01", Date.now()).run();
  response = await runApi(onRequest, env, "/api/signup", {
    method: "POST",
    headers: { "content-type": "application/json", "x-device-token": "#U-LEGACY01" },
    body: JSON.stringify({ clanId: "xiyang", name: "Legacy child", role: "sub", th: "" })
  });
  assert.equal(response.status, 200);

  // 服务端签发的令牌可以正常报名。
  const token = (await readJson(await runApi(onRequest, env, "/api/device", {
    method: "POST"
  }))).deviceToken;
  response = await runApi(onRequest, env, "/api/signup", {
    method: "POST",
    headers: { "content-type": "application/json", "x-device-token": token },
    body: JSON.stringify({ clanId: "xiyang", name: "Legit", role: "main", th: "19本" })
  });
  assert.equal(response.status, 200);
});

test("signup is IP rate limited to block spamming", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1() };
  const token = (await readJson(await runApi(onRequest, env, "/api/device", {
    method: "POST"
  }))).deviceToken;
  const signup = () => runApi(onRequest, env, "/api/signup", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "cf-connecting-ip": "203.0.113.7",
      "x-device-token": token
    },
    body: JSON.stringify({ clanId: "bingjingling", name: "Rate", role: "sub", th: "" })
  });

  let last;
  for (let i = 0; i < 30; i += 1) last = await signup();
  assert.equal(last.status, 200, "前 30 次应放行");
  assert.equal((await signup()).status, 429, "第 31 次应被限速");
});

test("admin can view storage usage and set the server quota", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1(), ADMIN_PASSWORD: "storage-password-2026" };

  let response = await runApi(onRequest, env, "/api/admin/storage");
  assert.equal(response.status, 403);

  const login = await runApi(onRequest, env, "/api/admin/login", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.9" },
    body: JSON.stringify({ password: "storage-password-2026" })
  });
  const adminHeaders = { authorization: `Bearer ${(await readJson(login)).adminToken}` };

  response = await runApi(onRequest, env, "/api/admin/storage", { headers: adminHeaders });
  assert.equal(response.status, 200);
  let stats = await readJson(response);
  assert.equal(stats.limitBytes, 500 * 1024 * 1024);
  assert.ok(stats.usedBytes > 0);
  assert.equal(stats.protectDays, 90);
  assert.equal(stats.counts.entries, 44);
  assert.ok(Array.isArray(stats.alerts));
  // 容量检测应覆盖「全部数据表」：逐表明细齐全，且条数正确。
  assert.ok(stats.tables, "应返回逐表明细");
  const tableKeys = Object.keys(stats.tables);
  for (const key of ["entries", "logs", "archives", "devices", "sessions", "loginAttempts", "rateLimits", "clans", "settings"]) {
    assert.ok(tableKeys.includes(key), `明细应包含 ${key}`);
    assert.ok(Number.isFinite(stats.tables[key].bytes), `${key} 应有字节估算`);
  }
  assert.equal(stats.tables.entries.count, 44);
  assert.equal(stats.tables.clans.count, 7);

  response = await runApi(onRequest, env, "/api/admin/storage", {
    method: "PUT",
    headers: { ...adminHeaders, "content-type": "application/json" },
    body: JSON.stringify({ limitMB: 10 })
  });
  assert.equal(response.status, 200);
  stats = await readJson(await runApi(onRequest, env, "/api/admin/storage", { headers: adminHeaders }));
  assert.equal(stats.limitBytes, 10 * 1024 * 1024);
});

test("capacity pruning deletes only records older than 3 months", async () => {
  const { onRequest } = await import(workerUrl);
  const env = {
    DB: new TestD1(),
    ADMIN_PASSWORD: "prune-password-2026",
    STORAGE_LIMIT_BYTES: String(80 * 1024)
  };
  // 塞入一批「3 个月前」的旧记录，把用量推到 50% 阈值以上。
  const old = Date.now() - 120 * 24 * 60 * 60 * 1000;
  const statements = [];
  for (let i = 0; i < 300; i += 1) {
    statements.push(env.DB.prepare(
      "INSERT INTO entries(id, clan_id, role, name, owner_token, created_at) " +
        "VALUES(?, 'xiyang', 'sub', ?, '#U-OLD', ?)"
    ).bind(`old_${i}`, `旧记录${i}`, old));
  }
  await env.DB.batch(statements);
  // 再放一条 3 个月内的新记录，它必须被永远保留。
  await env.DB.prepare(
    "INSERT INTO entries(id, clan_id, role, name, owner_token, created_at) " +
      "VALUES('new_keep', 'xiyang', 'sub', '保留', '#U-NEW', ?)"
  ).bind(Date.now()).run();

  const login = await runApi(onRequest, env, "/api/admin/login", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.11" },
    body: JSON.stringify({ password: "prune-password-2026" })
  });
  const adminHeaders = { authorization: `Bearer ${(await readJson(login)).adminToken}` };

  const response = await runApi(onRequest, env, "/api/admin/storage/prune", {
    method: "POST",
    headers: adminHeaders
  });
  assert.equal(response.status, 200);
  const { report } = await readJson(response);
  assert.equal(report.triggered, true);
  assert.ok(report.deletedEntries > 0, "应删除超期的最旧记录");
  assert.ok(
    report.oldestDeletedAt < Date.now() - 90 * 24 * 60 * 60 * 1000,
    "删除的都应早于 3 个月保护期"
  );

  const kept = await env.DB.prepare("SELECT COUNT(*) AS n FROM entries WHERE id = 'new_keep'").first();
  assert.equal(kept.n, 1, "3 个月内的新记录必须保留");

  const tooRecent = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM entries WHERE created_at >= ?"
  ).bind(Date.now() - 90 * 24 * 60 * 60 * 1000).first();
  assert.equal(tooRecent.n, 45, "保护期内的记录不应被删（44 条预置 + 1 条新记录）");
});

test("admin can batch import WeChat signups in the fixed format", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1(), ADMIN_PASSWORD: "import-password-2026" };

  // 未登录必须被拒绝。
  let response = await runApi(onRequest, env, "/api/admin/import", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text: "火焰部落 | 张三" })
  });
  assert.equal(response.status, 403);

  const login = await readJson(await runApi(onRequest, env, "/api/admin/login", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.30" },
    body: JSON.stringify({ password: env.ADMIN_PASSWORD })
  }));
  const adminHeaders = {
    authorization: `Bearer ${login.adminToken}`,
    "content-type": "application/json"
  };

  // 错误方法应被拒绝。
  response = await runApi(onRequest, env, "/api/admin/import", { headers: adminHeaders });
  assert.equal(response.status, 405);

  // 混合格式：半角/全角分隔符、带本数与角色、未知部落、省略本数与角色。
  response = await runApi(onRequest, env, "/api/admin/import", {
    method: "POST",
    headers: adminHeaders,
    body: JSON.stringify({
      text: [
        "火焰部落 | 张三 | 19本 | 正选",
        "飘雪城｜李四｜18本｜替补",
        "不存在的部落 | 王五",
        "雪精灵 | 赵六"
      ].join("\n")
    })
  });
  assert.equal(response.status, 200);
  const result = await readJson(response);
  assert.equal(result.added, 3);
  assert.equal(result.skipped.length, 1);
  assert.equal(result.skipped[0].line, 3);
  assert.match(result.skipped[0].reason, /部落/);

  // 指定默认部落 + 默认角色时，行首可省略部落名。
  response = await runApi(onRequest, env, "/api/admin/import", {
    method: "POST",
    headers: adminHeaders,
    body: JSON.stringify({ clanId: "huoyan", role: "sub", text: "钱七 | 16本\n孙八" })
  });
  assert.equal(response.status, 200);
  assert.equal((await readJson(response)).added, 2);

  const state = await readJson(await runApi(onRequest, env, "/api/state?full=1", {
    headers: adminHeaders
  }));
  const huoyan = state.clans.find(clan => clan.id === "huoyan");
  const piaoxue = state.clans.find(clan => clan.id === "piaoxue");
  const xuejingling = state.clans.find(clan => clan.id === "xuejingling");
  const zhang = huoyan.players.find(entry => entry.text === "张三 19本");
  assert.ok(zhang, "带本数的正选应被写入对应部落");
  assert.equal(zhang.ownerToken, "#SYS_PRESET");
  assert.ok(piaoxue.subs.some(entry => entry.text === "李四 18本"));
  assert.ok(xuejingling.players.some(entry => entry.text === "赵六"));
  assert.ok(huoyan.subs.some(entry => entry.text === "钱七 16本"));
  assert.ok(huoyan.subs.some(entry => entry.text === "孙八"));

  // 正选满员时自动改为替补，并回报被改的条目（替补仍有空位则不跳过）。
  const fill = [];
  for (let index = 0; index < 20; index += 1) {
    fill.push({ clanId: "xiyang", role: "main", text: `溢出${index}` });
  }
  response = await runApi(onRequest, env, "/api/admin/import", {
    method: "POST",
    headers: adminHeaders,
    body: JSON.stringify({ text: fill.map(line => line.clanId + " | " + line.text + " | main").join("\n") })
  });
  assert.equal(response.status, 200);
  const overflow = await readJson(response);
  assert.ok(overflow.added > 0);
  assert.ok(Array.isArray(overflow.demoted) && overflow.demoted.length > 0, "正选满员应自动转为替补");
  assert.ok(overflow.demoted.every(item => item.clan === "夕阳之秋 (晋级组)"));
  assert.equal(overflow.skipped.length, 0, "替补仍有空位时不应跳过任何条目");

  // 替补也满时，剩余条目才会被跳过并给出原因。
  const fill2 = [];
  for (let index = 0; index < 20; index += 1) {
    fill2.push(`xiyang | 溢出二${index} | main`);
  }
  response = await runApi(onRequest, env, "/api/admin/import", {
    method: "POST",
    headers: adminHeaders,
    body: JSON.stringify({ text: fill2.join("\n") })
  });
  assert.equal(response.status, 200);
  const overflow2 = await readJson(response);
  assert.equal(overflow2.demoted.length, 12, "替补剩余 12 个空位应被自动转替补填满");
  assert.equal(overflow2.skipped.length, 8);
  assert.ok(overflow2.skipped.every(item => item.reason === "正选与替补均已满"));
});

test("admin can import a WeChat relay (接龙) paste directly", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1(), ADMIN_PASSWORD: "relay-password-2026" };

  const login = await readJson(await runApi(onRequest, env, "/api/admin/login", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.40" },
    body: JSON.stringify({ password: env.ADMIN_PASSWORD })
  }));
  const adminHeaders = {
    authorization: `Bearer ${login.adminToken}`,
    "content-type": "application/json"
  };

  // 同部落接龙：选了默认部落，接龙里只有序号 + 昵称 + 本数。
  const relay = [
    "#接龙",
    "火焰部落 联赛报名（正选）",
    "1. 张三 19本",
    "2. 李四 18本 替补",
    "3、王五",
    "4. Peace & Love 17本",
    "5. 雪精灵 | 周八 | 18本 | 替补",
    "6. 雪 | 18本"
  ].join("\n");
  let response = await runApi(onRequest, env, "/api/admin/import", {
    method: "POST",
    headers: adminHeaders,
    body: JSON.stringify({ clanId: "huoyan", text: relay })
  });
  assert.equal(response.status, 200);
  const result = await readJson(response);
  assert.equal(result.added, 6, "标题行与 #接龙 应被忽略，六条报名全部写入");
  assert.equal(result.skipped.length, 0);

  const state = await readJson(await runApi(onRequest, env, "/api/state?full=1", {
    headers: adminHeaders
  }));
  const huoyan = state.clans.find(clan => clan.id === "huoyan");
  assert.ok(huoyan.players.some(entry => entry.text === "张三 19本"));
  assert.ok(huoyan.players.some(entry => entry.text === "王五"), "无本数的接龙条目也应写入");
  assert.ok(huoyan.players.some(entry => entry.text === "Peace & Love 17本"), "含空格的昵称应完整保留");
  assert.ok(huoyan.subs.some(entry => entry.text === "李四 18本"), "接龙里标注的替补应进入替补席");
  assert.ok(huoyan.players.some(entry => entry.text === "雪 18本"), "默认部落下的昵称不能因包含部落名片段而误分流");
  assert.ok(state.clans.find(clan => clan.id === "xuejingling").subs.some(entry => entry.text === "周八 18本"), "明确写出的部落应覆盖默认部落");

  // 全部落标签与要求作为说明行展示，但不能被误识别成报名或默认部落。
  const crossRelay = [
    "#接龙",
    "多部落联赛报名接龙",
    "全部可报名部落（名称 | 标签 | 要求）：",
    "- 夕阳之秋 (晋级组) | #2PRCUGGJJ | 要求：至少传奇2段位",
    "- 雪精灵 | #2GPUCRVR2 | 要求：19本、18本",
    "接龙格式：部落全名 | 游戏昵称 | 本数 | 正选/替补",
    "1. 夕阳之秋 (晋级组) | 赵六 | 16本 | 正选",
    "2. 雪精灵 | 孙七 | 15本及以下 | 替补"
  ].join("\n");
  response = await runApi(onRequest, env, "/api/admin/import", {
    method: "POST",
    headers: adminHeaders,
    body: JSON.stringify({ text: crossRelay })
  });
  assert.equal(response.status, 200);
  assert.equal((await readJson(response)).added, 2);

  const state2 = await readJson(await runApi(onRequest, env, "/api/state?full=1", {
    headers: adminHeaders
  }));
  assert.ok(state2.clans.find(clan => clan.id === "xiyang").players.some(entry => entry.text === "赵六 16本"));
  assert.ok(state2.clans.find(clan => clan.id === "xuejingling").subs.some(entry => entry.text === "孙七 15本及以下"));
});

test("import auto-demotes overflow main signups to substitutes and reports each change", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1(), ADMIN_PASSWORD: "demote-password-2026" };

  const login = await readJson(await runApi(onRequest, env, "/api/admin/login", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.60" },
    body: JSON.stringify({ password: env.ADMIN_PASSWORD })
  }));
  const adminHeaders = {
    authorization: `Bearer ${login.adminToken}`,
    "content-type": "application/json"
  };

  // 夕阳之秋正选上限 15、种子已有 13 人：再导入 5 条正选 → 2 条入正选、3 条自动转替补。
  const response = await runApi(onRequest, env, "/api/admin/import", {
    method: "POST",
    headers: adminHeaders,
    body: JSON.stringify({
      text: [
        "xiyang | 甲 | 19本 | 正选",
        "xiyang | 乙 | 19本 | 正选",
        "xiyang | 丙 | 19本 | 正选",
        "xiyang | 丁 | 19本 | 正选",
        "xiyang | 戊 | 19本 | 正选"
      ].join("\n")
    })
  });
  assert.equal(response.status, 200);
  const result = await readJson(response);
  assert.equal(result.added, 5, "五条都应成功写入（含自动转替补）");
  assert.equal(result.skipped.length, 0);
  assert.equal(result.demoted.length, 3, "超出正选上限的 3 条应自动转为替补");
  assert.ok(result.demoted.every(item => item.clan === "夕阳之秋 (晋级组)"));
  assert.deepEqual(
    result.demoted.map(item => item.name).sort(),
    ["丙 19本", "丁 19本", "戊 19本"].sort(),
    "应准确回报被自动转替补的条目"
  );

  const state = await readJson(await runApi(onRequest, env, "/api/state?full=1", {
    headers: adminHeaders
  }));
  const xiyang = state.clans.find(clan => clan.id === "xiyang");
  assert.equal(xiyang.players.length, 15, "正选应恰好填满到上限 15");
  assert.ok(xiyang.players.some(entry => entry.text === "甲 19本"));
  assert.ok(xiyang.players.some(entry => entry.text === "乙 19本"));
  assert.ok(xiyang.subs.some(entry => entry.text === "丙 19本"));
  assert.ok(xiyang.subs.some(entry => entry.text === "丁 19本"));
  assert.ok(xiyang.subs.some(entry => entry.text === "戊 19本"));
});

test("admin can customize the global font and it is exposed in state meta", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1(), ADMIN_PASSWORD: "font-password-2026" };
  const login = await readJson(await runApi(onRequest, env, "/api/admin/login", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": "198.51.100.10" },
    body: JSON.stringify({ password: env.ADMIN_PASSWORD })
  }));
  const adminHeaders = { authorization: `Bearer ${login.adminToken}`, "content-type": "application/json" };

  // 非管理员不能改字体。
  let response = await runApi(onRequest, env, "/api/settings", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ fontScale: "1.1" })
  });
  assert.equal(response.status, 403);

  // 只更新字体：标题保持不变（部分更新）。
  response = await runApi(onRequest, env, "/api/settings", {
    method: "PUT",
    headers: adminHeaders,
    body: JSON.stringify({ fontFamily: "KaiTi", fontScale: "1.25" })
  });
  assert.equal(response.status, 200);
  let state = await readJson(await runApi(onRequest, env, "/api/state?full=1", { headers: adminHeaders }));
  assert.equal(state.meta.fontFamily, "KaiTi");
  assert.equal(state.meta.fontScale, "1.25");
  assert.equal(state.meta.mainTitle, "COC 12月联赛统一报名", "仅更新字体时标题不应被覆盖");

  // 非法字号回落为默认 1，字体不受影响。
  await runApi(onRequest, env, "/api/settings", {
    method: "PUT",
    headers: adminHeaders,
    body: JSON.stringify({ fontScale: "9" })
  });
  state = await readJson(await runApi(onRequest, env, "/api/state?full=1", { headers: adminHeaders }));
  assert.equal(state.meta.fontScale, "1");
  assert.equal(state.meta.fontFamily, "KaiTi");

  // 空请求体没有任何可更新字段 → 400。
  response = await runApi(onRequest, env, "/api/settings", {
    method: "PUT",
    headers: adminHeaders,
    body: JSON.stringify({})
  });
  assert.equal(response.status, 400);
});

test("admin can override site-wide texts and they are exposed in state meta", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1(), ADMIN_PASSWORD: "texts-password-2026" };
  const login = await readJson(await runApi(onRequest, env, "/api/admin/login", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": "198.51.100.30" },
    body: JSON.stringify({ password: env.ADMIN_PASSWORD })
  }));
  const adminHeaders = { authorization: `Bearer ${login.adminToken}`, "content-type": "application/json" };

  // 非管理员不能改文案。
  let response = await runApi(onRequest, env, "/api/settings", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ texts: { "footer.button": "破解" } })
  });
  assert.equal(response.status, 403);

  response = await runApi(onRequest, env, "/api/settings", {
    method: "PUT",
    headers: adminHeaders,
    body: JSON.stringify({ texts: { "footer.button": "下载手册", "empty.key": "" } })
  });
  assert.equal(response.status, 200);

  let state = await readJson(await runApi(onRequest, env, "/api/state?full=1", { headers: adminHeaders }));
  assert.equal(state.meta.texts["footer.button"], "下载手册");
  assert.equal(Object.hasOwn(state.meta.texts, "empty.key"), false, "空文案不应写入");

  // 单条长度超限应被截断为 500 字；整包替换会清掉未随本次提交的旧键。
  response = await runApi(onRequest, env, "/api/settings", {
    method: "PUT",
    headers: adminHeaders,
    body: JSON.stringify({ texts: { "long.key": "长".repeat(600) } })
  });
  assert.equal(response.status, 200);
  state = await readJson(await runApi(onRequest, env, "/api/state?full=1", { headers: adminHeaders }));
  assert.equal(state.meta.texts["long.key"].length, 500);
  assert.equal(Object.hasOwn(state.meta.texts, "footer.button"), false);
});

test("admin can add and delete custom clans with an unlimited main capacity", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1(), ADMIN_PASSWORD: "clan-password-2026" };
  const login = await readJson(await runApi(onRequest, env, "/api/admin/login", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": "198.51.100.20" },
    body: JSON.stringify({ password: env.ADMIN_PASSWORD })
  }));
  const adminHeaders = { authorization: `Bearer ${login.adminToken}`, "content-type": "application/json" };

  // 非管理员不能新增。
  let response = await runApi(onRequest, env, "/api/clans", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "X", tag: "#X", rank: "传奇", category: "传奇", capacity: 30, time: "12月", requirement: "x" })
  });
  assert.equal(response.status, 403);

  // 新增一个正选上限远超 50 的自定义部落。
  response = await runApi(onRequest, env, "/api/clans", {
    method: "POST",
    headers: adminHeaders,
    body: JSON.stringify({
      name: "自定义部落", tag: "#NEWTAG", rank: "传奇", category: "传奇",
      capacity: 5000, time: "12月1号", requirement: "自定义要求"
    })
  });
  assert.equal(response.status, 200);
  const { id } = await readJson(response);
  assert.ok(id);

  let state = await readJson(await runApi(onRequest, env, "/api/state?full=1", { headers: adminHeaders }));
  assert.equal(state.clans.length, 8);
  const created = state.clans.find(clan => clan.id === id);
  assert.equal(created.capacity, 5000, "正选上限不应再被限制为 50");

  // 验证人数不设上限：连续报名 35 人（旧实现 30 就会满），每次换一个 IP 避开写操作限速。
  const token = (await readJson(await runApi(onRequest, env, "/api/device", {
    method: "POST",
    headers: { "cf-connecting-ip": "198.51.100.99" }
  }))).deviceToken;
  for (let i = 0; i < 35; i += 1) {
    const signup = await runApi(onRequest, env, "/api/signup", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-device-token": token,
        "cf-connecting-ip": `198.51.100.${100 + i}`
      },
      body: JSON.stringify({ clanId: id, name: `自定义${i}`, role: "main", th: "" })
    });
    assert.equal(signup.status, 200, `第 ${i + 1} 个正选报名应成功`);
  }
  state = await readJson(await runApi(onRequest, env, "/api/state?full=1", { headers: adminHeaders }));
  assert.equal(state.clans.find(clan => clan.id === id).players.length, 35);

  // 删除该部落：连同其 35 条报名记录一并移除。
  response = await runApi(onRequest, env, `/api/clans/${id}`, { method: "DELETE", headers: adminHeaders });
  assert.equal(response.status, 200);
  assert.equal((await readJson(response)).removedEntries, 35);
  state = await readJson(await runApi(onRequest, env, "/api/state?full=1", { headers: adminHeaders }));
  assert.equal(state.clans.length, 7);
  assert.equal(state.clans.some(clan => clan.id === id), false);
});

test("login records capture admin logins and visitor access for admins", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1(), ADMIN_PASSWORD: "records-password-2026" };

  // 访客领取设备令牌，应被记录为 visitor。
  await runApi(onRequest, env, "/api/device", {
    method: "POST",
    headers: { "cf-connecting-ip": "203.0.113.90" }
  });

  // 一次登录失败 + 一次成功。
  await runApi(onRequest, env, "/api/admin/login", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.91" },
    body: JSON.stringify({ password: "wrong-password" })
  });
  const login = await readJson(await runApi(onRequest, env, "/api/admin/login", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.91" },
    body: JSON.stringify({ password: env.ADMIN_PASSWORD })
  }));
  const adminHeaders = { authorization: `Bearer ${login.adminToken}` };

  // 非管理员访问被拒。
  let response = await runApi(onRequest, env, "/api/admin/login-records");
  assert.equal(response.status, 403);

  response = await runApi(onRequest, env, "/api/admin/login-records", { headers: adminHeaders });
  assert.equal(response.status, 200);
  const data = await readJson(response);
  assert.ok(data.summary.adminSuccess >= 1);
  assert.ok(data.summary.adminFailed >= 1);
  assert.ok(data.summary.visitorTotal >= 1);
  assert.ok(data.records.some(rec => rec.kind === "admin" && rec.success === true));
  assert.ok(data.records.some(rec => rec.kind === "admin" && rec.success === false));
  assert.ok(data.records.some(rec => rec.kind === "visitor" && rec.success === true));
  assert.ok(data.records.every(rec => typeof rec.time === "string" && rec.time.length > 0));
});

test("/api/visit records every visit and binds the visitor's device token", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1(), ADMIN_PASSWORD: "visit-password-2026" };

  // 领取设备令牌。
  const token = (await readJson(await runApi(onRequest, env, "/api/device", {
    method: "POST",
    headers: { "cf-connecting-ip": "203.0.113.210" }
  }))).deviceToken;

  // 同一设备令牌连续访问两次：每次都应有记录（修复前只在首次领取令牌时记录）。
  for (let i = 0; i < 2; i += 1) {
    const response = await runApi(onRequest, env, "/api/visit", {
      method: "POST",
      headers: { "x-device-token": token, "cf-connecting-ip": "203.0.113.210" }
    });
    assert.equal(response.status, 200);
    assert.equal((await readJson(response)).ok, true);
  }

  const login = await readJson(await runApi(onRequest, env, "/api/admin/login", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.211" },
    body: JSON.stringify({ password: env.ADMIN_PASSWORD })
  }));
  const data = await readJson(await runApi(onRequest, env, "/api/admin/login-records", {
    headers: { authorization: `Bearer ${login.adminToken}` }
  }));

  // 领取令牌 1 次 + 访问 2 次 = 至少 3 条带该设备令牌的访客记录。
  const visits = data.records.filter(rec => rec.kind === "visitor" && rec.token === token);
  assert.ok(visits.length >= 3, "每次访问都应留下记录并带上设备令牌");
  assert.ok(data.summary.uniqueDevices >= 1, "汇总应统计独立设备数");
});

test("Worker self-creates login_records when the 0004 migration was not run", async () => {
  const { onRequest } = await import(workerUrl);
  // 只跑 0001~0003，模拟线上漏执行 0004 的数据库；Worker 应自动补建 login_records。
  const env = { DB: new TestD1(["0004_login_records.sql"]), ADMIN_PASSWORD: "selfheal-password-2026" };

  const token = (await readJson(await runApi(onRequest, env, "/api/device", {
    method: "POST",
    headers: { "cf-connecting-ip": "203.0.113.220" }
  }))).deviceToken;
  assert.ok(token);

  const login = await readJson(await runApi(onRequest, env, "/api/admin/login", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.221" },
    body: JSON.stringify({ password: env.ADMIN_PASSWORD })
  }));
  const data = await readJson(await runApi(onRequest, env, "/api/admin/login-records", {
    headers: { authorization: `Bearer ${login.adminToken}` }
  }));

  assert.ok(data.summary.adminSuccess >= 1, "自动补建的表应记录管理员登录");
  assert.ok(data.summary.visitorTotal >= 1, "自动补建的表应记录访客访问");
  assert.ok(data.records.some(rec => rec.token === token), "登入记录应带设备令牌");
});

// ===== 自定义页面（主界面之外可无限新增页面，每页可设公开 / 仅管理员）=====

async function adminHeadersFor(onRequest, env, password = env.ADMIN_PASSWORD) {
  const login = await readJson(await runApi(onRequest, env, "/api/admin/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ password })
  }));
  return { authorization: `Bearer ${login.adminToken}`, "content-type": "application/json" };
}

test("custom pages: admin manages pages and visitors only see public ones", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1(), ADMIN_PASSWORD: "pages-admin-password" };
  const device = (await readJson(await runApi(onRequest, env, "/api/device", {
    method: "POST"
  }))).deviceToken;
  const guestHeaders = { "content-type": "application/json", "x-device-token": device };

  // 未登录访客看不到任何页面，也不能新建页面。
  let response = await runApi(onRequest, env, "/api/pages");
  assert.equal(response.status, 200);
  assert.deepEqual((await readJson(response)).pages, []);
  response = await runApi(onRequest, env, "/api/pages", {
    method: "POST",
    headers: guestHeaders,
    body: JSON.stringify({ title: "游客尝试", access: "public" })
  });
  assert.equal(response.status, 403);

  const adminHeaders = await adminHeadersFor(onRequest, env);

  // 创建公开页（带填报表字段）。
  response = await runApi(onRequest, env, "/api/pages", {
    method: "POST",
    headers: adminHeaders,
    body: JSON.stringify({
      title: "联赛报名登记",
      icon: "fa-file-signature",
      access: "public",
      content: "欢迎外部玩家报名",
      formEnabled: true,
      submitAccess: "public",
      fields: [
        { label: "昵称", type: "text" },
        { label: "段位", type: "select", options: ["冠军", "大师"] },
        { label: "大本等级", type: "number" }
      ]
    })
  });
  assert.equal(response.status, 200);
  const publicPageId = (await readJson(response)).id;
  assert.match(publicPageId, /^page_/);

  // 创建仅管理员页。
  response = await runApi(onRequest, env, "/api/pages", {
    method: "POST",
    headers: adminHeaders,
    body: JSON.stringify({ title: "内部记录", access: "admin" })
  });
  assert.equal(response.status, 200);
  const adminPageId = (await readJson(response)).id;

  // 空标题被拒绝。
  response = await runApi(onRequest, env, "/api/pages", {
    method: "POST",
    headers: adminHeaders,
    body: JSON.stringify({ title: "   " })
  });
  assert.equal(response.status, 400);

  // 访客只看得到公开页，且能看到字段定义。
  const guestPages = (await readJson(await runApi(onRequest, env, "/api/pages", {
    headers: guestHeaders
  }))).pages;
  assert.equal(guestPages.length, 1);
  assert.equal(guestPages[0].id, publicPageId);
  assert.equal(guestPages[0].fields.length, 3);
  assert.equal(guestPages[0].fields[1].type, "select");
  assert.deepEqual(guestPages[0].fields[1].options, ["冠军", "大师"]);
  assert.equal(guestPages[0].canSubmit, true);

  // 管理员看得到全部页面。
  const adminPages = (await readJson(await runApi(onRequest, env, "/api/pages", {
    headers: adminHeaders
  }))).pages;
  assert.equal(adminPages.length, 2);
  const adminPage = adminPages.find(page => page.id === adminPageId);
  assert.equal(adminPage.access, "admin");
  assert.equal(adminPage.canSubmit, false, "未开启填报表的页面不可提交");

  // 访客不能编辑或删除页面。
  assert.equal((await runApi(onRequest, env, `/api/pages/${publicPageId}`, {
    method: "PUT", headers: guestHeaders, body: JSON.stringify({ title: "篡改" })
  })).status, 403);
  assert.equal((await runApi(onRequest, env, `/api/pages/${publicPageId}`, {
    method: "DELETE", headers: guestHeaders
  })).status, 403);

  // 管理员把公开页改为仅管理员后，访客不再可见。
  response = await runApi(onRequest, env, `/api/pages/${publicPageId}`, {
    method: "PUT",
    headers: adminHeaders,
    body: JSON.stringify({ access: "admin" })
  });
  assert.equal(response.status, 200);
  assert.equal((await readJson(await runApi(onRequest, env, "/api/pages", {
    headers: guestHeaders
  }))).pages.length, 0, "改为仅管理员后访客不可见");
  // 管理员改回公开，标题保留。
  await runApi(onRequest, env, `/api/pages/${publicPageId}`, {
    method: "PUT", headers: adminHeaders, body: JSON.stringify({ access: "public" })
  });
  const restored = (await readJson(await runApi(onRequest, env, "/api/pages", {
    headers: adminHeaders
  }))).pages.find(page => page.id === publicPageId);
  assert.equal(restored.title, "联赛报名登记");

  // 管理员删除页面。
  response = await runApi(onRequest, env, `/api/pages/${adminPageId}`, {
    method: "DELETE", headers: adminHeaders
  });
  assert.equal(response.status, 200);
  assert.equal((await readJson(await runApi(onRequest, env, "/api/pages", {
    headers: adminHeaders
  }))).pages.length, 1);
});

test("page form items honor submit access, device ownership and validation", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1(), ADMIN_PASSWORD: "pages-items-password" };
  const adminHeaders = await adminHeadersFor(onRequest, env);

  const created = await readJson(await runApi(onRequest, env, "/api/pages", {
    method: "POST",
    headers: adminHeaders,
    body: JSON.stringify({
      title: "外部报名",
      access: "public",
      formEnabled: true,
      submitAccess: "public",
      fields: [
        { label: "昵称", type: "text" },
        { label: "段位", type: "select", options: ["冠军", "大师"] }
      ]
    })
  }));
  const pageId = created.id;

  const tokenA = (await readJson(await runApi(onRequest, env, "/api/device", {
    method: "POST"
  }))).deviceToken;
  const tokenB = (await readJson(await runApi(onRequest, env, "/api/device", {
    method: "POST"
  }))).deviceToken;

  // 访客填报：select 只能取选项内值，非法值被清空。
  let response = await runApi(onRequest, env, `/api/pages/${pageId}/items`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-device-token": tokenA },
    body: JSON.stringify({ data: { f0: "星尘", f1: "不存在的段位" } })
  });
  assert.equal(response.status, 200);
  const itemId = (await readJson(response)).id;
  assert.match(itemId, /^pi_/);

  // 全空的填报被拒绝。
  response = await runApi(onRequest, env, `/api/pages/${pageId}/items`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-device-token": tokenA },
    body: JSON.stringify({ data: { f0: "   " } })
  });
  assert.equal(response.status, 400);

  // 未登记的设备令牌不能填报。
  response = await runApi(onRequest, env, `/api/pages/${pageId}/items`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-device-token": "#U-DEADBEEF" },
    body: JSON.stringify({ data: { f0: "幽灵" } })
  });
  assert.equal(response.status, 403);

  // 访客 B 不能删除 A 的数据。
  assert.equal((await runApi(onRequest, env, `/api/pages/${pageId}/items/${itemId}`, {
    method: "DELETE", headers: { "x-device-token": tokenB }
  })).status, 403);

  // 访客端读取：select 非法值已被清空，本人可见归属，他人不可见。
  const selfView = (await readJson(await runApi(onRequest, env, "/api/pages", {
    headers: { "x-device-token": tokenA }
  }))).pages.find(page => page.id === pageId);
  assert.equal(selfView.items.length, 1);
  assert.equal(selfView.items[0].data.f1, "");
  assert.equal(selfView.items[0].mine, true);

  const otherView = (await readJson(await runApi(onRequest, env, "/api/pages", {
    headers: { "x-device-token": tokenB }
  }))).pages.find(page => page.id === pageId);
  assert.equal(Object.hasOwn(otherView.items[0], "ownerToken"), false);
  assert.equal(Object.hasOwn(otherView.items[0], "mine"), false);

  // 管理员可见全部并带归属。
  const adminView = (await readJson(await runApi(onRequest, env, "/api/pages", {
    headers: adminHeaders
  }))).pages.find(page => page.id === pageId);
  assert.equal(adminView.items[0].ownerToken, tokenA);

  // 本人可删除自己的数据。
  assert.equal((await runApi(onRequest, env, `/api/pages/${pageId}/items/${itemId}`, {
    method: "DELETE", headers: { "x-device-token": tokenA }
  })).status, 200);
  const afterDelete = (await readJson(await runApi(onRequest, env, "/api/pages", {
    headers: adminHeaders
  }))).pages.find(page => page.id === pageId);
  assert.equal(afterDelete.items.length, 0);
});

test("admin-only page rejects guest submissions and accepts admin entries", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1(), ADMIN_PASSWORD: "pages-admin-only-password" };
  const adminHeaders = await adminHeadersFor(onRequest, env);

  const created = await readJson(await runApi(onRequest, env, "/api/pages", {
    method: "POST",
    headers: adminHeaders,
    body: JSON.stringify({
      title: "游玩状态记录",
      access: "admin",
      formEnabled: true,
      fields: [{ label: "内容", type: "textarea" }]
    })
  }));
  const pageId = created.id;

  const token = (await readJson(await runApi(onRequest, env, "/api/device", {
    method: "POST"
  }))).deviceToken;

  // 仅管理员页：访客填报被拒。
  let response = await runApi(onRequest, env, `/api/pages/${pageId}/items`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-device-token": token },
    body: JSON.stringify({ data: { f0: "偷看" } })
  });
  assert.equal(response.status, 403);

  // 管理员可填报。
  response = await runApi(onRequest, env, `/api/pages/${pageId}/items`, {
    method: "POST",
    headers: adminHeaders,
    body: JSON.stringify({ data: { f0: "管理员记录：今日满星" } })
  });
  assert.equal(response.status, 200);

  // 仅管理员页对访客完全不可见。
  assert.equal((await readJson(await runApi(onRequest, env, "/api/pages", {
    headers: { "x-device-token": token }
  }))).pages.length, 0);
});

test("Worker self-creates custom page tables when the 0005 migration was not run", async () => {
  const { onRequest } = await import(workerUrl);
  // 只跑 0001~0004，模拟线上漏执行 0005；Worker 应自动补建 custom_pages / page_items。
  const env = { DB: new TestD1(["0005_custom_pages.sql", "0007_page_password_and_ban.sql", "0008_page_ranks.sql", "0009_page_th_options.sql", "0011_page_custom_font.sql", "0012_page_texts.sql", "0013_page_timezone_modules.sql", "0020_page_worklayout.sql", "0021_page_blocks.sql"]), ADMIN_PASSWORD: "selfheal-pages-password" };
  const adminHeaders = await adminHeadersFor(onRequest, env);

  const created = await readJson(await runApi(onRequest, env, "/api/pages", {
    method: "POST",
    headers: adminHeaders,
    body: JSON.stringify({
      title: "自愈测试页",
      access: "public",
      formEnabled: true,
      fields: [{ label: "备注", type: "text" }]
    })
  }));
  assert.match(created.id, /^page_/, "自动补建的表应能创建页面");

  const token = (await readJson(await runApi(onRequest, env, "/api/device", {
    method: "POST"
  }))).deviceToken;
  const response = await runApi(onRequest, env, `/api/pages/${created.id}/items`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-device-token": token },
    body: JSON.stringify({ data: { f0: "自愈填报" } })
  });
  assert.equal(response.status, 200, "自动补建的表应能写入填报数据");
});

test("self-serve: anyone can create a page and gets its page-scoped manager account", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1(), ADMIN_PASSWORD: "selfserve-admin-password" };

  const created = await readJson(await runApi(onRequest, env, "/api/pages/self-serve", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "9.9.9.1" },
    body: JSON.stringify({ title: "我的游玩记录", managerName: "小明", managerPassword: "my-pass-123" })
  }));
  assert.match(created.pageId, /^page_/, "应创建出一个新页面");
  assert.equal(created.managerName, "小明");
  assert.ok(created.managerToken, "应返回该页管理者会话令牌");
  assert.ok(created.manager.permissions.includes("manage_items"), "默认应含本页数据管理权限");
  assert.deepEqual(created.manager.pageIds, [created.pageId]);

  // 新页面默认公开可见，且访客能看到。
  const published = await readJson(await runApi(onRequest, env, "/api/pages"));
  assert.ok(published.pages.some(page => page.id === created.pageId && page.access === "public"), "自助页面应公开可见");

  // 用自助注册的管理者账号登录，应恰好管理自己那一页。
  const login = await readJson(await runApi(onRequest, env, "/api/manager/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: "小明", password: "my-pass-123" })
  }));
  assert.ok(login.managerToken, "自助注册的管理者应能登录");
  assert.deepEqual(login.manager.pageIds, [created.pageId]);

  // 该管理者可以改自己这一页（PUT 成功）。
  const edited = await runApi(onRequest, env, `/api/pages/${created.pageId}`, {
    method: "PUT",
    headers: { authorization: `Bearer ${login.managerToken}`, "content-type": "application/json" },
    body: JSON.stringify({ title: "我的游玩记录（改名）", fontFamily: "KaiTi" })
  });
  assert.equal(edited.status, 200, "页面管理者应能修改自己页面的设置");

  // 页面管理者可把本页设为「隐藏」：访客不再可见，但管理者本人登录后仍可见。
  const hide = await runApi(onRequest, env, `/api/pages/${created.pageId}`, {
    method: "PUT",
    headers: { authorization: `Bearer ${login.managerToken}`, "content-type": "application/json" },
    body: JSON.stringify({ title: "我的游玩记录（改名）", access: "admin" })
  });
  assert.equal(hide.status, 200, "页面管理者应能把本页设为隐藏");
  const afterHide = await readJson(await runApi(onRequest, env, "/api/pages"));
  assert.ok(!afterHide.pages.some(p => p.id === created.pageId), "隐藏后访客不应再看到该页");
  const mgrView = await readJson(await runApi(onRequest, env, "/api/pages", {
    headers: { authorization: `Bearer ${login.managerToken}` }
  }));
  assert.ok(mgrView.pages.some(p => p.id === created.pageId), "管理者登录后仍应看到自己隐藏的页");

  // 管理员一键关闭自助建页后，接口应拒绝继续创建。
  const adminHeaders = await adminHeadersFor(onRequest, env);
  await runApi(onRequest, env, "/api/settings", {
    method: "PUT",
    headers: adminHeaders,
    body: JSON.stringify({ selfServeEnabled: false })
  });
  const blocked = await runApi(onRequest, env, "/api/pages/self-serve", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "9.9.9.2" },
    body: JSON.stringify({ title: "不该创建", managerPassword: "another-pass" })
  });
  assert.equal(blocked.status, 403, "关闭后自助建页应被拒绝");
});

test("managers: admin creates/login, page-scoped permissions, and ban revokes access", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1(), ADMIN_PASSWORD: "manager-admin-password" };
  const adminHeaders = await adminHeadersFor(onRequest, env);

  const page = await readJson(await runApi(onRequest, env, "/api/pages", {
    method: "POST",
    headers: adminHeaders,
    body: JSON.stringify({ title: "管理者页面", access: "public", formEnabled: true, fields: [{ label: "昵称", type: "text" }] })
  }));

  const created = await readJson(await runApi(onRequest, env, "/api/admin/managers", {
    method: "POST",
    headers: adminHeaders,
    body: JSON.stringify({ name: "小助手", password: "mgr-pass-123", pageIds: [page.id], permissions: ["view", "manage_items", "submit"] })
  }));
  assert.match(created.tag, /^#MGR-/, "管理者应有特别标签");

  let list = await readJson(await runApi(onRequest, env, "/api/admin/managers", { headers: adminHeaders }));
  // 内置「内置账号」始终存在，且排在列表最前。
  assert.equal(list.managers.length, 2);
  assert.equal(list.managers[0].builtin, true);
  assert.equal(list.managers[0].pageIds.includes("*"), true);
  const createdRow = list.managers.find(m => m.id === created.id);
  assert.equal(createdRow.password, "mgr-pass-123", "管理员可查看管理者密码");
  assert.equal(createdRow.disabled, false);

  const login = await readJson(await runApi(onRequest, env, "/api/manager/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: "小助手", password: "mgr-pass-123" })
  }));
  assert.ok(login.managerToken);
  assert.equal(login.manager.permissions.includes("view"), true);
  assert.equal(Object.hasOwn(login.manager, "tag"), false, "管理者自己看不到特别标签");
  const managerHeaders = { authorization: `Bearer ${login.managerToken}`, "content-type": "application/json" };

  // 管理者不能跨页访问管理员接口。
  assert.equal((await runApi(onRequest, env, "/api/admin/managers", { headers: managerHeaders })).status, 403);

  // 管理者可代他人报名（其归属为特别标签，管理员可见其打码后的标签）。
  const item = await readJson(await runApi(onRequest, env, `/api/pages/${page.id}/items`, {
    method: "POST",
    headers: managerHeaders,
    body: JSON.stringify({ data: { f0: "代报名A" } })
  }));
  assert.match(item.id, /^pi_/);

  // 管理者可删除其页面内的报名数据。
  assert.equal((await runApi(onRequest, env, `/api/pages/${page.id}/items/${item.id}`, {
    method: "DELETE",
    headers: managerHeaders
  })).status, 200);

  // 封禁管理者：会话立即失效，且无法再登入。
  assert.equal((await runApi(onRequest, env, `/api/admin/managers/${created.id}`, {
    method: "PUT",
    headers: adminHeaders,
    body: JSON.stringify({ disabled: true })
  })).status, 200);
  const check = await readJson(await runApi(onRequest, env, "/api/manager/check", { headers: managerHeaders }));
  assert.equal(check.ok, false, "封禁后原会话应失效");
  assert.equal((await runApi(onRequest, env, "/api/manager/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: "小助手", password: "mgr-pass-123" })
  })).status, 403, "封禁后应拒绝登入");

  // 解封后即可再次登入。
  await runApi(onRequest, env, `/api/admin/managers/${created.id}`, {
    method: "PUT",
    headers: adminHeaders,
    body: JSON.stringify({ disabled: false })
  });
  assert.equal((await runApi(onRequest, env, "/api/manager/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: "小助手", password: "mgr-pass-123" })
  })).status, 200, "解封后应可重新登入");

  list = await readJson(await runApi(onRequest, env, "/api/admin/managers", { headers: adminHeaders }));
  assert.equal(list.managers.find(m => m.id === created.id).disabled, false);
});

test("super manager: built-in, all-pages scope, cannot delete/ban, and can manage the main interface", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1(), ADMIN_PASSWORD: "super-manager-admin" };
  const adminHeaders = await adminHeadersFor(onRequest, env);

  // 打开「管理者管理」后，内置内置账号自动出现并排在首位。
  const list = await readJson(await runApi(onRequest, env, "/api/admin/managers", { headers: adminHeaders }));
  assert.equal(list.managers.length, 1, "初始只有内置内置账号");
  const superRow = list.managers.find(m => m.builtin);
  assert.ok(superRow, "应内置一名内置账号");
  assert.equal(superRow.id, "mgr_super");
  assert.equal(superRow.name, "管理员");
  assert.deepEqual(superRow.pageIds, ["*"], "内置账号固定拥有全部页面");
  assert.equal(superRow.disabled, false);

  // 不可删除。
  assert.equal((await runApi(onRequest, env, `/api/admin/managers/${superRow.id}`, {
    method: "DELETE", headers: adminHeaders
  })).status, 400);
  // 封禁请求被忽略：仍处于启用状态。
  await runApi(onRequest, env, `/api/admin/managers/${superRow.id}`, {
    method: "PUT", headers: adminHeaders, body: JSON.stringify({ disabled: true })
  });
  const afterBan = await readJson(await runApi(onRequest, env, "/api/admin/managers", { headers: adminHeaders }));
  assert.equal(afterBan.managers.find(m => m.builtin).disabled, false, "内置账号不可被封禁");

  // 权限可勾选。
  assert.equal((await runApi(onRequest, env, `/api/admin/managers/${superRow.id}`, {
    method: "PUT", headers: adminHeaders, body: JSON.stringify({ permissions: ["view"] })
  })).status, 200);
  let builtinPerms = (await readJson(await runApi(onRequest, env, "/api/admin/managers", { headers: adminHeaders })))
    .managers.find(m => m.builtin).permissions;
  assert.deepEqual(builtinPerms, ["view"]);

  // 恢复全部权限并设置密码后，内置账号可登入。
  await runApi(onRequest, env, `/api/admin/managers/${superRow.id}`, {
    method: "PUT", headers: adminHeaders,
    body: JSON.stringify({ permissions: ["view", "manage_items", "submit", "manage_clans", "manage_ranks"], password: "super-pass-123" })
  });
  const login = await readJson(await runApi(onRequest, env, "/api/manager/login", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: "管理员", password: "super-pass-123" })
  }));
  assert.ok(login.managerToken);
  assert.deepEqual(login.manager.pageIds, ["*"], "内置账号登入后拥有全部页面");
  const superHeaders = { authorization: `Bearer ${login.managerToken}`, "content-type": "application/json" };

  // 可管理主界面：新增一个主界面部落（默认归属主页面）。
  const clanRes = await runApi(onRequest, env, "/api/clans", {
    method: "POST", headers: superHeaders,
    body: JSON.stringify({
      name: "内置账号部落", tag: "#SPR", rank: "传奇", category: "主力",
      capacity: 15, time: "每晚", requirement: "无"
    })
  });
  assert.equal(clanRes.status, 200);
  const clan = await readJson(clanRes);
  const state = await readJson(await runApi(onRequest, env, "/api/state", { headers: superHeaders }));
  assert.ok(state.clans.some(c => c.id === clan.id), "内置账号应能在主界面新增部落");

  // 可代他人报名到主界面部落。
  assert.equal((await runApi(onRequest, env, "/api/signup", {
    method: "POST", headers: superHeaders,
    body: JSON.stringify({ clanId: "xiyang", name: "超管代报名", role: "main", th: "19本" })
  })).status, 200);

  // 站点级设置与站点级管理接口对内置账号全部放行。
  assert.equal((await runApi(onRequest, env, "/api/settings", {
    method: "PUT", headers: superHeaders, body: JSON.stringify({ timezone: "Asia/Tokyo" })
  })).status, 200, "内置账号可改站点级设置（含站点时区）");
  assert.equal((await runApi(onRequest, env, "/api/settings", {
    method: "PUT", headers: superHeaders, body: JSON.stringify({ mainModules: { league: true } })
  })).status, 200, "内置账号可切换主界面功能模块");
  assert.equal((await runApi(onRequest, env, "/api/ranks", {
    method: "PUT", headers: superHeaders, body: JSON.stringify({ rankOptions: [{ value: "传奇", label: "传奇", color: "sky" }] })
  })).status, 200, "内置账号可维护全局段位库");
  // 内置账号的站点级能力不依赖「权限勾选」：即便只勾了 view，仍可维护段位库与主界面设置。
  await runApi(onRequest, env, `/api/admin/managers/${superRow.id}`, {
    method: "PUT", headers: adminHeaders, body: JSON.stringify({ permissions: ["view"] })
  });
  assert.equal((await runApi(onRequest, env, "/api/ranks", {
    method: "PUT", headers: superHeaders, body: JSON.stringify({ rankOptions: [{ value: "传奇", label: "传奇", color: "sky" }] })
  })).status, 200, "内置账号的站点级能力不依赖权限勾选");
  assert.equal((await runApi(onRequest, env, "/api/settings", {
    method: "PUT", headers: superHeaders, body: JSON.stringify({ timezone: "Asia/Shanghai" })
  })).status, 200, "内置账号即使只勾 view 也能改站点级设置");
  // 恢复全部权限，供后续断言使用。
  await runApi(onRequest, env, `/api/admin/managers/${superRow.id}`, {
    method: "PUT", headers: adminHeaders,
    body: JSON.stringify({ permissions: ["view", "manage_items", "submit", "manage_clans", "manage_ranks"] })
  });
  assert.equal((await runApi(onRequest, env, "/api/admin/managers", { headers: superHeaders })).status, 200, "内置账号可进入管理者管理");
  assert.equal((await runApi(onRequest, env, "/api/admin/storage", { headers: superHeaders })).status, 200);
  assert.equal((await runApi(onRequest, env, "/api/admin/storage/prune", { method: "POST", headers: superHeaders })).status, 200);
  assert.equal((await runApi(onRequest, env, "/api/admin/login-records", { headers: superHeaders })).status, 200);
  assert.equal((await runApi(onRequest, env, "/api/admin/diagnose", { headers: superHeaders })).status, 200);
  assert.equal((await runApi(onRequest, env, "/api/logs", { headers: superHeaders })).status, 200);
  assert.equal((await runApi(onRequest, env, "/api/archives", { headers: superHeaders })).status, 200);

  // 管理员身份凭证（修改登录密码）仍仅限真正的管理员：内置账号不可改。
  assert.equal((await runApi(onRequest, env, "/api/admin/password", {
    method: "PUT", headers: superHeaders, body: JSON.stringify({ oldPassword: "super-manager-admin", newPassword: "whatever-12345" })
  })).status, 403, "内置账号不能修改管理员登录密码");

  // 普通（非最高）管理者不受影响：站点级接口仍被拒绝。
  const plain = await readJson(await runApi(onRequest, env, "/api/admin/managers", {
    method: "POST", headers: adminHeaders,
    body: JSON.stringify({ name: "普通管理", password: "plain-pass-123", pageIds: [], permissions: ["view", "manage_items", "manage_clans", "manage_ranks"] })
  }));
  const plainLogin = await readJson(await runApi(onRequest, env, "/api/manager/login", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: "普通管理", password: "plain-pass-123" })
  }));
  const plainHeaders = { authorization: `Bearer ${plainLogin.managerToken}`, "content-type": "application/json" };
  assert.equal((await runApi(onRequest, env, "/api/settings", {
    method: "PUT", headers: plainHeaders, body: JSON.stringify({ timezone: "Asia/Tokyo" })
  })).status, 403, "普通管理者不能改站点级设置");
  assert.equal((await runApi(onRequest, env, "/api/admin/managers", { headers: plainHeaders })).status, 403);
  assert.equal((await runApi(onRequest, env, "/api/admin/storage", { headers: plainHeaders })).status, 403);
  assert.equal((await runApi(onRequest, env, "/api/logs", { headers: plainHeaders })).status, 403);
  assert.equal((await runApi(onRequest, env, "/api/archives", { headers: plainHeaders })).status, 403);
});

test("page access password: locks content, unlocks with token, owner/admin bypass", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1(), ADMIN_PASSWORD: "page-password-admin" };
  const adminHeaders = await adminHeadersFor(onRequest, env);

  const page = await readJson(await runApi(onRequest, env, "/api/pages", {
    method: "POST",
    headers: adminHeaders,
    body: JSON.stringify({
      title: "加密页", access: "public", content: "秘密内容", formEnabled: true,
      fields: [{ label: "备注", type: "text" }],
      pagePasswordEnabled: true, pagePassword: "page-secret"
    })
  }));

  const device = (await readJson(await runApi(onRequest, env, "/api/device", { method: "POST" }))).deviceToken;
  const visitorHeaders = { "x-device-token": device };

  // 访客看到的是锁定页：无正文、无字段。
  let visitorView = await readJson(await runApi(onRequest, env, "/api/pages", { headers: visitorHeaders }));
  let vp = visitorView.pages.find(p => p.id === page.id);
  assert.equal(vp.locked, true);
  assert.equal(vp.content, "");
  assert.deepEqual(vp.fields, []);

  // 管理员不受限。
  const adminView = await readJson(await runApi(onRequest, env, "/api/pages", { headers: adminHeaders }));
  const ap = adminView.pages.find(p => p.id === page.id);
  assert.equal(ap.locked, false);
  assert.equal(ap.content, "秘密内容");

  // 错误密码被拒绝。
  assert.equal((await runApi(onRequest, env, `/api/pages/${page.id}/unlock`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ password: "wrong" })
  })).status, 403);

  // 正确密码换取解锁令牌。
  const unlock = await readJson(await runApi(onRequest, env, `/api/pages/${page.id}/unlock`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ password: "page-secret" })
  }));
  assert.ok(unlock.token);

  // 携带令牌即可看到内容。
  const tokHeaders = { ...visitorHeaders, "x-page-tokens": JSON.stringify({ [page.id]: unlock.token }) };
  visitorView = await readJson(await runApi(onRequest, env, "/api/pages", { headers: tokHeaders }));
  vp = visitorView.pages.find(p => p.id === page.id);
  assert.equal(vp.locked, false);
  assert.equal(vp.content, "秘密内容");

  // 绑定该页面的管理者无需密码即可管理，并可自行开关页面访问密码。
  await runApi(onRequest, env, "/api/admin/managers", {
    method: "POST",
    headers: adminHeaders,
    body: JSON.stringify({ name: "页管", password: "mgr-pass-456", pageIds: [page.id], permissions: ["view", "manage_items"] })
  });
  const login = await readJson(await runApi(onRequest, env, "/api/manager/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: "页管", password: "mgr-pass-456" })
  }));
  const managerHeaders = { authorization: `Bearer ${login.managerToken}`, "content-type": "application/json" };
  const managerView = await readJson(await runApi(onRequest, env, "/api/pages", { headers: managerHeaders }));
  assert.equal(managerView.pages.find(p => p.id === page.id).locked, false, "页面所有者无需密码");

  // 页面管理者可关闭访问密码。
  assert.equal((await runApi(onRequest, env, `/api/pages/${page.id}/password`, {
    method: "PUT",
    headers: managerHeaders,
    body: JSON.stringify({ pagePasswordEnabled: false })
  })).status, 200);

  visitorView = await readJson(await runApi(onRequest, env, "/api/pages", { headers: visitorHeaders }));
  vp = visitorView.pages.find(p => p.id === page.id);
  assert.equal(vp.locked, false, "关闭访问密码后所有人可见");

  // 非该页面的管理者不能设置其访问密码。
  const other = await readJson(await runApi(onRequest, env, "/api/admin/managers", {
    method: "POST",
    headers: adminHeaders,
    body: JSON.stringify({ name: "旁管", password: "mgr-pass-789", pageIds: [], permissions: ["view"] })
  }));
  assert.ok(other.id);
  const otherLogin = await readJson(await runApi(onRequest, env, "/api/manager/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: "旁管", password: "mgr-pass-789" })
  }));
  assert.equal((await runApi(onRequest, env, `/api/pages/${page.id}/password`, {
    method: "PUT",
    headers: { authorization: `Bearer ${otherLogin.managerToken}`, "content-type": "application/json" },
    body: JSON.stringify({ pagePasswordEnabled: true, pagePassword: "nope" })
  })).status, 403, "未绑定该页面的管理者无权设置其密码");
});

test("main page: admin customizes label/content and default landing page", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1(), ADMIN_PASSWORD: "main-page-admin" };
  const adminHeaders = await adminHeadersFor(onRequest, env);

  const page = await readJson(await runApi(onRequest, env, "/api/pages", {
    method: "POST",
    headers: adminHeaders,
    body: JSON.stringify({ title: "报名大厅", access: "public", formEnabled: true, fields: [{ label: "昵称", type: "text" }] })
  }));

  // 默认首页指向不存在的页面 → 拒绝。
  assert.equal((await runApi(onRequest, env, "/api/settings", {
    method: "PUT",
    headers: adminHeaders,
    body: JSON.stringify({ defaultPageId: "no-such-page" })
  })).status, 400);

  assert.equal((await runApi(onRequest, env, "/api/settings", {
    method: "PUT",
    headers: adminHeaders,
    body: JSON.stringify({ mainLabel: "首页", mainContent: "欢迎来到报名大厅", defaultPageId: page.id })
  })).status, 200);

  const state = await readJson(await runApi(onRequest, env, "/api/state?full=1"));
  assert.equal(state.meta.mainLabel, "首页");
  assert.equal(state.meta.mainContent, "欢迎来到报名大厅");
  assert.equal(state.defaultPageId, page.id);

  // 主页面名称超长会被截断到 16 字（MAX_NAV_LABEL）。
  await runApi(onRequest, env, "/api/settings", {
    method: "PUT",
    headers: adminHeaders,
    body: JSON.stringify({ mainLabel: "这是一个非常非常长的主页面名称超过限制" })
  });
  const state2 = await readJson(await runApi(onRequest, env, "/api/state?full=1"));
  assert.equal(state2.meta.mainLabel.length, 16);
});

test("page ranks: manager can add ranks for own page and edit page records", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1(), ADMIN_PASSWORD: "page-ranks-admin" };
  const adminHeaders = await adminHeadersFor(onRequest, env);

  const page = await readJson(await runApi(onRequest, env, "/api/pages", {
    method: "POST",
    headers: adminHeaders,
    body: JSON.stringify({
      title: "我的队伍", access: "public", formEnabled: true,
      fields: [{ label: "昵称", type: "text" }],
      ranks: [{ label: "传奇", color: "amber" }]
    })
  }));

  // 管理员创建时即可带段位，并被标记为可管理段位 / 可改记录。
  let adminView = await readJson(await runApi(onRequest, env, "/api/pages", { headers: adminHeaders }));
  const ap = adminView.pages.find(p => p.id === page.id);
  assert.equal(ap.ranks.length, 1);
  assert.equal(ap.canManageRanks, true);
  assert.equal(ap.canEditItems, true);

  // 绑定该页面且拥有「增删改页面数据」权限的管理者可新增段位。
  const created = await readJson(await runApi(onRequest, env, "/api/admin/managers", {
    method: "POST",
    headers: adminHeaders,
    body: JSON.stringify({ name: "段管", password: "mgr-pass-rank", pageIds: [page.id], permissions: ["view", "manage_items"] })
  }));
  assert.ok(created.id);
  const login = await readJson(await runApi(onRequest, env, "/api/manager/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: "段管", password: "mgr-pass-rank" })
  }));
  const managerHeaders = { authorization: `Bearer ${login.managerToken}`, "content-type": "application/json" };

  const saved = await readJson(await runApi(onRequest, env, `/api/pages/${page.id}/ranks`, {
    method: "PUT",
    headers: managerHeaders,
    body: JSON.stringify({ rankOptions: [{ label: "传奇", color: "amber" }, { label: "大师", color: "sky" }] })
  }));
  assert.equal(saved.ranks.length, 2, "管理者可为自己的页面新增段位");

  // 访客按页面的段位库提交一条带 __rank 的记录。
  const device = (await readJson(await runApi(onRequest, env, "/api/device", { method: "POST" }))).deviceToken;
  const item = await readJson(await runApi(onRequest, env, `/api/pages/${page.id}/items`, {
    method: "POST",
    headers: { "x-device-token": device, "content-type": "application/json" },
    body: JSON.stringify({ data: { f0: "小明", __rank: "大师" } })
  }));
  assert.match(item.id, /^pi_/);

  // 管理者可修改该记录。
  assert.equal((await runApi(onRequest, env, `/api/pages/${page.id}/items/${item.id}`, {
    method: "PUT",
    headers: managerHeaders,
    body: JSON.stringify({ data: { f0: "小明改", __rank: "传奇" } })
  })).status, 200);

  let view = await readJson(await runApi(onRequest, env, "/api/pages", { headers: managerHeaders }));
  let vp = view.pages.find(p => p.id === page.id);
  assert.equal(vp.items[0].data.f0, "小明改");
  assert.equal(vp.items[0].data.__rank, "传奇");

  // 不在段位库内的取值会被清洗为空。
  const bad = await readJson(await runApi(onRequest, env, `/api/pages/${page.id}/items`, {
    method: "POST",
    headers: { "x-device-token": device, "content-type": "application/json" },
    body: JSON.stringify({ data: { f0: "小红", __rank: "不存在的段位" } })
  }));
  view = await readJson(await runApi(onRequest, env, "/api/pages", { headers: managerHeaders }));
  vp = view.pages.find(p => p.id === page.id);
  assert.equal(vp.items.find(i => i.id === bad.id).data.__rank, "");

  // 未绑定该页面的管理者无权修改其段位。
  const other = await readJson(await runApi(onRequest, env, "/api/admin/managers", {
    method: "POST",
    headers: adminHeaders,
    body: JSON.stringify({ name: "外管", password: "mgr-pass-out", pageIds: [], permissions: ["view", "manage_items"] })
  }));
  assert.ok(other.id);
  const otherLogin = await readJson(await runApi(onRequest, env, "/api/manager/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: "外管", password: "mgr-pass-out" })
  }));
  assert.equal((await runApi(onRequest, env, `/api/pages/${page.id}/ranks`, {
    method: "PUT",
    headers: { authorization: `Bearer ${otherLogin.managerToken}`, "content-type": "application/json" },
    body: JSON.stringify({ rankOptions: [{ label: "X" }] })
  })).status, 403);
});

test("page th options: manager can add 20本 for own page and records keep __th", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1(), ADMIN_PASSWORD: "page-th-admin" };
  const adminHeaders = await adminHeadersFor(onRequest, env);

  const page = await readJson(await runApi(onRequest, env, "/api/pages", {
    method: "POST",
    headers: adminHeaders,
    body: JSON.stringify({
      title: "本数页", access: "public", formEnabled: true,
      fields: [{ label: "昵称", type: "text" }],
      thOptions: ["19本", "18本"]
    })
  }));

  // 管理员创建时即可带本数，并被标记为可管理本数。
  let adminView = await readJson(await runApi(onRequest, env, "/api/pages", { headers: adminHeaders }));
  const ap = adminView.pages.find(p => p.id === page.id);
  assert.deepEqual(ap.thOptions, ["19本", "18本"]);
  assert.equal(ap.canManageTh, true);

  // 绑定该页面且拥有「增删改页面数据」权限的管理者可新增「20本」。
  const created = await readJson(await runApi(onRequest, env, "/api/admin/managers", {
    method: "POST",
    headers: adminHeaders,
    body: JSON.stringify({ name: "本管", password: "mgr-pass-th", pageIds: [page.id], permissions: ["view", "manage_items"] })
  }));
  assert.ok(created.id);
  const login = await readJson(await runApi(onRequest, env, "/api/manager/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: "本管", password: "mgr-pass-th" })
  }));
  const managerHeaders = { authorization: `Bearer ${login.managerToken}`, "content-type": "application/json" };

  const saved = await readJson(await runApi(onRequest, env, `/api/pages/${page.id}/th-options`, {
    method: "PUT",
    headers: managerHeaders,
    body: JSON.stringify({ thOptions: ["20本", "19本", "18本"] })
  }));
  assert.deepEqual(saved.thOptions, ["20本", "19本", "18本"], "管理者可为自己的页面新增 20本");

  // 访客按页面的本数库提交一条带 __th 的记录。
  const device = (await readJson(await runApi(onRequest, env, "/api/device", { method: "POST" }))).deviceToken;
  const item = await readJson(await runApi(onRequest, env, `/api/pages/${page.id}/items`, {
    method: "POST",
    headers: { "x-device-token": device, "content-type": "application/json" },
    body: JSON.stringify({ data: { f0: "小明", __th: "20本" } })
  }));
  assert.match(item.id, /^pi_/);

  // 管理者可修改该记录的本数（含不在库内的取值会被清空）。
  assert.equal((await runApi(onRequest, env, `/api/pages/${page.id}/items/${item.id}`, {
    method: "PUT",
    headers: managerHeaders,
    body: JSON.stringify({ data: { f0: "小明改", __th: "19本" } })
  })).status, 200);

  let view = await readJson(await runApi(onRequest, env, "/api/pages", { headers: managerHeaders }));
  let vp = view.pages.find(p => p.id === page.id);
  assert.equal(vp.items[0].data.__th, "19本");

  const bad = await readJson(await runApi(onRequest, env, `/api/pages/${page.id}/items`, {
    method: "POST",
    headers: { "x-device-token": device, "content-type": "application/json" },
    body: JSON.stringify({ data: { f0: "小红", __th: "999本" } })
  }));
  view = await readJson(await runApi(onRequest, env, "/api/pages", { headers: managerHeaders }));
  vp = view.pages.find(p => p.id === page.id);
  assert.equal(vp.items.find(i => i.id === bad.id).data.__th, "");

  // 未绑定该页面的管理者无权修改其本数选项。
  const other = await readJson(await runApi(onRequest, env, "/api/admin/managers", {
    method: "POST",
    headers: adminHeaders,
    body: JSON.stringify({ name: "外本管", password: "mgr-pass-out-th", pageIds: [], permissions: ["view", "manage_items"] })
  }));
  assert.ok(other.id);
  const otherLogin = await readJson(await runApi(onRequest, env, "/api/manager/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: "外本管", password: "mgr-pass-out-th" })
  }));
  assert.equal((await runApi(onRequest, env, `/api/pages/${page.id}/th-options`, {
    method: "PUT",
    headers: { authorization: `Bearer ${otherLogin.managerToken}`, "content-type": "application/json" },
    body: JSON.stringify({ thOptions: ["1本"] })
  })).status, 403);
});

test("managers never receive pages they are not assigned to (hidden pages stay hidden)", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1(), ADMIN_PASSWORD: "page-visibility-admin" };
  const adminHeaders = await adminHeadersFor(onRequest, env);

  const createPage = async (title, access) => readJson(await runApi(onRequest, env, "/api/pages", {
    method: "POST",
    headers: adminHeaders,
    body: JSON.stringify({ title, access })
  }));
  const publicPage = await createPage("公开页", "public");
  const ownHidden = await createPage("自己的隐藏页", "admin");
  const otherHidden = await createPage("别人的隐藏页", "admin");
  const thirdHidden = await createPage("第三个隐藏页", "admin");

  const makeManager = async (name, pageIds) => {
    await runApi(onRequest, env, "/api/admin/managers", {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({ name, password: "mgr-visibility-123", pageIds, permissions: ["view", "manage_items"] })
    });
    return readJson(await runApi(onRequest, env, "/api/manager/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: name, password: "mgr-visibility-123" })
    }));
  };

  // 只绑定「公开页」的管理者：看不到任何隐藏页（名字与带锁标记都不下发）。
  const onlyPublic = await makeManager("只看公开", [publicPage.id]);
  let view = await readJson(await runApi(onRequest, env, "/api/pages", {
    headers: { authorization: `Bearer ${onlyPublic.managerToken}` }
  }));
  let ids = view.pages.map(p => p.id);
  assert.deepEqual(ids, [publicPage.id]);
  assert.equal(ids.includes(otherHidden.id), false);
  assert.equal(ids.includes(thirdHidden.id), false);

  // 绑定自己隐藏页的管理者：只看得到公开页 + 自己那一页，绝看不到其他隐藏页。
  const own = await makeManager("看自己", [ownHidden.id]);
  view = await readJson(await runApi(onRequest, env, "/api/pages", {
    headers: { authorization: `Bearer ${own.managerToken}` }
  }));
  ids = view.pages.map(p => p.id).sort();
  assert.deepEqual(ids, [publicPage.id, ownHidden.id].sort());
  assert.equal(ids.includes(otherHidden.id), false);
  assert.equal(ids.includes(thirdHidden.id), false);

  // 未绑定任何页面（但仍拥有查看权限）的管理者：只看得到公开页。
  const none = await makeManager("未绑定", []);
  view = await readJson(await runApi(onRequest, env, "/api/pages", {
    headers: { authorization: `Bearer ${none.managerToken}` }
  }));
  assert.deepEqual(view.pages.map(p => p.id), [publicPage.id]);

  // 访客同样只看得到公开页。
  const guest = await readJson(await runApi(onRequest, env, "/api/pages"));
  assert.deepEqual(guest.pages.map(p => p.id), [publicPage.id]);
});

test("批量导入：单字部落名不会吞掉无部落名的导入行", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1(), ADMIN_PASSWORD: "import-guard-password" };

  const adminToken = (await readJson(await runApi(onRequest, env, "/api/admin/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ password: "import-guard-password" })
  }))).adminToken;
  const adminHeaders = { "content-type": "application/json", authorization: `Bearer ${adminToken}` };

  const createClan = name => runApi(onRequest, env, "/api/clans", {
    method: "POST",
    headers: adminHeaders,
    body: JSON.stringify({ pageId: "main", name, tag: "#T", rank: "测试", category: "测试", capacity: 30, time: "自检", requirement: "自检" })
  });

  // 站点上存在一个单字部落「1」，是已知会触发模糊匹配误伤的边界数据。
  await createClan("1");

  // 不含部落名、且未指定默认部落的行：应报「未找到对应部落」，
  // 而不是被误判给部落「1」后报「昵称为空」。
  let res = await readJson(await runApi(onRequest, env, "/api/admin/import", {
    method: "POST",
    headers: adminHeaders,
    body: JSON.stringify({ pageId: "main", role: "main", text: "张三 16本" })
  }));
  assert.equal(res.added, 0);
  assert.equal(res.skipped.length, 1);
  assert.equal(res.skipped[0].reason, "未找到对应部落");

  // 明确写了部落名 + 昵称 + 本数的行仍应正常导入。
  await createClan("火焰");
  res = await readJson(await runApi(onRequest, env, "/api/admin/import", {
    method: "POST",
    headers: adminHeaders,
    body: JSON.stringify({ pageId: "main", role: "main", text: "火焰 | 李四 | 16本" })
  }));
  assert.equal(res.added, 1);
});

test("page texts: manager can rename terms for own page only (isolated)", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1(), ADMIN_PASSWORD: "page-texts-admin" };
  const adminHeaders = await adminHeadersFor(onRequest, env);

  const pageA = await readJson(await runApi(onRequest, env, "/api/pages", {
    method: "POST", headers: adminHeaders,
    body: JSON.stringify({ title: "A 页", access: "public" })
  }));
  const pageB = await readJson(await runApi(onRequest, env, "/api/pages", {
    method: "POST", headers: adminHeaders,
    body: JSON.stringify({ title: "B 页", access: "public" })
  }));

  // 只被分配到 A 页的管理者。
  await runApi(onRequest, env, "/api/admin/managers", {
    method: "POST", headers: adminHeaders,
    body: JSON.stringify({ name: "术语管", password: "mgr-pass-text", pageIds: [pageA.id], permissions: ["view", "manage_items"] })
  });
  const login = await readJson(await runApi(onRequest, env, "/api/manager/login", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: "术语管", password: "mgr-pass-text" })
  }));
  const managerHeaders = { authorization: `Bearer ${login.managerToken}`, "content-type": "application/json" };

  // 管理者只提交 texts，即可为本页自定义术语（服务端按字段部分更新，标题等不受影响）。
  const saved = await runApi(onRequest, env, `/api/pages/${pageA.id}`, {
    method: "PUT", headers: managerHeaders,
    body: JSON.stringify({ texts: { "clan.name.label": "游戏记录名称：", "signup.submit": "确认报名并绑定", "empty.key": "" } })
  });
  assert.equal(saved.status, 200, "页面管理者应能保存本页文案");

  // 管理者视角：A 页带覆盖，空值键被丢弃；B 页不受影响。
  let view = await readJson(await runApi(onRequest, env, "/api/pages", { headers: managerHeaders }));
  const aView = view.pages.find(p => p.id === pageA.id);
  const bView = view.pages.find(p => p.id === pageB.id);
  assert.equal(aView.texts["clan.name.label"], "游戏记录名称：");
  assert.equal(aView.texts["signup.submit"], "确认报名并绑定");
  assert.equal("empty.key" in aView.texts, false, "空字符串表示不覆盖，不应被保存");
  assert.deepEqual(bView.texts, {}, "另一页面不应受影响");
  assert.equal(aView.title, "A 页", "只改文案不应清掉页面标题");

  // 管理员视角同样能看到该页文案。
  view = await readJson(await runApi(onRequest, env, "/api/pages", { headers: adminHeaders }));
  assert.equal(view.pages.find(p => p.id === pageA.id).texts["clan.name.label"], "游戏记录名称：");

  // 未分配到 B 页的管理者无权修改 B 页文案。
  assert.equal((await runApi(onRequest, env, `/api/pages/${pageB.id}`, {
    method: "PUT", headers: managerHeaders,
    body: JSON.stringify({ texts: { "clan.name.label": "越权修改" } })
  })).status, 403);
});

test("page timezone & modules: manager sets own page only, invalid tz falls back, site default via settings", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1(), ADMIN_PASSWORD: "tz-modules-admin" };
  const adminHeaders = await adminHeadersFor(onRequest, env);

  const pageA = await readJson(await runApi(onRequest, env, "/api/pages", {
    method: "POST", headers: adminHeaders,
    body: JSON.stringify({ title: "时区页 A", access: "public" })
  }));
  const pageB = await readJson(await runApi(onRequest, env, "/api/pages", {
    method: "POST", headers: adminHeaders,
    body: JSON.stringify({ title: "时区页 B", access: "public" })
  }));

  // 只被分配到 A 页的管理者。
  await runApi(onRequest, env, "/api/admin/managers", {
    method: "POST", headers: adminHeaders,
    body: JSON.stringify({ name: "时区管", password: "mgr-pass-tz", pageIds: [pageA.id], permissions: ["view", "manage_items"] })
  });
  const login = await readJson(await runApi(onRequest, env, "/api/manager/login", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: "时区管", password: "mgr-pass-tz" })
  }));
  const managerHeaders = { authorization: `Bearer ${login.managerToken}`, "content-type": "application/json" };

  // 管理者为本页设置时区（IANA）与功能模块：未知模块键被丢弃、war=false 被丢弃。
  const saved = await runApi(onRequest, env, `/api/pages/${pageA.id}`, {
    method: "PUT", headers: managerHeaders,
    body: JSON.stringify({ timezone: "Asia/Kuala_Lumpur", modules: { league: true, war: false, bogus: true } })
  });
  assert.equal(saved.status, 200, "管理者应能保存本页时区与模块");

  let view = await readJson(await runApi(onRequest, env, "/api/pages", { headers: managerHeaders }));
  const aView = view.pages.find(p => p.id === pageA.id);
  const bView = view.pages.find(p => p.id === pageB.id);
  assert.equal(aView.timezone, "Asia/Kuala_Lumpur");
  assert.deepEqual(aView.modules, { league: true }, "只保留受支持的开启模块");
  assert.equal(aView.title, "时区页 A", "只改时区不应清掉标题");
  assert.equal(bView.timezone, "", "另一页面不受影响");
  assert.deepEqual(bView.modules, {});

  // 非法时区名回落为空（表示跟随上层）；只传 timezone 不应清掉已存的 modules。
  await runApi(onRequest, env, `/api/pages/${pageA.id}`, {
    method: "PUT", headers: managerHeaders,
    body: JSON.stringify({ timezone: "Not/AZone" })
  });
  view = await readJson(await runApi(onRequest, env, "/api/pages", { headers: managerHeaders }));
  const aAfter = view.pages.find(p => p.id === pageA.id);
  assert.equal(aAfter.timezone, "", "非法时区应回落为空");
  assert.deepEqual(aAfter.modules, { league: true }, "只改时区不应清掉已存的模块");

  // 未分配到 B 页的管理者无权改 B 页时区。
  assert.equal((await runApi(onRequest, env, `/api/pages/${pageB.id}`, {
    method: "PUT", headers: managerHeaders,
    body: JSON.stringify({ timezone: "Asia/Tokyo" })
  })).status, 403);

  // 管理员设置站点默认时区与主界面模块；主界面模块支持 league / war 两个键。
  assert.equal((await runApi(onRequest, env, "/api/settings", {
    method: "PUT", headers: adminHeaders,
    body: JSON.stringify({ timezone: "Asia/Shanghai", mainModules: { war: true, nope: true } })
  })).status, 200);
  const state = await readJson(await runApi(onRequest, env, "/api/state"));
  assert.equal(state.meta.timezone, "Asia/Shanghai");
  assert.deepEqual(state.meta.mainModules, { war: true });
});

test("page worklayout: modules + custom reminders sync to cloud, sanitized, isolated per page", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1(), ADMIN_PASSWORD: "worklayout-admin" };
  const adminHeaders = await adminHeadersFor(onRequest, env);

  const pageA = await readJson(await runApi(onRequest, env, "/api/pages", {
    method: "POST", headers: adminHeaders,
    body: JSON.stringify({ title: "睡眠页 A", access: "public" })
  }));
  const pageB = await readJson(await runApi(onRequest, env, "/api/pages", {
    method: "POST", headers: adminHeaders,
    body: JSON.stringify({ title: "运动页 B", access: "public" })
  }));

  await runApi(onRequest, env, "/api/admin/managers", {
    method: "POST", headers: adminHeaders,
    body: JSON.stringify({ name: "工作子页管", password: "mgr-pass-wl", pageIds: [pageA.id], permissions: ["view", "manage_items"] })
  });
  const login = await readJson(await runApi(onRequest, env, "/api/manager/login", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: "工作子页管", password: "mgr-pass-wl" })
  }));
  const managerHeaders = { authorization: `Bearer ${login.managerToken}`, "content-type": "application/json" };

  // 把工作模块分散到本页，并写两条自定义提醒（其中一条空内容应被丢弃）。
  const saved = await runApi(onRequest, env, `/api/pages/${pageA.id}`, {
    method: "PUT", headers: managerHeaders,
    body: JSON.stringify({
      worklayout: {
        modules: ["health", "healthTips", "health"],
        reminders: [
          { section: "health", level: "warn", icon: "fa-bed", title: "早睡提醒", text: "今晚 23:00 前躺下。" },
          { section: "bogus-section", level: "bogus-level", title: "", text: "" }
        ]
      }
    })
  });
  assert.equal(saved.status, 200, "管理者应能保存本页工作布局");

  let view = await readJson(await runApi(onRequest, env, "/api/pages", { headers: managerHeaders }));
  const aView = view.pages.find(p => p.id === pageA.id);
  const bView = view.pages.find(p => p.id === pageB.id);
  assert.deepEqual(aView.worklayout.modules, ["health", "healthTips"], "模块去重且保留顺序");
  assert.equal(aView.title, "睡眠页 A", "只改工作布局不应清掉标题");
  assert.equal(aView.worklayout.reminders.length, 1, "空标题且空内容的提醒应被丢弃");
  const rem = aView.worklayout.reminders[0];
  assert.equal(rem.section, "health");
  assert.equal(rem.level, "warn");
  assert.equal(rem.title, "早睡提醒");
  assert.match(rem.id, /^r_[0-9a-f]+$/, "提醒应自动分配 id");
  assert.deepEqual(bView.worklayout, { modules: [], reminders: [] }, "另一页面不受影响");

  // 云端持久化：重新取一次（等价另一台设备）仍拿到同一份工作布局。
  const again = await readJson(await runApi(onRequest, env, "/api/pages", { headers: managerHeaders }));
  assert.deepEqual(again.pages.find(p => p.id === pageA.id).worklayout, aView.worklayout);

  // 非法 section 回落为 misc、非法 level 回落为 info。
  await runApi(onRequest, env, `/api/pages/${pageA.id}`, {
    method: "PUT", headers: managerHeaders,
    body: JSON.stringify({ worklayout: { modules: ["health", "healthTips"], reminders: [{ section: "bad!", level: "bad!", title: "喝水", text: "每小时补 500ml" }] } })
  });
  view = await readJson(await runApi(onRequest, env, "/api/pages", { headers: managerHeaders }));
  const aAfter = view.pages.find(p => p.id === pageA.id);
  assert.deepEqual(aAfter.worklayout.modules, ["health", "healthTips"], "模块保留");
  assert.equal(aAfter.worklayout.reminders[0].section, "misc", "非法提醒区回落为 misc");
  assert.equal(aAfter.worklayout.reminders[0].level, "info", "非法重要程度回落为 info");

  // 未分配到 B 页的管理者无权改 B 页工作布局。
  assert.equal((await runApi(onRequest, env, `/api/pages/${pageB.id}`, {
    method: "PUT", headers: managerHeaders,
    body: JSON.stringify({ worklayout: { modules: ["health"] } })
  })).status, 403);
});

test("debtlog: operator creates the built-in debt page and records sync with fixed fields", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1(), ADMIN_PASSWORD: "debt-admin-password" };
  const adminHeaders = await adminHeadersFor(onRequest, env);

  const token = (await readJson(await runApi(onRequest, env, "/api/device", {
    method: "POST"
  }))).deviceToken;

  // 访客（非站点级操作者）不能创建欠钱记录页。
  assert.equal((await runApi(onRequest, env, "/api/debtlog/ensure", {
    method: "POST", headers: { "x-device-token": token }
  })).status, 403);

  // 操作者一键创建：id 固定为 debtlog，仅管理员可见。
  const created = await readJson(await runApi(onRequest, env, "/api/debtlog/ensure", {
    method: "POST", headers: adminHeaders
  }));
  assert.equal(created.id, "debtlog");
  assert.equal(created.created, true);
  assert.equal((await readJson(await runApi(onRequest, env, "/api/debtlog/ensure", {
    method: "POST", headers: adminHeaders
  }))).created, false, "已存在时不再重复创建");

  // 欠钱记录页对访客完全不可见。
  assert.equal((await readJson(await runApi(onRequest, env, "/api/pages", {
    headers: { "x-device-token": token }
  }))).pages.length, 0);

  const page = (await readJson(await runApi(onRequest, env, "/api/pages", { headers: adminHeaders })))
    .pages.find(p => p.id === "debtlog");
  assert.ok(page, "管理员应能看到欠钱记录页");
  assert.deepEqual(page.fields.map(f => f.key), ["person", "kind", "amount", "reason", "date", "settled"]);

  // 访客不能往仅管理员页填报。
  assert.equal((await runApi(onRequest, env, "/api/pages/debtlog/items", {
    method: "POST", headers: { "content-type": "application/json", "x-device-token": token },
    body: JSON.stringify({ data: { person: "蹭记录" } })
  })).status, 403);

  // 管理员记两笔：一笔「他欠我钱」、一笔「他放我这的钱」。
  const oweAdd = await runApi(onRequest, env, "/api/pages/debtlog/items", {
    method: "POST", headers: adminHeaders,
    body: JSON.stringify({ data: { person: "小明", kind: "他欠我钱", amount: "12.5", reason: "午饭垫付", date: "2027-01-01" } })
  });
  assert.equal(oweAdd.status, 200);
  const holdAdd = await runApi(onRequest, env, "/api/pages/debtlog/items", {
    method: "POST", headers: adminHeaders,
    body: JSON.stringify({ data: { person: "小红", kind: "他放我这的钱", amount: "100", reason: "寄存", date: "2027-01-02" } })
  });
  assert.equal(holdAdd.status, 200);

  // 非法 kind（不在下拉选项内）应被清洗为空。
  const badKind = await runApi(onRequest, env, "/api/pages/debtlog/items", {
    method: "POST", headers: adminHeaders,
    body: JSON.stringify({ data: { person: "小刚", kind: "乱写", amount: "1" } })
  });
  assert.equal(badKind.status, 200);

  const view = (await readJson(await runApi(onRequest, env, "/api/pages", { headers: adminHeaders })))
    .pages.find(p => p.id === "debtlog");
  assert.equal(view.items.length, 3);
  const xiaoming = view.items.find(it => it.data.person === "小明");
  assert.equal(xiaoming.data.kind, "他欠我钱");
  assert.equal(xiaoming.data.amount, "12.5");
  assert.equal(xiaoming.data.reason, "午饭垫付");
  assert.equal(view.items.find(it => it.data.person === "小红").data.kind, "他放我这的钱");
  assert.equal(view.items.find(it => it.data.person === "小刚").data.kind, "", "非法下拉值应被清洗为空");

  // 已结清开关：PUT 合并后的数据可写回。
  await runApi(onRequest, env, "/api/pages/debtlog/items/" + xiaoming.id, {
    method: "PUT", headers: adminHeaders,
    body: JSON.stringify({ data: Object.assign({}, xiaoming.data, { settled: "1" }) })
  });
  const view2 = (await readJson(await runApi(onRequest, env, "/api/pages", { headers: adminHeaders })))
    .pages.find(p => p.id === "debtlog");
  assert.equal(view2.items.find(it => it.id === xiaoming.id).data.settled, "1");

  // 删除一条记录。
  assert.equal((await runApi(onRequest, env, "/api/pages/debtlog/items/" + xiaoming.id, {
    method: "DELETE", headers: adminHeaders
  })).status, 200);
  const view3 = (await readJson(await runApi(onRequest, env, "/api/pages", { headers: adminHeaders })))
    .pages.find(p => p.id === "debtlog");
  assert.equal(view3.items.length, 2);
});

test("worklog data: 财务/健康数据服务端同步、按页隔离、全角色审计", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1(), ADMIN_PASSWORD: "worklog-data-admin" };
  const adminHeaders = await adminHeadersFor(onRequest, env);
  const guestToken = (await readJson(await runApi(onRequest, env, "/api/device", { method: "POST" }))).deviceToken;
  const guestHeaders = { "content-type": "application/json", "x-device-token": guestToken };

  // 访客（非站点级操作者）不能创建内置工作记录页。
  assert.equal((await runApi(onRequest, env, "/api/worklog/ensure", {
    method: "POST", headers: guestHeaders
  })).status, 403);

  // 管理员一键创建：id 固定为 worklog。
  const created = await readJson(await runApi(onRequest, env, "/api/worklog/ensure", { method: "POST", headers: adminHeaders }));
  assert.equal(created.id, "worklog");
  assert.equal(created.created, true);

  // 初始没有任何附带数据（老库升级后即为默认空对象）。
  const page0 = (await readJson(await runApi(onRequest, env, "/api/pages", { headers: adminHeaders })))
    .pages.find(p => p.id === "worklog");
  assert.ok(page0, "管理员应能看到工作记录页");
  assert.deepEqual(page0.worklogData, {});

  // 访客不能往仅管理员的工作记录页写数据。
  assert.equal((await runApi(onRequest, env, "/api/pages/worklog/worklog", {
    method: "PUT", headers: guestHeaders,
    body: JSON.stringify({ kind: "expenses", value: [], action: "add" })
  })).status, 403);

  // 未知数据类型被拒绝。
  assert.equal((await runApi(onRequest, env, "/api/pages/worklog/worklog", {
    method: "PUT", headers: adminHeaders,
    body: JSON.stringify({ kind: "hack", value: 1 })
  })).status, 400);

  // 管理员补录「1 号油费 RM5」——正是之前在浏览器本机丢失的那条。
  assert.equal((await runApi(onRequest, env, "/api/pages/worklog/worklog", {
    method: "PUT", headers: adminHeaders,
    body: JSON.stringify({ kind: "expenses", value: [{ id: "e1", date: "2027-01-01", category: "油费", amount: 5, note: "" }], action: "add", note: "油费 RM5.00（2027-01-01）" })
  })).status, 200);

  // 写入后服务端即可读到（换设备 / 换管理员都能看到同一份，杜绝丢失）。
  const page1 = (await readJson(await runApi(onRequest, env, "/api/pages", { headers: adminHeaders })))
    .pages.find(p => p.id === "worklog");
  assert.equal(page1.worklogData.expenses.length, 1);
  assert.equal(page1.worklogData.expenses[0].category, "油费");
  assert.equal(page1.worklogData.expenses[0].amount, 5);

  // upsert：同一页面同一 kind 只保留一行，重复写入不会堆积。
  await runApi(onRequest, env, "/api/pages/worklog/worklog", {
    method: "PUT", headers: adminHeaders,
    body: JSON.stringify({ kind: "expenses", value: [
      { id: "e1", date: "2027-01-01", category: "油费", amount: 5, note: "" },
      { id: "e2", date: "2027-01-02", category: "餐费", amount: 12, note: "" }
    ], action: "add" })
  });
  const rowCount = env.DB.prepare("SELECT COUNT(*) AS n FROM worklog_data WHERE page_id = 'worklog'").first();
  assert.equal(rowCount.n, 1, "同一页面同一 kind 只保留一行（upsert）");
  const page2 = (await readJson(await runApi(onRequest, env, "/api/pages", { headers: adminHeaders })))
    .pages.find(p => p.id === "worklog");
  assert.equal(page2.worklogData.expenses.length, 2);

  // 各 kind 互不影响：储蓄目标 / 存款债务各存一份。
  await runApi(onRequest, env, "/api/pages/worklog/worklog", {
    method: "PUT", headers: adminHeaders, body: JSON.stringify({ kind: "savings-goal", value: 500 })
  });
  await runApi(onRequest, env, "/api/pages/worklog/worklog", {
    method: "PUT", headers: adminHeaders, body: JSON.stringify({ kind: "finance", value: { prior: 12000, debt: 3000 } })
  });
  const page3 = (await readJson(await runApi(onRequest, env, "/api/pages", { headers: adminHeaders })))
    .pages.find(p => p.id === "worklog");
  assert.equal(page3.worklogData["savings-goal"], 500);
  assert.equal(page3.worklogData.finance.prior, 12000);
  assert.equal(page3.worklogData.finance.debt, 3000);

  // 审计留痕：每次写入都记一条 WORKLOG 日志，含操作者与动作摘要。
  const logs = (await readJson(await runApi(onRequest, env, "/api/logs", { headers: adminHeaders }))).logs;
  const worklogLogs = logs.filter(l => l.type === "WORKLOG");
  assert.ok(worklogLogs.length >= 3, "每次写入都应留下 WORKLOG 审计日志");
  assert.ok(worklogLogs.some(l => String(l.details).includes("油费") && String(l.details).includes("新增")));
  assert.ok(worklogLogs.every(l => l.operator === "管理员"));
  // 「全能审计」：日志同时留存完整数据 JSON（payload），可据此核对 / 找回数据。
  const oilLog = worklogLogs.find(l => String(l.details).includes("油费"));
  assert.ok(oilLog && oilLog.payload, "WORKLOG 日志应带完整数据 payload");
  assert.ok(oilLog.payload.includes("油费") && oilLog.payload.includes("2027-01-01"), "payload 应含完整条目");

  // 页面填报记录（含油费字段）同样全角色审计：管理员新增一条记录也留痕，且附完整数据。
  assert.equal((await runApi(onRequest, env, "/api/pages/worklog/items", {
    method: "POST", headers: adminHeaders,
    body: JSON.stringify({ data: { date: "2027-01-01", income: "73.96", fuel: "5", other: "4" } })
  })).status, 200);
  const logs2 = (await readJson(await runApi(onRequest, env, "/api/logs", { headers: adminHeaders }))).logs;
  const addLog = logs2.find(l => l.type === "ADD" && String(l.details).includes("填报记录"));
  assert.ok(addLog, "管理员新增填报记录也应记审计日志");
  assert.ok(addLog.payload && addLog.payload.includes("73.96") && addLog.payload.includes("\"fuel\":\"5\""), "填报记录日志应含全部字段的完整数据");
  // 摘要按「字段名：值」展示，便于直接阅读。
  assert.ok(String(addLog.details).includes("收入") && String(addLog.details).includes("油费"), "详情应含字段名与值");
});

test("设备上报：令牌创建、整库同步、安装/卸载事件与权限控制", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1(), ADMIN_PASSWORD: "report-admin-password" };

  const adminToken = (await readJson(await runApi(onRequest, env, "/api/admin/login", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": "192.0.2.90" },
    body: JSON.stringify({ password: "report-admin-password" })
  }))).adminToken;
  const adminHeaders = { authorization: `Bearer ${adminToken}`, "content-type": "application/json" };

  // 未登录 / 非站点级身份不能读取或管理设备。
  assert.equal((await runApi(onRequest, env, "/api/report/games")).status, 403);
  assert.equal((await runApi(onRequest, env, "/api/admin/report-devices", { headers: { authorization: "Bearer nope" } })).status, 403);
  assert.equal((await runApi(onRequest, env, "/api/admin/report-devices", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "x" })
  })).status, 403);

  // 管理员创建两台设备，各拿到一个 #R- 上报令牌。
  let response = await runApi(onRequest, env, "/api/admin/report-devices", {
    method: "POST", headers: adminHeaders, body: JSON.stringify({ name: "我的手机" })
  });
  assert.equal(response.status, 201);
  const phone = (await readJson(response)).device;
  assert.match(phone.token, /^#R-[A-Z0-9]+$/);
  assert.equal(phone.name, "我的手机");
  assert.equal(phone.gameCount, 0);

  response = await runApi(onRequest, env, "/api/admin/report-devices", {
    method: "POST", headers: adminHeaders, body: JSON.stringify({ name: "小米平板" })
  });
  const pad = (await readJson(response)).device;

  // 未登记的上报令牌被拒。
  response = await runApi(onRequest, env, "/api/report/sync", {
    method: "POST",
    headers: { "content-type": "application/json", "x-report-token": "#R-DEADBEEF00000000" },
    body: JSON.stringify({ games: [] })
  });
  assert.equal(response.status, 401);

  // 手机第一次整库上报：两个游戏，均记为「新出现」。
  const phoneHeaders = { "content-type": "application/json", "x-report-token": phone.token };
  response = await runApi(onRequest, env, "/api/report/sync", {
    method: "POST", headers: phoneHeaders,
    body: JSON.stringify({
      deviceName: "我的手机",
      games: [
        { key: "/games/A", title: "游戏 A", engine: "krkr", installed: true, coverUrl: "https://example.com/a.jpg", playtimeMs: 60000, lastPlayedAt: 1000 },
        { key: "com.example.gameb", title: "游戏 B", engine: "app", installed: true, playtimeMs: 0, lastPlayedAt: 0 }
      ]
    })
  });
  assert.equal(response.status, 200);
  let sync = await readJson(response);
  assert.equal(sync.added, 2);
  assert.equal(sync.removed, 0);
  assert.equal(sync.events, 2);

  // 平板也上报一条。
  response = await runApi(onRequest, env, "/api/report/sync", {
    method: "POST",
    headers: { "content-type": "application/json", "x-report-token": pad.token },
    body: JSON.stringify({ games: [{ key: "/games/C", title: "游戏 C", installed: true }] })
  });
  assert.equal((await readJson(response)).added, 1);

  // 手机第二次整库上报：A 消失（已卸载）、B 保留、新增 D。
  response = await runApi(onRequest, env, "/api/report/sync", {
    method: "POST", headers: phoneHeaders,
    body: JSON.stringify({
      games: [
        { key: "com.example.gameb", title: "游戏 B", engine: "app", installed: true },
        { key: "/games/D", title: "游戏 D", installed: true }
      ]
    })
  });
  sync = await readJson(response);
  assert.equal(sync.added, 1, "新出现的 D 记为新增");
  assert.equal(sync.removed, 1, "消失的 A 记为已卸载");
  assert.equal(sync.updated, 1);

  // 汇总游戏库：A 仍是记录但 installed=false，且带封面与设备名。
  response = await runApi(onRequest, env, "/api/report/games", { headers: adminHeaders });
  const games = (await readJson(response)).games;
  const byKey = Object.fromEntries(games.map(game => [game.key, game]));
  assert.equal(byKey["/games/A"].installed, false, "已卸载的游戏仍在记录但标为未安装");
  assert.equal(byKey["/games/A"].deviceName, "我的手机");
  assert.equal(byKey["/games/A"].coverUrl, "https://example.com/a.jpg");
  assert.equal(byKey["com.example.gameb"].installed, true);
  assert.equal(byKey["/games/C"].deviceName, "小米平板");

  // installed=1 过滤掉已卸载；q 按游戏名搜索。
  const onlyInstalled = (await readJson(await runApi(onRequest, env, "/api/report/games?installed=1", { headers: adminHeaders }))).games;
  assert.equal(onlyInstalled.some(game => game.key === "/games/A"), false);
  const searched = (await readJson(await runApi(onRequest, env, "/api/report/games?q=%E6%B8%B8%E6%88%8F%20D", { headers: adminHeaders }))).games;
  assert.deepEqual(searched.map(game => game.key), ["/games/D"]);

  // 安装 / 卸载历史：应含 A 的 uninstalled 与 D 的 installed。
  const events = (await readJson(await runApi(onRequest, env, "/api/report/events", { headers: adminHeaders }))).events;
  assert.ok(events.some(event => event.type === "uninstalled" && event.key === "/games/A"), "应记录卸载事件");
  assert.ok(events.some(event => event.type === "installed" && event.key === "/games/D"), "应记录新增事件");

  // 设备列表：统计游戏数与在装数。
  const devices = (await readJson(await runApi(onRequest, env, "/api/admin/report-devices", { headers: adminHeaders }))).devices;
  const phoneRow = devices.find(device => device.id === phone.id);
  assert.equal(phoneRow.gameCount, 3, "A/B/D 都在手机的记录里");
  assert.equal(phoneRow.installedCount, 2, "A 已卸载，只剩 B/D 在装");

  // 停用后该令牌的上报被拒；重新启用后恢复。
  response = await runApi(onRequest, env, `/api/admin/report-devices/${phone.id}`, {
    method: "PUT", headers: adminHeaders, body: JSON.stringify({ enabled: false })
  });
  assert.equal(response.status, 200);
  assert.equal((await runApi(onRequest, env, "/api/report/sync", {
    method: "POST", headers: phoneHeaders, body: JSON.stringify({ games: [] })
  })).status, 403);

  // 重新生成令牌后，旧令牌失效、新令牌可用。
  response = await runApi(onRequest, env, `/api/admin/report-devices/${phone.id}`, {
    method: "PUT", headers: adminHeaders, body: JSON.stringify({ enabled: true, regenerateToken: true })
  });
  const rotated = (await readJson(response)).device;
  assert.notEqual(rotated.token, phone.token);
  assert.equal((await runApi(onRequest, env, "/api/report/sync", {
    method: "POST", headers: phoneHeaders, body: JSON.stringify({ games: [] })
  })).status, 401, "旧令牌应失效");
  assert.equal((await runApi(onRequest, env, "/api/report/sync", {
    method: "POST",
    headers: { "content-type": "application/json", "x-report-token": rotated.token },
    body: JSON.stringify({ games: [{ key: "/games/D", title: "游戏 D", installed: true }] })
  })).status, 200, "新令牌可用");

  // 删除设备会一并清掉它的游戏与事件。
  assert.equal((await runApi(onRequest, env, `/api/admin/report-devices/${phone.id}`, {
    method: "DELETE", headers: adminHeaders
  })).status, 200);
  const afterDelete = (await readJson(await runApi(onRequest, env, "/api/report/games", { headers: adminHeaders }))).games;
  assert.equal(afterDelete.some(game => game.deviceId === phone.id), false, "删除设备后其游戏记录一并移除");
});

test("游戏库：设备绑定归属页面、网页人工标注不被上报覆盖", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1(), ADMIN_PASSWORD: "library-admin-password" };
  const adminHeaders = await adminHeadersFor(onRequest, env);

  // 管理员先建一个自定义页面，用于把设备游戏库归属过去。
  const pageResp = await runApi(onRequest, env, "/api/pages", {
    method: "POST", headers: adminHeaders, body: JSON.stringify({ title: "我的游戏库", access: "public" })
  });
  const pageId = (await readJson(pageResp)).id;

  // 创建一台设备并整库上报两条游戏。
  const device = (await readJson(await runApi(onRequest, env, "/api/admin/report-devices", {
    method: "POST", headers: adminHeaders, body: JSON.stringify({ name: "测试机" })
  }))).device;
  const deviceHeaders = { "content-type": "application/json", "x-report-token": device.token };
  await runApi(onRequest, env, "/api/report/sync", {
    method: "POST", headers: deviceHeaders,
    body: JSON.stringify({
      deviceName: "测试机",
      games: [
        { key: "/games/A", title: "游戏 A", engine: "krkr", installed: true },
        { key: "/games/B", title: "游戏 B", installed: true }
      ]
    })
  });

  // 设备端读取可选页面（默认归属主页面），再把自己绑定到自定义页面。
  let pagesResp = await runApi(onRequest, env, "/api/report/pages", { headers: { "x-report-token": device.token } });
  assert.equal(pagesResp.status, 200);
  let pagesInfo = await readJson(pagesResp);
  assert.equal(pagesInfo.pageId, "main");
  assert.ok(pagesInfo.pages.some(p => p.id === pageId), "可选页面里应含刚建的自定义页面");

  assert.equal((await runApi(onRequest, env, "/api/report/pages", {
    method: "PUT", headers: deviceHeaders, body: JSON.stringify({ pageId })
  })).status, 200);
  assert.equal((await readJson(await runApi(onRequest, env, "/api/report/pages", { headers: { "x-report-token": device.token } }))).pageId, pageId);

  // 绑定不存在的页面被拒；缺令牌被拒。
  assert.equal((await runApi(onRequest, env, "/api/report/pages", {
    method: "PUT", headers: deviceHeaders, body: JSON.stringify({ pageId: "no-such-page" })
  })).status, 400);
  assert.equal((await runApi(onRequest, env, "/api/report/pages")).status, 401);

  // 页面级筛选：游戏已随设备归到自定义页面，主页面查不到，自定义页面能查到。
  const onCustom = (await readJson(await runApi(onRequest, env, `/api/report/games?page=${pageId}`, { headers: adminHeaders }))).games;
  assert.equal(onCustom.length, 2);
  assert.equal(onCustom[0].pageId, pageId);
  const onMain = (await readJson(await runApi(onRequest, env, "/api/report/games?page=main", { headers: adminHeaders }))).games;
  assert.equal(onMain.length, 0);

  // 人工标注：写状态 / 评分 / 备注 / 评价。
  const gameA = onCustom.find(game => game.key === "/games/A");
  let updateResp = await runApi(onRequest, env, `/api/report/games/${gameA.id}`, {
    method: "PUT", headers: adminHeaders,
    body: JSON.stringify({ tags: ["cleared"], rating: 9, note: "上周通关", review: "剧情很强" })
  });
  assert.equal(updateResp.status, 200);
  assert.equal((await readJson(updateResp)).pageId, pageId);

  // 非法标签被忽略；超范围评分被夹到 0–10。
  await runApi(onRequest, env, `/api/report/games/${gameA.id}`, {
    method: "PUT", headers: adminHeaders, body: JSON.stringify({ tags: ["不存在的标签"], rating: 99 })
  });
  let annotated = (await readJson(await runApi(onRequest, env, `/api/report/games?page=${pageId}`, { headers: adminHeaders }))).games.find(g => g.id === gameA.id);
  assert.deepEqual(annotated.tags, []);
  assert.equal(annotated.rating, 10);

  // 一条游戏可同时打多个标签；随后设备再次整库上报：标注字段不被覆盖。
  await runApi(onRequest, env, `/api/report/games/${gameA.id}`, {
    method: "PUT", headers: adminHeaders, body: JSON.stringify({ tags: ["cleared", "uninstalled"], note: "上周通关", review: "剧情很强", rating: 9 })
  });
  await runApi(onRequest, env, "/api/report/sync", {
    method: "POST", headers: deviceHeaders,
    body: JSON.stringify({ games: [{ key: "/games/A", title: "游戏 A 改名", installed: false }] })
  });
  annotated = (await readJson(await runApi(onRequest, env, `/api/report/games?page=${pageId}`, { headers: adminHeaders }))).games.find(g => g.id === gameA.id);
  assert.equal(annotated.title, "游戏 A 改名", "上报字段照常更新");
  assert.deepEqual(annotated.tags, ["cleared", "uninstalled"], "人工标签不被上报覆盖，且可同时多个");
  assert.equal(annotated.note, "上周通关");
  assert.equal(annotated.review, "剧情很强");
  assert.equal(annotated.rating, 9);

  // 按标签筛选（命中任一即显示）+ 不存在的游戏 id。
  const clearedOnly = (await readJson(await runApi(onRequest, env, `/api/report/games?page=${pageId}&tag=cleared`, { headers: adminHeaders }))).games;
  assert.deepEqual(clearedOnly.map(g => g.id), [gameA.id]);
  const anyOfTags = (await readJson(await runApi(onRequest, env, `/api/report/games?page=${pageId}&tag=uninstalled,playing`, { headers: adminHeaders }))).games;
  assert.deepEqual(anyOfTags.map(g => g.id), [gameA.id], "多标签筛选命中任一即显示");
  const noTagMatch = (await readJson(await runApi(onRequest, env, `/api/report/games?page=${pageId}&tag=playing`, { headers: adminHeaders }))).games;
  assert.equal(noTagMatch.length, 0, "没有该标签的游戏不返回");
  assert.equal((await runApi(onRequest, env, "/api/report/games/nope", {
    method: "PUT", headers: adminHeaders, body: JSON.stringify({ tags: ["cleared"] })
  })).status, 404);

  // 移除（隐藏）扫描错误 / 非游戏的条目：软删除后默认不再出现，hidden=1 可见，可恢复。
  assert.equal((await runApi(onRequest, env, `/api/report/games/${gameA.id}`, {
    method: "DELETE", headers: adminHeaders
  })).status, 200);
  let visible = (await readJson(await runApi(onRequest, env, `/api/report/games?page=${pageId}`, { headers: adminHeaders }))).games;
  assert.equal(visible.some(g => g.id === gameA.id), false, "移除后默认不可见");
  const hiddenList = (await readJson(await runApi(onRequest, env, `/api/report/games?page=${pageId}&hidden=1`, { headers: adminHeaders }))).games;
  assert.equal(hiddenList.find(g => g.id === gameA.id).hidden, true, "hidden=1 能看到被移除的条目且带隐藏标记");
  // 上报同步不应把隐藏标记覆盖掉（否则整库上报会「复活」被移除的条目）。
  await runApi(onRequest, env, "/api/report/sync", {
    method: "POST", headers: deviceHeaders,
    body: JSON.stringify({ games: [{ key: "/games/A", title: "游戏 A 改名", installed: true }] })
  });
  visible = (await readJson(await runApi(onRequest, env, `/api/report/games?page=${pageId}`, { headers: adminHeaders }))).games;
  assert.equal(visible.some(g => g.id === gameA.id), false, "再次上报也不会复活已移除的条目");
  // 恢复：hidden=false 后重新可见。
  await runApi(onRequest, env, `/api/report/games/${gameA.id}`, {
    method: "PUT", headers: adminHeaders, body: JSON.stringify({ hidden: false })
  });
  visible = (await readJson(await runApi(onRequest, env, `/api/report/games?page=${pageId}`, { headers: adminHeaders }))).games;
  assert.equal(visible.some(g => g.id === gameA.id), true, "恢复后重新可见");
  assert.equal((await runApi(onRequest, env, "/api/report/games/nope", { method: "DELETE", headers: adminHeaders })).status, 404);
});

test("网站端手动添加游戏：录入 / 改名，且虚拟设备不出现在设备列表", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1(), ADMIN_PASSWORD: "manual-admin-password" };
  const adminToken = (await readJson(await runApi(onRequest, env, "/api/admin/login", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": "192.0.2.91" },
    body: JSON.stringify({ password: "manual-admin-password" })
  }))).adminToken;
  const adminHeaders = { authorization: `Bearer ${adminToken}`, "content-type": "application/json" };

  // 未登录不能添加；缺游戏名 → 400。
  assert.equal((await runApi(onRequest, env, "/api/report/games", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: "x" })
  })).status, 403);
  assert.equal((await runApi(onRequest, env, "/api/report/games", {
    method: "POST", headers: adminHeaders, body: JSON.stringify({ title: "   " })
  })).status, 400);

  // 正常添加：默认落到主页面，可带多个标签。
  const created = await readJson(await runApi(onRequest, env, "/api/report/games", {
    method: "POST", headers: adminHeaders,
    body: JSON.stringify({ title: "手动新游戏", tags: ["playing", "cleared"], rating: 8, note: "待玩" })
  }));
  assert.equal(created.pageId, "main");

  const manual = (await readJson(await runApi(onRequest, env, "/api/report/games?page=main", { headers: adminHeaders }))).games.find(g => g.id === created.gameId);
  assert.ok(manual, "应在主页面游戏库里看到手动添加的游戏");
  assert.equal(manual.title, "手动新游戏");
  assert.deepEqual(manual.tags, ["playing", "cleared"]);
  assert.equal(manual.rating, 8);
  assert.equal(manual.note, "待玩");
  assert.match(manual.key, /^manual:/);

  // 手动添加的条目可以改名字。
  assert.equal((await runApi(onRequest, env, `/api/report/games/${created.gameId}`, {
    method: "PUT", headers: adminHeaders, body: JSON.stringify({ title: "手动新游戏（改名）" })
  })).status, 200);
  let after = (await readJson(await runApi(onRequest, env, "/api/report/games?page=main", { headers: adminHeaders }))).games.find(g => g.id === created.gameId);
  assert.equal(after.title, "手动新游戏（改名）");

  // 「手动添加」虚拟设备不出现在设备列表里。
  const devices = (await readJson(await runApi(onRequest, env, "/api/admin/report-devices", { headers: adminHeaders }))).devices;
  assert.equal(devices.some(d => String(d.id).startsWith("manual:")), false);

  // 设备上报的游戏不允许在网页改名字（以手机为准）。
  const dev = (await readJson(await runApi(onRequest, env, "/api/admin/report-devices", {
    method: "POST", headers: adminHeaders, body: JSON.stringify({ name: "手机" })
  }))).device;
  await runApi(onRequest, env, "/api/report/sync", {
    method: "POST", headers: { "content-type": "application/json", "x-report-token": dev.token },
    body: JSON.stringify({ games: [{ key: "/games/X", title: "上报游戏", installed: true }] })
  });
  const reported = (await readJson(await runApi(onRequest, env, "/api/report/games?page=main", { headers: adminHeaders }))).games.find(g => g.key === "/games/X");
  assert.equal((await runApi(onRequest, env, `/api/report/games/${reported.id}`, {
    method: "PUT", headers: adminHeaders, body: JSON.stringify({ title: "网页改名" })
  })).status, 400);
});

test("封面代理只放行白名单图床并同源转发图片", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1(), ADMIN_PASSWORD: "cover-admin-password" };
  const cover = value => "/api/report/cover?u=" + encodeURIComponent(value);

  // 非法地址 / 非 https / 非白名单图床一律拒绝。
  assert.equal((await runApi(onRequest, env, cover("not-a-url"))).status, 400);
  assert.equal((await runApi(onRequest, env, cover("http://t.vndb.org/cv/1.jpg"))).status, 403);
  assert.equal((await runApi(onRequest, env, cover("https://evil.example/x.jpg"))).status, 403);

  const originalFetch = globalThis.fetch;
  try {
    // 白名单图床：转发的正是该地址，且带缓存头。
    globalThis.fetch = async url => {
      assert.equal(String(url), "https://t.vndb.org/cv/12/345.jpg");
      return new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { "content-type": "image/jpeg" } });
    };
    const ok = await runApi(onRequest, env, cover("https://t.vndb.org/cv/12/345.jpg"));
    assert.equal(ok.status, 200);
    assert.equal(ok.headers.get("content-type"), "image/jpeg");
    assert.match(ok.headers.get("cache-control") || "", /max-age/);
    // 上游返回非图片内容 → 415。
    globalThis.fetch = async () => new Response("nope", { status: 200, headers: { "content-type": "text/html" } });
    assert.equal((await runApi(onRequest, env, cover("https://lain.bgm.tv/x.jpg"))).status, 415);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("网站端按名字搜封面：多源归一化，且手挑封面不被上报同步覆盖", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1(), ADMIN_PASSWORD: "search-admin-password" };
  const adminToken = (await readJson(await runApi(onRequest, env, "/api/admin/login", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": "192.0.2.92" },
    body: JSON.stringify({ password: "search-admin-password" })
  }))).adminToken;
  const adminHeaders = { authorization: `Bearer ${adminToken}`, "content-type": "application/json" };

  // 未登录 / 缺参数 / 未知来源一律拒绝。
  assert.equal((await runApi(onRequest, env, "/api/report/cover-search?q=x")).status, 403);
  assert.equal((await runApi(onRequest, env, "/api/report/cover-search", { headers: adminHeaders })).status, 400);
  assert.equal((await runApi(onRequest, env, "/api/report/cover-search?source=nope&q=x", { headers: adminHeaders })).status, 400);

  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async url => {
      assert.match(String(url), /api\.nextmoe\.dev\/v2\/catalog\/works/);
      return new Response(JSON.stringify({
        items: [
          { display_name: "千恋万花", cover: { url: "https://image.kungal.iloveren.link/cv/1.webp", source: "vndb" } },
          { display_name: "没有封面", cover: null }
        ]
      }), { status: 200, headers: { "content-type": "application/json" } });
    };
    const search = await readJson(await runApi(onRequest, env, "/api/report/cover-search?source=nextmoe&q=%E5%8D%83%E6%81%8B", { headers: adminHeaders }));
    assert.equal(search.source, "nextmoe");
    assert.equal(search.items.length, 1, "没封面的条目应被过滤");
    assert.equal(search.items[0].coverUrl, "https://image.kungal.iloveren.link/cv/1.webp");
    assert.equal(search.items[0].title, "千恋万花");
  } finally {
    globalThis.fetch = originalFetch;
  }

  // 手机上报一条游戏 → 网页手动挑封面（cover_override）→ 再次上报不同封面，手挑的封面不被覆盖。
  const dev = (await readJson(await runApi(onRequest, env, "/api/admin/report-devices", {
    method: "POST", headers: adminHeaders, body: JSON.stringify({ name: "手机" })
  }))).device;
  const phoneHeaders = { "content-type": "application/json", "x-report-token": dev.token };
  await runApi(onRequest, env, "/api/report/sync", {
    method: "POST", headers: phoneHeaders,
    body: JSON.stringify({ games: [{ key: "/games/Y", title: "测试游戏", installed: true, coverUrl: "https://t.vndb.org/cv/old.jpg" }] })
  });
  const game = (await readJson(await runApi(onRequest, env, "/api/report/games?page=main", { headers: adminHeaders }))).games.find(g => g.key === "/games/Y");
  assert.equal(game.coverUrl, "https://t.vndb.org/cv/old.jpg");
  assert.equal(game.coverOverridden, false);

  const picked = "https://image.kungal.iloveren.link/cv/picked.webp";
  assert.equal((await runApi(onRequest, env, `/api/report/games/${game.id}`, {
    method: "PUT", headers: adminHeaders, body: JSON.stringify({ coverUrl: picked })
  })).status, 200);
  let after = (await readJson(await runApi(onRequest, env, "/api/report/games?page=main", { headers: adminHeaders }))).games.find(g => g.id === game.id);
  assert.equal(after.coverUrl, picked);
  assert.equal(after.coverOverridden, true);

  await runApi(onRequest, env, "/api/report/sync", {
    method: "POST", headers: phoneHeaders,
    body: JSON.stringify({ games: [{ key: "/games/Y", title: "测试游戏", installed: true, coverUrl: "https://t.vndb.org/cv/new.jpg" }] })
  });
  after = (await readJson(await runApi(onRequest, env, "/api/report/games?page=main", { headers: adminHeaders }))).games.find(g => g.id === game.id);
  assert.equal(after.coverUrl, picked, "手挑封面不应被上报同步覆盖");

  // 清空 → 恢复为上报封面。
  assert.equal((await runApi(onRequest, env, `/api/report/games/${game.id}`, {
    method: "PUT", headers: adminHeaders, body: JSON.stringify({ coverUrl: "" })
  })).status, 200);
  after = (await readJson(await runApi(onRequest, env, "/api/report/games?page=main", { headers: adminHeaders }))).games.find(g => g.id === game.id);
  assert.equal(after.coverUrl, "https://t.vndb.org/cv/new.jpg");
  assert.equal(after.coverOverridden, false);

  // 非 https 的封面地址被拒。
  assert.equal((await runApi(onRequest, env, `/api/report/games/${game.id}`, {
    method: "PUT", headers: adminHeaders, body: JSON.stringify({ coverUrl: "http://x/y.jpg" })
  })).status, 400);
});

test("网站端自动补全封面：多源择优，且不覆盖手机上报的封面", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1(), ADMIN_PASSWORD: "autofill-admin-password" };
  const adminToken = (await readJson(await runApi(onRequest, env, "/api/admin/login", {
    method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": "192.0.2.93" },
    body: JSON.stringify({ password: "autofill-admin-password" })
  }))).adminToken;
  const adminHeaders = { authorization: `Bearer ${adminToken}`, "content-type": "application/json" };

  // 未登录不可用。
  assert.equal((await runApi(onRequest, env, "/api/report/cover-autofill", {
    method: "POST", headers: { "content-type": "application/json" }, body: "{}"
  })).status, 403);

  const dev = (await readJson(await runApi(onRequest, env, "/api/admin/report-devices", {
    method: "POST", headers: adminHeaders, body: JSON.stringify({ name: "手机" })
  }))).device;
  const phoneHeaders = { "content-type": "application/json", "x-report-token": dev.token };
  await runApi(onRequest, env, "/api/report/sync", {
    method: "POST", headers: phoneHeaders,
    body: JSON.stringify({ games: [
      { key: "/games/N", title: "千恋万花", installed: true },                                     // 无封面 → 应被自动补
      { key: "/games/H", title: "已有封面", installed: true, coverUrl: "https://t.vndb.org/cv/has.jpg" } // 有封面 → 不动
    ] })
  });

  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async input => {
      const url = String(input);
      if (url.includes("api.nextmoe.dev")) {
        return new Response(JSON.stringify({ items: [
          { display_name: "千恋＊万花", cover: { url: "https://image.kungal.iloveren.link/cv/best.webp", width: 600, height: 900, source: "vndb" } }
        ] }), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (url.includes("api.vndb.org")) {
        return new Response(JSON.stringify({ results: [{ title: "千恋万花", image: { url: "https://t.vndb.org/cv/vndb.jpg" } }] }), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (url.includes("api.bgm.tv")) {
        return new Response(JSON.stringify({ data: [{ name: "千恋万花", images: { large: "https://lain.bgm.tv/cv/bgm.jpg" } }] }), { status: 200, headers: { "content-type": "application/json" } });
      }
      // Steam 返回不相干条目，相似度不足应被淘汰。
      return new Response(JSON.stringify({ items: [{ id: 1, name: "Totally Different Game" }] }), { status: 200, headers: { "content-type": "application/json" } });
    };

    const result = await readJson(await runApi(onRequest, env, "/api/report/cover-autofill", {
      method: "POST", headers: adminHeaders, body: JSON.stringify({})
    }));
    assert.equal(result.processed, 1, "只处理「没有封面」的那一条");
    assert.equal(result.filled.length, 1);
    assert.equal(result.filled[0].source, "nextmoe", "同名同分辨率时优先未萌（聚合）");

    let games = (await readJson(await runApi(onRequest, env, "/api/report/games?page=main", { headers: adminHeaders }))).games;
    const filledGame = games.find(g => g.key === "/games/N");
    assert.equal(filledGame.coverUrl, "https://image.kungal.iloveren.link/cv/best.webp");
    assert.ok(filledGame.coverAuto, "应记为自动封面");
    assert.equal(filledGame.coverOverridden, false);
    const hasGame = games.find(g => g.key === "/games/H");
    assert.equal(hasGame.coverUrl, "https://t.vndb.org/cv/has.jpg", "已有封面的游戏不受影响");
    assert.equal(hasGame.coverAuto, "");

    // 再跑一次：已补过的不再重复处理。
    const again = await readJson(await runApi(onRequest, env, "/api/report/cover-autofill", { method: "POST", headers: adminHeaders, body: JSON.stringify({}) }));
    assert.equal(again.processed, 0);

    // 手机后来上报真封面：优先显示手机封面，自动封面让位。
    await runApi(onRequest, env, "/api/report/sync", {
      method: "POST", headers: phoneHeaders,
      body: JSON.stringify({ games: [{ key: "/games/N", title: "千恋万花", installed: true, coverUrl: "https://t.vndb.org/cv/phone.jpg" }] })
    });
    games = (await readJson(await runApi(onRequest, env, "/api/report/games?page=main", { headers: adminHeaders }))).games;
    const afterSync = games.find(g => g.key === "/games/N");
    assert.equal(afterSync.coverUrl, "https://t.vndb.org/cv/phone.jpg");
    assert.equal(afterSync.coverAuto, "", "手机封面存在时不再显示自动封面");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("签名密钥保险箱：仅站点级身份可读写、加密存放、可清除", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1(), ADMIN_PASSWORD: "vault-admin-password" };

  // 未登录 / 无令牌：一律 403。
  assert.equal((await runApi(onRequest, env, "/api/admin/signing-key")).status, 403);
  assert.equal((await runApi(onRequest, env, "/api/admin/signing-key", {
    method: "PUT", headers: { "content-type": "application/json" },
    body: JSON.stringify({ keystoreBase64: "AAAA" })
  })).status, 403);

  const adminHeaders = await adminHeadersFor(onRequest, env, "vault-admin-password");

  // 初始未配置。
  assert.deepEqual(await readJson(await runApi(onRequest, env, "/api/admin/signing-key", { headers: adminHeaders })), { configured: false });

  // 保存：keyPassword 缺省时回落为 storePassword。
  const keystoreBase64 = Buffer.from("fake-keystore-bytes").toString("base64");
  assert.equal((await runApi(onRequest, env, "/api/admin/signing-key", {
    method: "PUT", headers: adminHeaders,
    body: JSON.stringify({ keyAlias: "galcollector", storePassword: "s3cret-pass", keystoreBase64 })
  })).status, 200);

  const vault = await readJson(await runApi(onRequest, env, "/api/admin/signing-key", { headers: adminHeaders }));
  assert.equal(vault.configured, true);
  assert.equal(vault.keyAlias, "galcollector");
  assert.equal(vault.storePassword, "s3cret-pass");
  assert.equal(vault.keyPassword, "s3cret-pass", "keyPassword 缺省时应回落为 storePassword");
  assert.equal(vault.keystoreBase64, keystoreBase64);

  // 落库内容必须加密：不得出现明文口令或明文密钥内容。
  const row = env.DB.prepare("SELECT value FROM settings WHERE key = 'signingKeyVault'").first();
  assert.ok(row && String(row.value).startsWith("enc:"), "保险箱应加密存放");
  assert.equal(String(row.value).includes("s3cret-pass"), false, "不得出现明文口令");
  assert.equal(String(row.value).includes(keystoreBase64), false, "不得出现明文密钥内容");

  // 非 base64 的密钥内容被拒。
  assert.equal((await runApi(onRequest, env, "/api/admin/signing-key", {
    method: "PUT", headers: adminHeaders,
    body: JSON.stringify({ storePassword: "x", keystoreBase64: "not base64!!" })
  })).status, 400);

  // 清除后回到未配置。
  assert.equal((await runApi(onRequest, env, "/api/admin/signing-key", { method: "DELETE", headers: adminHeaders })).status, 200);
  assert.deepEqual(await readJson(await runApi(onRequest, env, "/api/admin/signing-key", { headers: adminHeaders })), { configured: false });

  // 不支持的 method。
  assert.equal((await runApi(onRequest, env, "/api/admin/signing-key", { method: "PATCH", headers: adminHeaders })).status, 405);
});

test("page blocks: created with all types, sanitized and returned", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1(), ADMIN_PASSWORD: "blocks-admin-1" };
  const adminHeaders = await adminHeadersFor(onRequest, env);

  const page = await readJson(await runApi(onRequest, env, "/api/pages", {
    method: "POST", headers: adminHeaders,
    body: JSON.stringify({ title: "通用模块页", access: "public" })
  }));

  // 六种合法类型 + 若干非法项：未知 type、非法 / 重复 id、超长 title、超量 items。
  const saved = await runApi(onRequest, env, `/api/pages/${page.id}`, {
    method: "PUT", headers: adminHeaders,
    body: JSON.stringify({
      blocks: [
        { id: "b1", type: "todo", title: "待办", config: {
          items: Array.from({ length: 105 }, (_, i) => ({ id: `t${i}`, text: "x".repeat(130), done: i % 2 === 0 }))
        } },
        { id: "b2", type: "counter", title: "打卡", config: { unit: "u".repeat(20), value: -3.5, note: "n".repeat(200), bogus: 1 } },
        { id: "b3", type: "form", title: "表单", config: {
          fields: [
            { key: "name", label: "姓名", type: "text" },
            { key: "score", label: "分数", type: "number" },
            { key: "bad key!", label: "x", type: "select" },
            { key: "level", label: "等级", type: "select", options: ["A", "B"] }
          ],
          records: [{ id: "rec1", at: "not-a-number", values: { name: "甲", score: 5, extra: "z" } }]
        } },
        { id: "b4", type: "notes", title: "笔记", config: { text: "y".repeat(2100) } },
        { id: "b5", type: "links", title: "链接", config: { items: [{ id: "l1", label: "站", url: "https://a", icon: "fa-link!!" }] } },
        { id: "b6", type: "table", title: "表", config: {
          columns: [{ key: "c1", label: "列1" }],
          rows: [{ id: "r1", cells: { c1: "v", nope: "z" } }]
        } },
        { id: "BAD ID!", type: "todo", title: "非法id", config: {} },
        { id: "b1", type: "notes", title: "重复id", config: {} },
        { id: "b7", type: "unknown-type", title: "未知", config: {} },
        { id: "b8", type: "notes", title: "T".repeat(80), config: { text: "ok" } }
      ]
    })
  });
  assert.equal(saved.status, 200, "管理员应能保存本页通用模块");

  // 「全能审计」：保存本页时新增的模块（含模板）及其全部配置都会被记入审计日志。
  const saveLogs = (await readJson(await runApi(onRequest, env, "/api/logs", { headers: adminHeaders }))).logs;
  const blockLog = saveLogs.find(l => l.type === "EDIT" && String(l.clan).includes("通用模块页") && String(l.payload).includes("addedBlocks"));
  assert.ok(blockLog, "保存本页设置应记录新增模块");
  const blockPayload = JSON.parse(blockLog.payload);
  assert.ok(Array.isArray(blockPayload.addedBlocks) && blockPayload.addedBlocks.length >= 6, "应记录新增模块的全部数据");
  assert.ok(String(blockLog.details).includes("新增模块"), "详情应提示新增模块数量");

  const view = await readJson(await runApi(onRequest, env, "/api/pages", { headers: adminHeaders }));
  const pageView = view.pages.find(p => p.id === page.id);
  assert.equal(pageView.title, "通用模块页", "只改通用模块不应清掉标题");

  const blocks = pageView.blocks;
  // 未知类型被丢、重复 id 去重后：6 种类型 + 非法 id 修复项 + 超长标题项 = 8。
  assert.equal(blocks.length, 8, "未知类型丢弃、重复 id 去重");
  const WHITELIST = ["todo", "counter", "form", "notes", "links", "table"];
  assert.ok(blocks.every(b => WHITELIST.includes(b.type)), "只保留白名单类型");
  assert.ok(blocks.every(b => /^[A-Za-z0-9_-]{1,40}$/.test(b.id)), "所有模块 id 均合法");

  // todo：items 截断到 100，text 截断到 120，done 转 boolean。
  const todo = blocks.find(b => b.title === "待办");
  assert.equal(todo.type, "todo");
  assert.equal(todo.config.items.length, 100, "todo items 截断到 100");
  assert.equal(todo.config.items[0].text.length, 120, "todo text 截断到 120");
  assert.equal(typeof todo.config.items[0].done, "boolean");

  // counter：unit <=12、note <=120，value 允许负数。
  const counter = blocks.find(b => b.type === "counter");
  assert.equal(counter.config.unit.length, 12);
  assert.equal(counter.config.note.length, 120);
  assert.equal(counter.config.value, -3.5);
  assert.equal("bogus" in counter.config, false, "未知 config 字段被忽略");

  // form：非法 key 字段被丢、type 回落、records 仅保留已定义字段、at 非法则用当前时间。
  const form = blocks.find(b => b.type === "form");
  assert.deepEqual(form.config.fields.map(f => f.key), ["name", "score", "level"]);
  assert.equal(form.config.fields[2].type, "select");
  assert.deepEqual(form.config.fields[2].options, ["A", "B"]);
  const rec = form.config.records[0];
  assert.deepEqual(rec.values, { name: "甲", score: "5" }, "仅保留已定义字段并转字符串");
  assert.equal(typeof rec.at, "number");
  assert.equal(Number.isNaN(rec.at), false);

  // notes：text 截断到 2000。
  const notes = blocks.find(b => b.title === "笔记");
  assert.equal(notes.config.text.length, 2000);

  // links：icon 只保留 [A-Za-z0-9-]。
  const links = blocks.find(b => b.type === "links");
  assert.equal(links.config.items[0].icon, "fa-link");

  // table：cells 仅保留已定义列。
  const table = blocks.find(b => b.type === "table");
  assert.deepEqual(table.config.rows[0].cells, { c1: "v" }, "cells 仅保留在 columns 里的 key");

  // 非法 id 被重新生成为 "b_" + randomHex(4)。
  const regen = blocks.find(b => b.title === "非法id");
  assert.match(regen.id, /^b_[0-9a-f]+$/, "非法 id 重新生成");

  // 超长 title 裁剪到 60。
  const longTitle = blocks.find(b => b.config.text === "ok");
  assert.equal(longTitle.title.length, 60, "超长 title 裁剪到 60");
});

test("page blocks: guest cannot write; mainBlocks via settings round-trip", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1(), ADMIN_PASSWORD: "blocks-admin-2" };
  const adminHeaders = await adminHeadersFor(onRequest, env);

  const page = await readJson(await runApi(onRequest, env, "/api/pages", {
    method: "POST", headers: adminHeaders,
    body: JSON.stringify({ title: "公开块页", access: "public" })
  }));

  // 访客（设备令牌）无权写本页 blocks。
  const token = (await readJson(await runApi(onRequest, env, "/api/device", { method: "POST" }))).deviceToken;
  const denied = await runApi(onRequest, env, `/api/pages/${page.id}`, {
    method: "PUT",
    headers: { "content-type": "application/json", "x-device-token": token },
    body: JSON.stringify({ blocks: [{ id: "x", type: "notes", title: "n", config: { text: "hi" } }] })
  });
  assert.equal(denied.status, 403, "访客不能写本页 blocks");

  // 管理员配置主界面通用模块：含未知类型、重复 id、非法 id、超长 title，均应被清洗。
  const savedSets = await runApi(onRequest, env, "/api/settings", {
    method: "PUT", headers: adminHeaders,
    body: JSON.stringify({ mainBlocks: [
      { id: "mb1", type: "counter", title: "计数", config: { unit: "次", value: 7, note: "" } },
      { id: "mb1", type: "notes", title: "重复", config: {} },
      { id: "bad!", type: "links", title: "L".repeat(90), config: { items: [] } },
      { id: "mbX", type: "nope", config: {} }
    ] })
  });
  assert.equal(savedSets.status, 200, "管理员应能保存主界面通用模块");

  const state = await readJson(await runApi(onRequest, env, "/api/state?full=1", { headers: adminHeaders }));
  const mb = state.meta.mainBlocks;
  assert.equal(mb.length, 2, "未知类型被丢弃、重复 id 去重");
  assert.ok(mb.every(b => /^[A-Za-z0-9_-]{1,40}$/.test(b.id)));
  assert.equal(mb[0].type, "counter");
  assert.equal(mb[0].config.value, 7);
  assert.equal(mb[1].type, "links");
  assert.equal(mb[1].title.length, 60, "超长标题裁剪到 60");

  // 云端持久化：重新取一次仍拿到同一份主界面模块。
  const again = await readJson(await runApi(onRequest, env, "/api/state?full=1", { headers: adminHeaders }));
  assert.deepEqual(again.meta.mainBlocks, mb);
});

test("page blocks: progress/gallery/stats/rich sanitized", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1(), ADMIN_PASSWORD: "blocks-admin-3" };
  const adminHeaders = await adminHeadersFor(onRequest, env);

  const page = await readJson(await runApi(onRequest, env, "/api/pages", {
    method: "POST", headers: adminHeaders,
    body: JSON.stringify({ title: "新模块页", access: "public" })
  }));

  const saved = await runApi(onRequest, env, `/api/pages/${page.id}`, {
    method: "PUT", headers: adminHeaders,
    body: JSON.stringify({ blocks: [
      { id: "p1", type: "progress", title: "目标", config: {
        items: Array.from({ length: 35 }, (_, i) => ({ id: `p${i}`, label: "L".repeat(80), value: i, max: 10 }))
      } },
      { id: "g1", type: "gallery", title: "图集", config: {
        items: [{ id: "g", url: "https://x/y.png", caption: "c".repeat(120) }]
      } },
      { id: "s1", type: "stats", title: "看板", config: {
        items: [{ id: "s", label: "a".repeat(60), value: "v".repeat(90) }]
      } },
      { id: "r1", type: "rich", title: "图文", config: { text: "t".repeat(5000) } }
    ] })
  });
  assert.equal(saved.status, 200, "管理员应能保存新增类型的模块");

  const view = await readJson(await runApi(onRequest, env, "/api/pages", { headers: adminHeaders }));
  const blocks = view.pages.find(p => p.id === page.id).blocks;
  assert.equal(blocks.length, 4, "四种新类型均保留");

  const progress = blocks.find(b => b.type === "progress");
  assert.equal(progress.config.items.length, 30, "progress items 截断到 30");
  assert.equal(progress.config.items[0].label.length, 60, "progress label 截断到 60");

  const gallery = blocks.find(b => b.type === "gallery");
  assert.equal(gallery.config.items[0].url, "https://x/y.png");
  assert.equal(gallery.config.items[0].caption.length, 80, "gallery caption 截断到 80");

  const stats = blocks.find(b => b.type === "stats");
  assert.equal(stats.config.items[0].label.length, 40, "stats label 截断到 40");
  assert.equal(stats.config.items[0].value.length, 60, "stats value 截断到 60");

  const rich = blocks.find(b => b.type === "rich");
  assert.equal(rich.config.text.length, 4000, "rich text 截断到 4000");
});

test("menu config: sanitized, cached in settings, round-trips through state", async () => {
  const { onRequest } = await import(workerUrl);
  const env = { DB: new TestD1(), ADMIN_PASSWORD: "menu-admin-1" };
  const adminHeaders = await adminHeadersFor(onRequest, env);

  // 访客无权写菜单配置。
  const denied = await runApi(onRequest, env, "/api/settings", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ menuConfig: { order: ["a"] } })
  });
  assert.equal(denied.status, 403, "访客不能写菜单配置");

  const saved = await runApi(onRequest, env, "/api/settings", {
    method: "PUT", headers: adminHeaders,
    body: JSON.stringify({ menuConfig: {
      groups: ["data", "content", "nope", "data"],
      order: ["page-main", "signupRecords", "page-main"],
      itemGroups: { signupRecords: "data", bad: "nope" },
      itemRoles: { signupRecords: { visitor: true, manager: false, admin: true }, empty: {} },
      pages: {
        p1: { order: ["x"], itemRoles: { x: { visitor: false } } },
        "": { order: ["y"] }
      }
    } })
  });
  assert.equal(saved.status, 200, "管理员应能保存菜单配置");

  const state = await readJson(await runApi(onRequest, env, "/api/state?full=1", { headers: adminHeaders }));
  const cfg = state.menuConfig;
  assert.ok(cfg, "state 应返回 menuConfig");
  assert.deepEqual(cfg.groups, ["data", "content"], "非法分组被丢弃、重复去重");
  assert.deepEqual(cfg.order, ["page-main", "signupRecords"], "重复 key 去重");
  assert.deepEqual(cfg.itemGroups, { signupRecords: "data" }, "非法分组名被丢弃");
  assert.deepEqual(cfg.itemRoles.signupRecords, { visitor: true, manager: false, admin: true });
  assert.equal(cfg.itemRoles.empty, undefined, "空角色对象不保留");
  assert.deepEqual(cfg.pages.p1, { order: ["x"], itemRoles: { x: { visitor: false } } });
  assert.equal(cfg.pages[""], undefined, "空页面 id 被丢弃");

  // 云端持久化：再取一次结果一致。
  const again = await readJson(await runApi(onRequest, env, "/api/state?full=1", { headers: adminHeaders }));
  assert.deepEqual(again.menuConfig, cfg);
});

