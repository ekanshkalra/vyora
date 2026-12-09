// VYORA Content Script — Auto-captures YouTube watch % and Docs scroll progress

(function () {
  let lastSentPct = -1;

  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function collectProgress() {
    const url = window.location.href;
    const title = document.title.replace(/ - YouTube$/, '').trim();

    if (window.location.hostname.includes('youtube.com')) {
      const video = document.querySelector('video');
      if (!video || !video.duration || Number.isNaN(video.duration)) return null;
      const pct = Math.min(100, Math.round((video.currentTime / video.duration) * 100));
      return {
        url,
        title,
        progress_pct: pct,
        resume_seconds: Math.round(video.currentTime),
        resume_note: `Stopped @ ${formatTime(video.currentTime)} / ${formatTime(video.duration)}`
      };
    }

    // Documentation / Course reading scroll depth
    const docEl = document.documentElement;
    const maxScroll = Math.max(1, docEl.scrollHeight - window.innerHeight);
    const pct = Math.min(100, Math.max(5, Math.round((window.scrollY / maxScroll) * 100)));
    return {
      url,
      title,
      progress_pct: pct,
      resume_seconds: 0,
      resume_note: `Read ${pct}% of page`
    };
  }

  function syncNow(force) {
    const payload = collectProgress();
    if (!payload) return;
    if (!force && Math.abs(payload.progress_pct - lastSentPct) < 5) return;
    lastSentPct = payload.progress_pct;
    chrome.runtime.sendMessage({ type: 'VYORA_SYNC', payload });
  }

  setInterval(() => syncNow(false), 30000);
  window.addEventListener('beforeunload', () => syncNow(true));
  setTimeout(() => syncNow(true), 6000);
})();
