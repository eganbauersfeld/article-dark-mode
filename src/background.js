chrome.commands.onCommand.addListener((command, tab) => {
  if (command === 'toggle' && tab?.id) chrome.tabs.sendMessage(tab.id, { type: 'toggle' }).catch(() => {});
});

// Pages can't read the pixels of images from other sites, so they are fetched here, without
// cookies, and handed back as a data URL for dark.js to look at.
async function fetchImage(url) {
  const res = await fetch(url, { credentials: 'omit', cache: 'force-cache' });
  const blob = await res.blob();
  if (!res.ok || !blob.type.startsWith('image/') || blob.size > 1_000_000) return null;
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let text = '';
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return `data:${blob.type};base64,${btoa(text)}`;
}
chrome.runtime.onMessage.addListener((msg, _, reply) => {
  if (msg.type !== 'image') return;
  fetchImage(msg.url).catch(() => null).then(reply);
  return true;
});
