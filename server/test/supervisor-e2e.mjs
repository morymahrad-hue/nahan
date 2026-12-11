#!/usr/bin/env node
/* ============================================================================
 * server/test/supervisor-e2e.mjs — proves the GitHub-Actions supervisor
 * ----------------------------------------------------------------------------
 * Boots tools/bot-actions.mjs against the fake Bot API + a local git remote,
 * then checks: registration, approval, crash-restart, state persistence on the
 * orphan `bot-state` branch, and restore across two runs.
 *
 *   node server/test/supervisor-e2e.mjs        (needs a recent git)
 * ========================================================================== */
import { createFakeBotApi } from './fakeBotApi.js';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, cp, rm, writeFile, readFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const exec = promisify(execFile);
const ROOT = path.resolve('.');
const TOKEN = '9000000001:FAKE_TOKEN_FOR_LOCAL_TESTS_000000';
const OWNER = '700000001';
const MEMBER = { id: 700000009, first_name: 'مینا' };
const BRANCH = 'bot-state';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let pass = 0; let fail = 0;
const fails = [];
function ok(name, cond, extra = '') {
  if (cond) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; fails.push(name); console.log(`  ✗ ${name}${extra ? ' — ' + extra : ''}`); }
}
async function waitFor(fn, { timeout = 12000, interval = 150 } = {}) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) { const v = await fn(); if (v) return v; await sleep(interval); }
  return null;
}

