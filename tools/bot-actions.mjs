#!/usr/bin/env node
/* ============================================================================
 * tools/bot-actions.mjs — always-on supervisor for GitHub Actions
 * ----------------------------------------------------------------------------
 * GitHub kills a job after 6h, and runners are ephemeral. This supervisor:
 *   1) restores the bot state from the orphan branch `bot-state`
 *   2) runs server/index.js and restarts it if it ever crashes
 *   3) snapshots the state back to `bot-state` every SNAPSHOT_MIN minutes
 *      and right before the job ends (SIGTERM)
 * Combined with the 5-minute cron re-dispatch in .github/workflows/bot.yml,
 * the bot stays online 24/7 with zero infrastructure.
 *
 * Env: BOT_TOKEN, OWNER_ID, PANEL_KEY (from repo secrets), SNAPSHOT_MIN=10
 * ========================================================================== */

import { spawn } from 'node:child_process';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, rm, cp, readFile, writeFile, access } from 'node:fs/promises';
import path from 'node:path';

const exec = promisify(execFile);
const STATE_BRANCH = process.env.STATE_BRANCH || 'bot-state';
const DATA_DIR = process.env.DATA_DIR || './data';
const SNAPSHOT_MIN = Number(process.env.SNAPSHOT_MIN || 10);
const ROOT = process.cwd();

const log = (...a) => console.log(new Date().toISOString(), '·', ...a);

async function git(args, opts = {}) {
  return exec('git', args, { cwd: ROOT, maxBuffer: 20 * 1024 * 1024, ...opts });
}

async function exists(p) {
  try { await access(p); return true; } catch { return false; }
}

/* ------------------------------ restore ---------------------------------- */
async function restore() {
  await mkdir(DATA_DIR, { recursive: true });
  try {
    await git(['fetch', 'origin', STATE_BRANCH, '--depth=1']);
  } catch {
    log(`⚠️  شاخهٔ ${STATE_BRANCH} وجود ندارد — از صفر شروع می‌کنیم.`);
    return;
  }
  const tmp = path.join(ROOT, '.state-restore');
  await rm(tmp, { recursive: true, force: true });
  try {
    await git(['worktree', 'add', '--detach', tmp, `origin/${STATE_BRANCH}`]);
    await cp(path.join(tmp, 'data'), DATA_DIR, { recursive: true });
    const st = await readFile(path.join(DATA_DIR, 'bot', 'state.json'), 'utf8').catch(() => '{}');
    const parsed = JSON.parse(st || '{}');
    const members = Object.keys(parsed.members || {}).length;
    const pending = Object.values(parsed.requests || {}).filter((r) => r.status === 'pending').length;
    log(`♻️  وضعیت بازیابی شد — ${members} عضو، ${pending} درخواست در انتظار`);
  } finally {
    await git(['worktree', 'remove', '--force', tmp]).catch(() => {});
    await git(['worktree', 'prune']).catch(() => {});
  }
}

