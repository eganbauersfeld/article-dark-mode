const DEFAULTS = { auto: 'ask', shade: 'charcoal', dimImages: false, sites: {} };
const $ = (id) => document.getElementById(id);
const pick = (name, value) => { document.querySelector(`input[name=${name}][value=${value}]`).checked = true; };

async function init() {
  const s = await chrome.storage.sync.get(DEFAULTS);
  pick('auto', s.auto);
  pick('shade', s.shade);
  $('dimImages').checked = s.dimImages;

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const status = await chrome.tabs.sendMessage(tab.id, { type: 'status' }).catch(() => null);
  $('site').hidden = !status;
  $('unavailable').hidden = !!status;
  if (status) {
    $('host').textContent = status.host;
    pick('site', s.sites[status.host] ?? 'default');
  }

  for (const input of document.querySelectorAll('input[type=radio]')) {
    input.addEventListener('change', async () => {
      if (input.name !== 'site') return chrome.storage.sync.set({ [input.name]: input.value });
      const { sites } = await chrome.storage.sync.get(DEFAULTS);
      if (input.value === 'default') delete sites[status.host];
      else sites[status.host] = input.value;
      chrome.storage.sync.set({ sites });
    });
  }
  $('dimImages').addEventListener('change', (e) => chrome.storage.sync.set({ dimImages: e.target.checked }));
}
init();
chrome.commands.getAll().then((all) => {
  $('key').textContent = all.find((c) => c.name === 'toggle')?.shortcut || 'not set';
});
