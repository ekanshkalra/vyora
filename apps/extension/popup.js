document.addEventListener('DOMContentLoaded', () => {
  const apiUrl = document.getElementById('apiUrl');
  const apiKey = document.getElementById('apiKey');
  const enabled = document.getElementById('enabled');
  const status = document.getElementById('status');

  const DEFAULT_URL = 'https://vyora-indol-zeta.vercel.app';
  const toggleKeyBtn = document.getElementById('toggleKeyBtn');

  function normalizeValidUrl(raw) {
    const trimmed = (raw || '').trim().replace(/\/+$/, '');
    if (!trimmed) return DEFAULT_URL;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:') return parsed.origin + parsed.pathname.replace(/\/+$/, '');
      if (parsed.protocol === 'http:' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')) {
        return parsed.origin + parsed.pathname.replace(/\/+$/, '');
      }
      return null;
    } catch {
      return null;
    }
  }

  chrome.storage.sync.get(['vyoraApiUrl', 'vyoraApiKey', 'vyoraEnabled'], cfg => {
    apiUrl.value = cfg.vyoraApiUrl || DEFAULT_URL;
    apiKey.value = cfg.vyoraApiKey || '';
    enabled.checked = cfg.vyoraEnabled !== false;
  });

  if (toggleKeyBtn) {
    toggleKeyBtn.addEventListener('click', () => {
      const nextHidden = apiKey.type === 'text';
      apiKey.type = nextHidden ? 'password' : 'text';
      toggleKeyBtn.textContent = nextHidden ? 'Show' : 'Hide';
      toggleKeyBtn.setAttribute('aria-label', nextHidden ? 'Show API key' : 'Hide API key');
    });
  }

  chrome.storage.local.get(['lastSync'], data => {
    if (data.lastSync) {
      status.textContent = `Last synced: ${data.lastSync.title} (${data.lastSync.pct}%) at ${data.lastSync.time}`;
    }
  });

  document.getElementById('saveBtn').addEventListener('click', () => {
    const normalizedUrl = normalizeValidUrl(apiUrl.value);
    if (!normalizedUrl) {
      status.textContent = 'Invalid URL. Enter an https:// URL (or http://localhost).';
      status.style.color = '#E57A80';
      return;
    }
    apiUrl.value = normalizedUrl;
    chrome.storage.sync.set({
      vyoraApiUrl: normalizedUrl,
      vyoraApiKey: apiKey.value.trim(),
      vyoraEnabled: enabled.checked
    }, () => {
      status.style.color = '#8F8E88';
      status.textContent = 'Settings saved! Open YouTube or docs to auto-sync.';
    });
  });
});
