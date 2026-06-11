/**
 * ─────────────────────────────────────────────────────────────────
 *  Instagram Unfollow Script — Safe, Human-like
 * ─────────────────────────────────────────────────────────────────
 *
 *  HOW TO USE:
 *  1. Open https://www.instagram.com in Chrome/Firefox
 *  2. Log in to your account
 *  3. Open DevTools → Console  (F12 or Cmd+Opt+J)
 *  4. Paste this entire script and press Enter
 *  5. A control panel will appear — click "▶ Start"
 *
 *  SAFETY RULES BUILT IN:
 *  • Random delay of 15–40 s between each unfollow
 *  • 60–90 s cooldown break every 5 unfollows
 *  • Stops immediately on rate-limit (HTTP 429)
 *  • Retries transient failures before stopping
 *  • Full pause / resume / stop controls
 *  • Progress persists in localStorage — safe to close and continue
 *
 *  ⚠️  WARNING: Automation violates Instagram's ToS. Use at your
 *  own risk. Stop for 48–72 h if you receive an "Action Blocked"
 *  notification.
 * ─────────────────────────────────────────────────────────────────
 */

(() => {
  'use strict';

  // ── Configuration ─────────────────────────────────────────────────
  const CONFIG = {
    minDelay:      15_000,   // Min ms between unfollows (15 s)
    maxDelay:      40_000,   // Max ms between unfollows (40 s)
    breakEvery:    5,        // Take a longer break every N unfollows
    breakMin:      60_000,   // Break min (60 s)
    breakMax:      90_000,   // Break max (90 s)
    maxRetries:    2,        // Retries for transient lookup/unfollow failures
    retryMin:      5_000,    // Retry wait min (5 s)
    retryMax:      12_000,   // Retry wait max (12 s)
    pausePollMs:   250,      // How often to check whether the run resumed
    countdownTick: 1_000,    // UI countdown refresh interval
    storageKey:    'ig_unfollow_progress',
  };

  // ── Add the usernames you want to unfollow here ───────────────────
  const TO_UNFOLLOW = [
    // 'example_username',
  ];

  // ── State ─────────────────────────────────────────────────────────
  function loadSavedProgress() {
    try {
      const raw = localStorage.getItem(CONFIG.storageKey);
      if (!raw) return { done: [], skipped: [], loadError: false };

      const parsed = JSON.parse(raw);
      return {
        done: Array.isArray(parsed?.done) ? parsed.done : [],
        skipped: Array.isArray(parsed?.skipped) ? parsed.skipped : [],
        loadError: false,
      };
    } catch (err) {
      console.warn('Invalid saved progress ignored.', err);
      return { done: [], skipped: [], loadError: true };
    }
  }

  const saved = loadSavedProgress();
  const state = {
    done: new Set(saved.done || []),
    skipped: new Set(saved.skipped || []),
    running: false,
    paused: false,
    runToken: 0,
  };

  const remaining = () => TO_UNFOLLOW.filter(
    username => !state.done.has(username) && !state.skipped.has(username)
  );

  function saveProgress() {
    localStorage.setItem(CONFIG.storageKey, JSON.stringify({
      done: [...state.done],
      skipped: [...state.skipped],
    }));
  }

  // ── Helpers ───────────────────────────────────────────────────────
  const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const fmtMs = ms => ms < 60_000
    ? `${Math.round(ms / 1000)}s`
    : `${Math.floor(ms / 60_000)}m ${Math.round((ms % 60_000) / 1000)}s`;
  const isActiveRun = runToken => state.running && runToken === state.runToken;

  function createHttpError(stage, status) {
    const err = new Error(`${stage}:${status}`);
    err.stage = stage;
    err.status = status;
    return err;
  }

  function createInterruptedError() {
    const err = new Error('run:interrupted');
    err.code = 'INTERRUPTED';
    return err;
  }

  function describeError(err) {
    if (err?.stage && err?.status) return `${err.stage}:${err.status}`;
    return err?.message || 'unknown error';
  }

  function isRateLimitError(err) {
    return err?.status === 429 || err?.message?.includes('429');
  }

  function isRetryableError(err) {
    if (err?.status == null) return true;
    return [408, 425, 429, 500, 502, 503, 504].includes(err.status);
  }

  function shouldSkipError(err) {
    return err?.stage === 'profile' && err?.status === 404;
  }

  async function waitUntilResumed(runToken) {
    while (state.paused && isActiveRun(runToken)) {
      setStatus('Paused', '#888');
      setNext('Paused - click Resume to continue');
      await sleep(CONFIG.pausePollMs);
    }

    return isActiveRun(runToken);
  }

  async function waitWithPause(totalMs, label, runToken) {
    let remainingMs = totalMs;

    while (remainingMs > 0) {
      const stillActive = await waitUntilResumed(runToken);
      if (!stillActive) return false;

      setNext(`${label} ${fmtMs(remainingMs)}`);
      const tick = Math.min(CONFIG.countdownTick, remainingMs);
      await sleep(tick);
      remainingMs -= tick;
    }

    return true;
  }

  async function withRetry(task, label, runToken) {
    for (let attempt = 1; attempt <= CONFIG.maxRetries + 1; attempt += 1) {
      if (!(await waitUntilResumed(runToken))) {
        throw createInterruptedError();
      }

      try {
        return await task();
      } catch (err) {
        if (!isActiveRun(runToken)) throw createInterruptedError();
        if (isRateLimitError(err)) throw err;

        const canRetry = attempt <= CONFIG.maxRetries && isRetryableError(err);
        if (!canRetry) throw err;

        const retryDelay = rand(CONFIG.retryMin, CONFIG.retryMax);
        log(
          `  ↻ ${label} failed (${describeError(err)}). Retrying in ${fmtMs(retryDelay)}...`,
          '#d97706'
        );

        const completedWait = await waitWithPause(
          retryDelay,
          `Retrying ${label} in`,
          runToken
        );
        if (!completedWait) throw createInterruptedError();
      }
    }

    throw new Error(`retry:${label}`);
  }

  // ── Instagram API ─────────────────────────────────────────────────
  async function getUserId(username) {
    const res = await fetch(
      `https://www.instagram.com/api/v1/users/web_profile_info/?username=${username}`,
      { headers: { 'x-ig-app-id': '936619743392459' }, credentials: 'include' }
    );

    if (!res.ok) throw createHttpError('profile', res.status);

    const data = await res.json();
    return data?.data?.user?.id || null;
  }

  async function unfollowById(userId) {
    const csrf = document.cookie.split(';')
      .find(cookie => cookie.trim().startsWith('csrftoken='))
      ?.split('=')[1];

    if (!csrf) throw new Error('Not logged in (no CSRF token)');

    const res = await fetch(
      `https://www.instagram.com/api/v1/friendships/destroy/${userId}/`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/x-www-form-urlencoded',
          'x-csrftoken': csrf,
          'x-ig-app-id': '936619743392459',
          'x-requested-with': 'XMLHttpRequest',
        },
        body: `user_id=${userId}`,
        credentials: 'include',
      }
    );

    if (!res.ok) throw createHttpError('unfollow', res.status);

    return res.json();
  }

  // ── UI ────────────────────────────────────────────────────────────
  const panel = document.createElement('div');
  panel.id = 'ig-unfollow-panel';
  panel.style.cssText = `
    position:fixed;bottom:24px;right:24px;z-index:999999;
    width:320px;background:#fff;color:#111;
    border-radius:16px;box-shadow:0 8px 32px rgba(0,0,0,.18);
    font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;
    font-size:13px;overflow:hidden;border:1px solid #e0e0e0;
  `;

  panel.innerHTML = `
    <div style="background:#111;color:#fff;padding:12px 16px;display:flex;align-items:center;justify-content:space-between;">
      <span style="font-weight:600;font-size:14px;">Unfollow Bot</span>
      <span id="igub-status" style="font-size:11px;padding:3px 8px;border-radius:20px;background:#333;">Idle</span>
    </div>
    <div style="padding:14px 16px;">
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:14px;">
        <div style="background:#f5f5f5;border-radius:10px;padding:10px;text-align:center;">
          <div style="font-size:18px;font-weight:600;" id="igub-remaining">-</div>
          <div style="font-size:10px;color:#666;margin-top:2px;">remaining</div>
        </div>
        <div style="background:#ecfdf5;border-radius:10px;padding:10px;text-align:center;">
          <div style="font-size:18px;font-weight:600;color:#059669;" id="igub-done">-</div>
          <div style="font-size:10px;color:#666;margin-top:2px;">unfollowed</div>
        </div>
      </div>
      <div id="igub-log" style="background:#f9f9f9;border-radius:8px;padding:10px;height:90px;overflow-y:auto;font-size:11px;color:#444;margin-bottom:12px;font-family:monospace;"></div>
      <div id="igub-next" style="font-size:11px;color:#888;min-height:16px;margin-bottom:12px;text-align:center;"></div>
      <div style="display:flex;gap:8px;">
        <button id="igub-start" style="flex:1;padding:9px;border-radius:8px;border:none;background:#111;color:#fff;font-weight:600;cursor:pointer;font-size:13px;">▶ Start</button>
        <button id="igub-pause" style="flex:1;padding:9px;border-radius:8px;border:1px solid #ddd;background:#fff;color:#111;font-weight:600;cursor:pointer;font-size:13px;" disabled>⏸ Pause</button>
        <button id="igub-stop"  style="flex:1;padding:9px;border-radius:8px;border:1px solid #ddd;background:#fff;color:#c00;font-weight:600;cursor:pointer;font-size:13px;"  disabled>■ Stop</button>
      </div>
    </div>
  `;
  document.body.appendChild(panel);

  const $ = id => document.getElementById(id);

  function log(msg, color = '#444') {
    const el = $('igub-log');
    const line = document.createElement('div');
    line.style.color = color;
    line.textContent = `[${new Date().toLocaleTimeString()}] ${msg}`;
    el.appendChild(line);
    el.scrollTop = el.scrollHeight;
  }

  function setStatus(label, color) {
    const el = $('igub-status');
    el.textContent = label;
    el.style.background = color;
  }

  function updateCounts() {
    $('igub-remaining').textContent = remaining().length;
    $('igub-done').textContent = state.done.size;
  }

  function setNext(msg) {
    $('igub-next').textContent = msg;
  }

  // ── Core loop ─────────────────────────────────────────────────────
  async function runLoop(runToken) {
    const queue = remaining();
    let sessionDone = 0;

    if (!queue.length) {
      log('All done! No more accounts to unfollow.', '#059669');
      setStatus('Done', '#059669');
      setNext('');
      return;
    }

    for (const username of queue) {
      if (!isActiveRun(runToken)) break;
      if (!(await waitUntilResumed(runToken))) break;

      setStatus('Running', '#059669');
      log(`→ @${username}...`, '#333');

      try {
        const userId = await withRetry(
          () => getUserId(username),
          `lookup @${username}`,
          runToken
        );

        if (!userId) {
          log(`  ⚠ @${username} not found - skipping`, '#d97706');
          state.skipped.add(username);
          saveProgress();
          updateCounts();
          continue;
        }

        await withRetry(
          () => unfollowById(userId),
          `unfollow @${username}`,
          runToken
        );

        state.done.add(username);
        sessionDone += 1;
        saveProgress();
        updateCounts();
        log(`  ✓ Unfollowed @${username}`, '#059669');
      } catch (err) {
        if (err?.code === 'INTERRUPTED') break;

        log(`  ✗ @${username}: ${describeError(err)}`, '#c00');

        if (isRateLimitError(err)) {
          log('⛔ Rate limit - stopping to protect your account.', '#c00');
          setStatus('Rate limited', '#c00');
          setNext('Wait a few hours before resuming.');
          state.running = false;
          break;
        }

        if (shouldSkipError(err)) {
          state.skipped.add(username);
          saveProgress();
          updateCounts();
          log('  → Marked as skipped because the account was not found.', '#d97706');
          continue;
        }

        if (isRetryableError(err)) {
          log('  ↻ Retries exhausted - stopping so you can safely resume later.', '#d97706');
          setStatus('Retry failed', '#d97706');
          setNext(`Resume later to retry @${username}.`);
          state.running = false;
          break;
        }

        log('  ⛔ Unexpected response - stopping so you can inspect it first.', '#d97706');
        setStatus('Needs attention', '#d97706');
        setNext(`Check @${username} and click Resume when ready.`);
        state.running = false;
        break;
      }

      if (!isActiveRun(runToken)) break;

      if (sessionDone > 0 && sessionDone % CONFIG.breakEvery === 0) {
        const breakMs = rand(CONFIG.breakMin, CONFIG.breakMax);
        log(`☕ Break for ${fmtMs(breakMs)}...`, '#6366f1');

        const completedBreak = await waitWithPause(breakMs, 'Break:', runToken);
        if (!completedBreak) break;
      }

      const delay = rand(CONFIG.minDelay, CONFIG.maxDelay);
      log(`  ⏳ Next in ${fmtMs(delay)}`, '#888');

      const completedDelay = await waitWithPause(delay, 'Next unfollow in', runToken);
      if (!completedDelay) break;
    }

    if (isActiveRun(runToken)) {
      log('Session complete.', '#6366f1');
      setStatus('Done', '#059669');
      setNext('');
    }
  }

  function finish() {
    state.running = false;
    state.paused = false;
    $('igub-start').disabled = false;
    $('igub-start').textContent = remaining().length ? '▶ Resume' : '▶ Start';
    $('igub-pause').disabled = true;
    $('igub-pause').textContent = '⏸ Pause';
    $('igub-stop').disabled = true;
  }

  // ── Button handlers ───────────────────────────────────────────────
  $('igub-start').onclick = () => {
    if (state.running) {
      if (state.paused) {
        state.paused = false;
        $('igub-pause').textContent = '⏸ Pause';
        setStatus('Running', '#059669');
      }
      return;
    }

    state.running = true;
    state.paused = false;
    const runToken = ++state.runToken;
    $('igub-start').disabled = true;
    $('igub-pause').disabled = false;
    $('igub-stop').disabled = false;
    log('Started.', '#6366f1');
    updateCounts();

    runLoop(runToken)
      .catch(err => {
        if (runToken !== state.runToken || err?.code === 'INTERRUPTED') return;
        log(`Unexpected error: ${describeError(err)}`, '#c00');
        setStatus('Error', '#c00');
        setNext('Fix the issue and click Resume.');
      })
      .finally(() => {
        if (runToken === state.runToken) finish();
      });
  };

  $('igub-pause').onclick = () => {
    if (!state.paused) {
      state.paused = true;
      $('igub-pause').textContent = '▶ Resume';
      setStatus('Paused', '#888');
      log('Paused.', '#888');
    } else {
      state.paused = false;
      $('igub-pause').textContent = '⏸ Pause';
      setStatus('Running', '#059669');
      log('Resumed.', '#6366f1');
    }
  };

  $('igub-stop').onclick = () => {
    state.runToken += 1;
    state.running = false;
    state.paused = false;
    setStatus('Stopped', '#888');
    setNext('');
    log('Stopped. Progress saved.', '#888');
    finish();
  };

  // ── Init ──────────────────────────────────────────────────────────
  updateCounts();
  if (saved.loadError) {
    log('Saved progress was invalid and has been reset.', '#d97706');
  }
  log(`Ready. ${remaining().length} accounts queued.`);
})();
