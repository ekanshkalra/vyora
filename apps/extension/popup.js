document.addEventListener('DOMContentLoaded', () => {
  const apiUrl = document.getElementById('apiUrl');
  const apiKey = document.getElementById('apiKey');
  const enabled = document.getElementById('enabled');
  const status = document.getElementById('status');

  chrome.storage.sync.get(['vyoraApiUrl', 'vyoraApiKey', 'vyoraEnabled'], cfg => {
    apiUrl.value = cfg.vyoraApiUrl || 'http://localhost:3000';
    apiKey.value = cfg.vyoraApiKey || '';
    enabled.checked = cfg.vyoraEnabled !== false;
  });

  chrome.storage.local.get(['lastSync'], data => {
    if (data.lastSync) {
      status.textContent = `Last synced: ${data.lastSync.title} (${data.lastSync.pct}%) at ${data.lastSync.time}`;
    }
  });

  document.getElementById('saveBtn').addEventListener('click', () => {
    chrome.storage.sync.set({
      vyoraApiUrl: apiUrl.value.trim() || 'http://localhost:3000',
      vyoraApiKey: apiKey.value.trim(),
      vyoraEnabled: enabled.checked
    }, () => {
      status.textContent = 'Settings saved! Open YouTube or docs to auto-sync.';
    });
  });
});
