import test from 'node:test';
import assert from 'node:assert/strict';
import { createCustody } from '../extension/custody.js';

// A fake browser: storage that answers a little later (as Chrome's does), windows and tabs.
function fakeBrowser({ windows = [{ id: 1, type: 'normal', incognito: false }], lastFocused = 1, connection = { windowId: 1, port: 1 } } = {}) {
  const later = value => new Promise(resolve => setTimeout(() => resolve(structuredClone(value)), Math.random() * 5));
  const areas = { session: {}, local: connection ? { connection } : {} }, tabs = new Map(), announced = [], changes = [];
  const area = name => ({ get: async key => later(key in areas[name] ? { [key]: areas[name][key] } : {}), set: async items => { await later(); Object.assign(areas[name], structuredClone(items)); } });
  const browser = {
    areas, tabs, announced, changes, windows,
    open(id, windowId = 1, url = 'https://example.test/') { tabs.set(id, { id, windowId, url }); },
    close(id) { tabs.delete(id); },
    create() {
      return createCustody({
        storage: { session: area('session'), local: area('local') },
        tabs: {
          get: async id => { await later(); if (!tabs.has(id)) throw new Error(`No tab with id: ${id}.`); return { ...tabs.get(id) }; },
          query: async ({ windowId }) => [...tabs.values()].filter(tab => tab.windowId === windowId).map(tab => ({ ...tab })),
        },
        windows: {
          get: async id => { const window = browser.windows.find(w => w.id === id); if (!window) throw new Error(`No window with id: ${id}.`); return { ...window }; },
          getLastFocused: async () => ({ ...browser.windows.find(w => w.id === lastFocused) }),
          getAll: async () => browser.windows.filter(w => w.type === 'normal').map(w => ({ ...w })),
        },
        onChange: records => changes.push(Object.keys(records).length),
        announceWindow: id => announced.push(id),
      });
    },
  };
  return browser;
}
const code = (promise, expected) => assert.rejects(promise, error => { assert.equal(error.code, expected, error.message); return true; });

test('overlapping changes are never lost', async () => {
  const browser = fakeBrowser(), custody = browser.create();
  for (let id = 1; id <= 20; id++) browser.open(id);
  await Promise.all(Array.from({ length: 20 }, (_, i) => custody.opened(i % 2 ? 'a' : 'b', i + 1)));
  assert.equal(Object.keys(browser.areas.session.ownership).length, 20);
});

test('a session may use its own tab, and is refused another session\'s tab or one outside the window', async () => {
  const browser = fakeBrowser({ windows: [{ id: 1, type: 'normal', incognito: false }, { id: 2, type: 'normal', incognito: false }] }), custody = browser.create();
  browser.open(5); browser.open(6, 2);
  await custody.opened('a', 5); await custody.opened('a', 6);
  assert.equal((await custody.claim('a', 5)).id, 5);
  await code(custody.claim('b', 5), 'TAB_NOT_SHARED');
  await code(custody.claim('a', 6), 'WINDOW_CHANGED');
  browser.close(5); await code(custody.claim('a', 5), 'TAB_CLOSED');
});

test('an orphan must be adopted before it is used', async () => {
  const browser = fakeBrowser(), custody = browser.create();
  browser.open(5); await custody.opened('a', 5); await custody.endSession('a', { 5: 'kept' });
  await code(custody.claim('a', 5), 'TAB_ORPHANED');
  assert.equal((await custody.adopt('b', 5)).id, 5);
  assert.equal((await custody.claim('b', 5)).id, 5);
});

test('when a session ends, opened tabs that did not close become orphans and shared tabs are released', async () => {
  const browser = fakeBrowser(), custody = browser.create();
  for (const id of [5, 6, 7]) browser.open(id);
  await custody.opened('a', 5); await custody.opened('a', 6); await custody.share('a', 7);
  assert.deepEqual(await custody.held('a'), [{ tabId: 5, created: true }, { tabId: 6, created: true }, { tabId: 7, created: false }]);
  await custody.endSession('a', { 5: 'left', 6: 'unsaved', 7: 'left' });
  assert.deepEqual(Object.keys(browser.areas.session.ownership), ['6']);
  assert.ok(browser.areas.session.ownership[6].orphaned);
});

test('a session that disappears from the broker is ended the same way, and its shared tabs are returned', async () => {
  const browser = fakeBrowser(), custody = browser.create();
  for (const id of [5, 6, 7]) browser.open(id);
  await custody.opened('gone', 5); await custody.share('gone', 6); await custody.opened('alive', 7);
  assert.deepEqual(await custody.sweep(['alive']), [6]);
  assert.ok(browser.areas.session.ownership[5].orphaned);
  assert.equal(browser.areas.session.ownership[6], undefined);
  assert.equal(browser.areas.session.ownership[7].sessionId, 'alive');
});

test('adopting an orphan that is no longer in the window fails and forgets it', async () => {
  const browser = fakeBrowser({ windows: [{ id: 1, type: 'normal', incognito: false }, { id: 2, type: 'normal', incognito: false }] }), custody = browser.create();
  browser.open(5); await custody.opened('a', 5); await custody.endSession('a', {});
  browser.tabs.get(5).windowId = 2;
  await code(custody.adopt('b', 5), 'TAB_CLOSED');
  assert.equal(browser.areas.session.ownership[5], undefined);
});

test('an agent may close a tab it opened but never one the person shared', async () => {
  const browser = fakeBrowser(), custody = browser.create();
  browser.open(5); browser.open(6);
  await custody.opened('a', 5); await custody.share('a', 6);
  assert.equal((await custody.closable('a', 5)).id, 5);
  await code(custody.closable('a', 6), 'NOT_OWNED');
  await code(custody.share('b', 6), 'TAB_BUSY');
});

test('after a restart the saved window is gone: rebind to the ordinary window used last, never an incognito one', async () => {
  const browser = fakeBrowser({ windows: [{ id: 3, type: 'normal', incognito: true }, { id: 4, type: 'popup', incognito: false }, { id: 5, type: 'normal', incognito: false }], lastFocused: 3, connection: { windowId: 1, port: 1 } });
  const custody = browser.create();
  assert.equal((await custody.boundWindow()).id, 5);
  assert.equal(browser.areas.local.connection.windowId, 5); assert.deepEqual(browser.announced, [5]);
  browser.windows.length = 0; await code(custody.boundWindow(), 'WINDOW_CLOSED');
});

test('a window the person chooses is not overwritten by a rebind running at the same time', async () => {
  // The fake's timing is random, so race them many times; without the window queue most rounds lose the choice.
  for (let round = 0; round < 25; round++) {
    const browser = fakeBrowser({ windows: [{ id: 2, type: 'normal', incognito: false }, { id: 5, type: 'normal', incognito: false }], lastFocused: 5, connection: { windowId: 1, port: 1 } });
    const custody = browser.create();
    await Promise.all([custody.boundWindow(), custody.chooseWindow(2)]);
    assert.equal(browser.areas.local.connection.windowId, 2, `round ${round}`);
  }
  await code(fakeBrowser().create().chooseWindow(99), 'BAD_WINDOW');
});
