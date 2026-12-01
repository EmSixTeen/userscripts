// ==UserScript==
// @name         YT Buffer Fix (Obsidian Reader Mode)
// @namespace    https://github.com/EmSixTeen/userscripts
// @version      2.1
// @description  Detects stalled YouTube playback (e.g. in Obsidian reader mode) and nudges the video to resume.
// @author       EmSixTeen
// @match        https://www.youtube.com/watch*
// @run-at       document-idle
// @grant        none
// @updateURL    https://raw.githubusercontent.com/EmSixTeen/userscripts/main/youtube/yt-obsidian-clipper-buffer-fix.user.js
// @downloadURL  https://raw.githubusercontent.com/EmSixTeen/userscripts/main/youtube/yt-obsidian-clipper-buffer-fix.user.js
// ==/UserScript==

(function () {
  'use strict';

  const CHECK_MS = 500;    // how often to check whether currentTime is actually advancing
  const COOLDOWN_MS = 2000; // don't re-trigger fixes more often than this
  const LOG_PREFIX = '[YT Buffer Fix]';
  const log = (...args) => console.log(LOG_PREFIX, ...args);

  let lastFix = 0;
  let checkTimer = null;
  let lastTime = -1;

  const clearCheckTimer = () => {
    if (checkTimer) {
      clearInterval(checkTimer);
      checkTimer = null;
    }
  };

  const nudge = (video) => {
    const now = Date.now();
    if (now - lastFix < COOLDOWN_MS) {
      log('stall detected but skipping, still in cooldown', { msSinceLastFix: now - lastFix });
      return;
    }
    lastFix = now;
    // Small backward seek — this is what actually forces the browser to
    // re-request buffered data; reassigning currentTime to the same value
    // is a no-op in most browsers and won't trigger a real seek/recovery.
    const t = video.currentTime;
    const newTime = Math.max(0, t - 0.05);
    log('stall detected, nudging', { from: t, to: newTime });
    video.currentTime = newTime;
    video.play();
  };

  const startWatching = (video) => {
    log('waiting event fired, watching for stall', { currentTime: video.currentTime });
    clearCheckTimer();
    lastTime = video.currentTime;
    checkTimer = setInterval(() => {
      if (video.paused || video.ended) return;
      if (video.currentTime === lastTime) {
        // currentTime hasn't moved since the last check even though the
        // video isn't paused — it's genuinely stuck, not just buffering.
        nudge(video);
      }
      lastTime = video.currentTime;
    }, CHECK_MS);
  };

  const attach = (video) => {
    if (video.dataset.fixAttached) return;
    video.dataset.fixAttached = 'true';
    log('attached to video element', video);
    video.addEventListener('waiting', () => startWatching(video));
    video.addEventListener('playing', () => {
      log('playing event fired, clearing watch timer');
      clearCheckTimer();
    });
    video.addEventListener('pause', () => {
      log('pause event fired, clearing watch timer');
      clearCheckTimer();
    });
  };

  const observer = new MutationObserver(() => {
    const video = document.querySelector('video');
    if (video) attach(video);
  });
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true
  });

  const video = document.querySelector('video');
  if (video) attach(video);

  log('script loaded');
})();