/* ------------------------------ snapshot --------------------------------- */
let snapshotting = false;
async function snapshot(reason = 'periodic') {
  if (snapshotting) return;
  if (!(await exists(path.join(DATA_DIR, 'bot', 'state.json')))) return;
  snapshotting = true;
  const tmp = path.join(ROOT, '.state-snapshot');
  try {
    // keep secrets & junk out of the state branch
    await writeFile(path.join(DATA_DIR, '.gitignore'), '*.tmp\n');
    await git(['config', 'user.name', 'moradpour-bot']);
    await git(['config', 'user.email', 'bot@users.noreply.github.com']);

    const branchExists = await git(['ls-remote', '--exit-code', '--heads', 'origin', STATE_BRANCH]).then(() => true).catch(() => false);
    await rm(tmp, { recursive: true, force: true });

    if (branchExists) {
      await git(['fetch', 'origin', STATE_BRANCH, '--depth=1']);
      await git(['worktree', 'add', '--detach', tmp, `origin/${STATE_BRANCH}`]);
      await git(['checkout', '-B', STATE_BRANCH], { cwd: tmp });
      await git(['pull', '--ff-only', 'origin', STATE_BRANCH], { cwd: tmp }).catch(() => {});
      await rm(path.join(tmp, 'data'), { recursive: true, force: true }).catch(() => {});
    } else {
      // brand-new orphan branch: an empty worktree, no source files at all
      await git(['worktree', 'add', '--detach', tmp, 'HEAD']);
      await git(['checkout', '--orphan', STATE_BRANCH], { cwd: tmp });
      await git(['rm', '-rf', '--cached', '.'], { cwd: tmp }).catch(() => {});
      const { stdout: entries } = await exec('ls', ['-A'], { cwd: tmp });
      for (const entry of entries.split('\n').filter(Boolean)) {
        if (entry !== '.git') await rm(path.join(tmp, entry), { recursive: true, force: true }).catch(() => {});
      }
    }

    await cp(DATA_DIR, path.join(tmp, 'data'), { recursive: true });
    await writeFile(path.join(tmp, 'README.md'), `# ذخیرهٔ وضعیت ربات\n\nاین شاخه به‌صورت خودکار توسط GitHub Actions نوشته می‌شود و وضعیت اعضا/درخواست‌ها/امتیازها را نگه می‌دارد.\nنباید دستی ویرایش شود.\n\nآخرین بروزرسانی: ${new Date().toISOString()}\n`);
    await git(['add', '-A'], { cwd: tmp });
    const { stdout: diff } = await exec('git', ['status', '--porcelain'], { cwd: tmp });
    if (!diff.trim()) { log('🟰 تغییری برای ذخیره نبود'); return; }
    await exec('git', ['commit', '-m', `state: ${reason} @ ${new Date().toISOString()}`], { cwd: tmp });
    await exec('git', ['push', '--force', 'origin', `HEAD:${STATE_BRANCH}`], { cwd: tmp });
    log(`💾 وضعیت ذخیره شد (${reason}) → ${STATE_BRANCH}`);
  } catch (e) {
    log(`⚠️  ذخیرهٔ وضعیت ناموفق: ${e.message.split('\n')[0]}`);
  } finally {
    await exec('git', ['worktree', 'remove', '--force', tmp], { cwd: ROOT }).catch(() => {});
    await exec('git', ['worktree', 'prune'], { cwd: ROOT }).catch(() => {});
    snapshotting = false;
  }
}

/* ------------------------------- supervisor ------------------------------ */
let child = null;
let stopping = false;
let restarts = 0;
const startedAt = Date.now();

function startServer() {
  child = spawn(process.execPath, ['server/index.js'], {
    cwd: ROOT,
    env: { ...process.env, DATA_DIR, PORT: process.env.PORT || '8080' },
    stdio: 'inherit',
  });
  child.on('exit', (code, signal) => {
    if (stopping) return;
    restarts++;
    log(`🔁 سرور متوقف شد (${signal || code}) — راه‌اندازی دوباره #${restarts}`);
    const backoff = Math.min(30000, 1000 * restarts);
    setTimeout(() => { if (!stopping) startServer(); }, backoff);
  });
}

async function shutdown(sig) {
  if (stopping) return;
  stopping = true;
  log(`⏹  ${sig} — ذخیرهٔ نهایی و خروج`);
  if (child && child.exitCode === null) {
    child.kill('SIGTERM');
    await new Promise((r) => { const t = setTimeout(r, 4000); child.on('exit', () => { clearTimeout(t); r(); }); });
  }
  await snapshot('shutdown').catch(() => {});
  process.exit(0);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

export async function main() {
  if (!process.env.BOT_TOKEN) {
    log('⛔️ BOT_TOKEN تنظیم نشده — در Settings → Secrets → Actions مقدار BOT_TOKEN را اضافه کنید.');
    await writeFile(path.join(ROOT, 'bot-not-configured.txt'), 'BOT_TOKEN missing\n').catch(() => {});
    process.exit(0); // graceful: do not fail the workflow
  }
  await restore();
  log(`▶️  اجرای ربات — PID بعدی، داده در ${DATA_DIR}`);
  startServer();
  setInterval(() => snapshot('periodic'), SNAPSHOT_MIN * 60 * 1000);

  // keep the process alive even if the child dies repeatedly
  setInterval(() => {
    log(`💓 زنده — ${Math.round((Date.now() - startedAt) / 60000)} دقیقه، ${restarts} ری‌استارت`);
  }, 30 * 60 * 1000);
}

const invokedDirectly = process.argv[1] && process.argv[1].endsWith('bot-actions.mjs');
if (invokedDirectly) main().catch((e) => { console.error(e); process.exit(1); });