async function main() {
  console.log('\n🧪 Supervisor — اجرای ۲۴/۷ مثل GitHub Actions\n');
  const sandbox = await mkdtemp(path.join(tmpdir(), 'moradpour-sup-'));
  const remote = path.join(sandbox, 'remote.git');
  const work = path.join(sandbox, 'work');
  const dataDir = path.join(sandbox, 'data');

  await exec('git', ['init', '--bare', '-q', remote]);
  await exec('git', ['clone', '-q', remote, work]);
  for (const entry of ['server', 'tools', 'package.json']) {
    await cp(path.join(ROOT, entry), path.join(work, entry), { recursive: true });
  }
  await writeFile(path.join(work, '.gitignore'), 'data/\n.state-*/\nnode_modules/\n');
  await exec('git', ['add', '-A'], { cwd: work });
  await exec('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qm', 'base'], { cwd: work });
  await exec('git', ['push', '-q', '-u', 'origin', 'HEAD:main'], { cwd: work });

  const fake = createFakeBotApi({ token: TOKEN });
  await fake.listen(0);

  const env = {
    ...process.env,
    BOT_TOKEN: TOKEN,
    OWNER_ID: OWNER,
    DATA_DIR: dataDir,
    PORT: '8197',
    BOT_API_BASE: fake.baseUrl,
    SNAPSHOT_MIN: '95',
    STATE_BRANCH: BRANCH,
  };

  const run = async (label) => {
    const child = spawn(process.execPath, ['tools/bot-actions.mjs'], { cwd: work, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let log = '';
    child.stdout.on('data', (d) => { log += String(d); });
    child.stderr.on('data', (d) => { log += String(d); });
    const health = await waitFor(async () => { try { const r = await fetch('http://127.0.0.1:8197/health'); return r.ok ? r.json() : null; } catch { return null; } }, { timeout: 15000 });
    console.log(`\n▶️  ${label}`);
    ok(`${label}: سرور بالا آمد`, Boolean(health), 'health در دسترس نبود');
    return { child, log: () => log, health };
  };

  let session = await run('اجرای اول');
  if (!session.health) { await finish(); return; }

  // ---- registration
  const step = async (kind, value) => {
    if (kind === 'm') fake.message(0, value, MEMBER); else fake.callback(0, value, MEMBER);
    await sleep(2000);
  };
  for (const [k, v] of [['m', '/start'], ['m', 'مینا مرادپور'], ['c', 'rel:دختر'], ['c', 'reg:skip-phone'], ['c', 'reg:skip-birthday'], ['c', 'reg:submit']]) await step(k, v);
  const review = await waitFor(() => fake.state.messages.find((m) => /درخواست عضویت جدید/.test(m.text)));
  ok('دروازهٔ تأیید: ادمین مطلع شد', Boolean(review));

  const rid = /ap:(req_\w+)/.exec(JSON.stringify(review?.rows || {}))?.[1];
  ok('دکمهٔ تأیید با شناسهٔ درخواست', Boolean(rid));
  fake.callback(0, `ap:${rid}`, { id: Number(OWNER), first_name: 'مالک' });
  await sleep(2500);
  ok('تأیید ادمین اعمال شد', fake.state.messages.some((m) => /به خانواده پیوست/.test(m.text)));

  // ---- crash + restart
  // kill ONLY the server child; the supervisor must survive and respawn it
  const pids = (await exec('bash', ['-c', `ps -eo pid,args | grep "server/index.js" | grep -v grep | awk '{print $1}' || true`])).stdout.trim().split('\n').filter(Boolean);
  ok('فرآیند سرور پیدا شد', pids.length > 0);
  for (const pid of pids) { try { process.kill(Number(pid), 'SIGKILL'); } catch { /* gone */ } }
  const restarted = await waitFor(async () => {
    const h = await fetch('http://127.0.0.1:8197/health').then((r) => r.json()).catch(() => null);
    return h?.ok ? h : null;
  }, { timeout: 25000 });
  ok('پس از crash، سرور دوباره بالا آمد', Boolean(restarted));

  // ---- state persisted to the orphan branch after shutdown
  session.child.kill('SIGTERM');
  await waitFor(() => session.child.exitCode !== null, { timeout: 20000 });
  await sleep(1500);
  const branchList = (await exec('git', ['ls-remote', '--heads', 'origin'], { cwd: work })).stdout;
  ok('شاخهٔ bot-state روی ریموت ساخته شد', branchList.includes(BRANCH));
  let persisted = null;
  try { persisted = JSON.parse((await exec('git', ['show', `origin/${BRANCH}:data/bot/state.json`], { cwd: work, maxBuffer: 2e7 })).stdout); } catch { /* below */ }
  ok('وضعیت روی شاخه ذخیره شد', Boolean(persisted));
  ok('عضو و درخواست در شاخه هستند', Boolean(persisted) && Object.keys(persisted.members).length === 1 && Object.keys(persisted.requests).length === 1);
  ok('عضو در شاخه تأییدشده است', persisted && Object.values(persisted.members)[0]?.status === 'active');

  // ---- second run restores from the branch
  const diskBefore = await readFile(path.join(dataDir, 'bot', 'state.json'), 'utf8').catch(() => '{}');
  await rm(dataDir, { recursive: true, force: true });
  const run2 = await run('اجرای دوم (بازیابی)');
  if (run2.health) {
    await sleep(1200);
    const restored = JSON.parse(await readFile(path.join(dataDir, 'bot', 'state.json'), 'utf8').catch(() => '{}'));
    ok('بازیابی از شاخه انجام شد (عضو برگشت)', Object.keys(restored.members || {}).length === 1);
    fake.message(0, 'منو', MEMBER);
    const menu = await waitFor(() => fake.state.messages.filter((m) => String(m.chatId) === String(MEMBER.id)).find((m) => /از منوی زیر/.test(m.text)));
    ok('عضو تأییدشده بعد از بازیابی هنوز دسترسی دارد', Boolean(menu));
    run2.child.kill('SIGTERM');
    await waitFor(() => run2.child.exitCode !== null, { timeout: 20000 });
  }
  ok('دادهٔ روی دیسک قبل از پاک‌شدن وجود داشت', diskBefore.length > 10);

  await finish();

  async function finish() {
    try { session.child?.kill('SIGKILL'); } catch { /* noop */ }
    await sleep(500);
    try { await fake.close(); } catch { /* noop */ }
    try { await rm(sandbox, { recursive: true, force: true }); } catch { /* noop */ }
    console.log('\n' + '─'.repeat(52));
    console.log(`📊 نتیجه: ${pass} موفق، ${fail} ناموفق`);
    if (fail) console.log('   ناموفق‌ها: ' + fails.join(' · '));
    else console.log('✅ رفتار ۲۴/۷ سرپرست تأیید شد.\n');
    process.exit(fail ? 1 : 0);
  }
}

main().catch((e) => { console.error('💥', e); process.exit(1); });
