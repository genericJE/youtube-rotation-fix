import { browser, FIX_MESSAGE } from './browser.ts';

const YOUTUBE = ['*://www.youtube.com/*', '*://m.youtube.com/*'];

// The stuck flag belongs to the YouTube tab, so from any other tab go there first.
browser.browserAction.onClicked.addListener(async (current) => {
  const tabs = await browser.tabs.query({ url: YOUTUBE });
  const target = tabs.find((tab) => tab.id === current.id)
    ?? tabs.sort((a, b) => (b.lastAccessed ?? 0) - (a.lastAccessed ?? 0))[0];
  if (target?.id === undefined) return;
  if (target.id !== current.id) await browser.tabs.update(target.id, { active: true });
  await browser.tabs.sendMessage(target.id, FIX_MESSAGE);
});
