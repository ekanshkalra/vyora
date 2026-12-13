// VYORA Background Service Worker — Sends watch-bar sync payloads to VYORA API

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type !== 'VYORA_SYNC') return;

  chrome.storage.sync.get(['vyoraApiUrl', 'vyoraApiKey', 'vyoraEnabled'], async cfg => {
    if (cfg.vyoraEnabled === false || !cfg.vyoraApiKey) {
      sendResponse({ ok: false, skipped: true });
      return;
    }
    const baseUrl = (cfg.vyoraApiUrl || 'https://vyora-indol-zeta.vercel.app').replace(/\/$/, '');

    try {
      const res = await fetch(`${baseUrl}/api/extension/sync`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-vyora-key': cfg.vyoraApiKey
        },
        body: JSON.stringify(msg.payload)
      });
      if (res.ok) {
        chrome.storage.local.set({
          lastSync: {
            title: msg.payload.title,
            pct: msg.payload.progress_pct,
            time: new Date().toLocaleTimeString()
          }
        });
      }
      sendResponse({ ok: res.ok });
    } catch {
      sendResponse({ ok: false });
    }
  });
  return true;
});
