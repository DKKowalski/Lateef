import test from 'node:test';
import assert from 'node:assert/strict';
import { createDeparture } from '../extension/departure.js';

// A fake browser: tabs in windows, and pages that answer the unsaved check the way each test says.
function fakeBrowser() {
  const tabs = new Map(), pages = new Map(), log = [];
  const browser = {
    log, tabs, pages,
    open(id, { windowId = 1, active = false, url = 'https://example.test/', page = {} } = {}) {
      tabs.set(id, { id, windowId, active, url, status: 'complete' });
      pages.set(id, { unsaved: false, released: false, closes: true, history: [], prompts: false, ...page });
    },
    activate(id) { const tab = tabs.get(id); for (const other of tabs.values()) if (other.windowId === tab.windowId) other.active = other.id === id; departure?.tabActivated?.({ tabId: id, windowId: tab.windowId }); },
  };
  let departure;
  const prompt = id => { if (pages.get(id)?.prompts && !pages.get(id).released) { browser.activate(id); return true; } return false; };
  const fakeTabs = {
    async get(id) { const tab = tabs.get(id); if (!tab) throw new Error('No tab'); return { ...tab }; },
    async query({ windowId, active }) { return [...tabs.values()].filter(t => t.windowId === windowId && (active === undefined || t.active === active)).map(t => ({ ...t })); },
    async update(id, change) {
      log.push(['update', id, change]);
      if (change.active) browser.activate(id);
      if (change.url) { pages.get(id).onLeave?.(); if (pages.get(id).stalls) return { ...tabs.get(id) }; if (!prompt(id)) { tabs.get(id).status = 'loading'; tabs.get(id).url = change.url; } }
      return { ...tabs.get(id) };
    },
    async remove(id) { log.push(['remove', id]); pages.get(id).onLeave?.(); if (prompt(id) || !pages.get(id).closes) return; tabs.delete(id); },
    async reload(id) { log.push(['reload', id]); if (!prompt(id)) tabs.get(id).status = 'loading'; },
  };
  const fakePage = {
    async unsaved(id) { const answer = pages.get(id).unsaved; return answer === 'hang' ? new Promise(() => {}) : answer; },
    async release(id) { log.push(['release', id]); pages.get(id).released = true; },
    async rearm(id) { log.push(['rearm', id]); if (pages.has(id)) pages.get(id).released = false; },
    async go(id, delta) { log.push(['go', id, delta]); const next = pages.get(id).history.shift(); if (next) tabs.get(id).url = next; },
  };
  browser.create = (options = {}) => (departure = createDeparture({
    tabs: fakeTabs, page: fakePage,
    isAgentTab: async id => options.agentTabs?.includes(id) ?? true,
    hasDialog: id => options.dialogs?.has(id) ?? false,
    limits: { probe: 30, close: 30, start: 30, history: 30, front: 30, poll: 5, historyPoll: 5, restore: 200, dialog: 1, ...options.limits },
  }));
  return browser;
}

test('a page with unsaved changes is left open, and nothing is removed', async () => {
  const browser = fakeBrowser(); browser.open(7, { page: { unsaved: true } });
  const departure = browser.create();
  assert.equal(await departure.leave(7, { how: 'close' }), 'unsaved');
  assert.ok(browser.tabs.has(7));
  assert.deepEqual(browser.log.filter(([kind]) => kind === 'remove'), []);
});

test('when a session ends and the page does not answer the check, the tab stays open', async () => {
  const browser = fakeBrowser(); browser.open(7, { page: { unsaved: 'hang' } });
  assert.equal(await browser.create().leave(7, { how: 'close', careful: true }), 'unsaved');
  assert.ok(browser.tabs.has(7));
});

test('an explicit close goes ahead when the page does not answer the check', async () => {
  const browser = fakeBrowser(); browser.open(7, { page: { unsaved: 'hang' } });
  assert.equal(await browser.create().leave(7, { how: 'close' }), 'left');
  assert.ok(!browser.tabs.has(7));
});

test('when discarding was agreed but the tab survives the close, the prompt is switched back on', async () => {
  const browser = fakeBrowser(); browser.open(7, { page: { unsaved: true, closes: false } });
  assert.equal(await browser.create().leave(7, { how: 'close', discard: true }), 'kept');
  assert.deepEqual(browser.log.filter(([kind]) => kind === 'release' || kind === 'rearm').map(([kind]) => kind), ['release', 'rearm']);
  assert.equal(browser.pages.get(7).released, false);
});

test('when Chrome brings the agent tab forward to ask during a leave, the person gets their tab back', async () => {
  const browser = fakeBrowser();
  browser.open(1, { active: true }); browser.open(7, { page: { prompts: true } });
  assert.equal(await browser.create().leave(7, { how: 'close' }), 'kept');
  assert.equal(browser.tabs.get(1).active, true);
  assert.equal(browser.tabs.get(7).active, false);
});

test('when the person switches tabs themselves during a leave, Lateef leaves them where they went', async () => {
  const browser = fakeBrowser();
  browser.open(1, { active: true }); browser.open(2); browser.open(7, { page: { closes: false, onLeave: () => browser.activate(2) } });
  assert.equal(await browser.create().leave(7, { how: 'close' }), 'kept');
  assert.equal(browser.tabs.get(2).active, true);
  assert.deepEqual(browser.log.filter(([kind, , change]) => kind === 'update' && change?.active), []);
});

test('a dialog that opens while waiting for a navigation to start ends the wait at once', async () => {
  const browser = fakeBrowser(), dialogs = new Set();
  browser.open(7, { page: { stalls: true, onLeave: () => dialogs.add(7) } });
  const started = Date.now();
  assert.equal(await browser.create({ dialogs, limits: { start: 1000 } }).leave(7, { how: 'navigate', url: 'https://example.test/next' }), 'dialog');
  assert.ok(Date.now() - started < 500, 'did not wait out the limit');
});

test('going back with nowhere to go reports it, and a released prompt is switched back on', async () => {
  const browser = fakeBrowser(); browser.open(7, { page: { unsaved: true, history: [] } });
  assert.equal(await browser.create().leave(7, { how: 'back', discard: true }), 'noHistory');
  assert.deepEqual(browser.log.filter(([kind]) => ['release', 'go', 'rearm'].includes(kind)).map(([kind]) => kind), ['release', 'go', 'rearm']);
  assert.equal(browser.pages.get(7).released, false);
});

test('a "Leave site?" prompt on an agent tab gives the person their tab back', async () => {
  const browser = fakeBrowser(); browser.open(1, { active: true }); browser.open(7);
  const departure = browser.create({ agentTabs: [7] });
  browser.activate(1); // the person is on their own tab
  browser.activate(7); // Chrome shows the prompt by switching to the tab
  await departure.dialogOpened(7, 'beforeunload');
  assert.equal(browser.tabs.get(1).active, true);
});

test('a prompt on a tab the person opened leaves them where they are', async () => {
  const browser = fakeBrowser(); browser.open(1, { active: true }); browser.open(5);
  const departure = browser.create({ agentTabs: [7] });
  browser.activate(1); browser.activate(5);
  await departure.dialogOpened(5, 'beforeunload');
  assert.equal(browser.tabs.get(5).active, true);
});
