// Tab Custody: which session may use which tab, and which window agents work in. See GLOSSARY.md.
import { isWebPage } from './departure.js';

const fail = (code, message) => { throw Object.assign(new Error(message), { code }); };
// Agent tabs live only in an ordinary, non-incognito window.
export const usable = candidate => !!candidate && candidate.type === 'normal' && !candidate.incognito;
const orphan = () => ({ sessionId: null, created: true, orphaned: Date.now() });

export function createCustody({ storage, tabs, windows, onChange = () => {}, announceWindow = () => {} }) {
  const records = async () => (await storage.session.get('ownership')).ownership || {};
  // Every change reads the latest records and saves them in one step, one change at a time, so no caller holds a copy
  // that could be saved over newer changes (a command that ran past its deadline used to do exactly that).
  let queue = Promise.resolve();
  function change(edit) {
    const run = queue.then(async () => {
      const all = await records(), before = JSON.stringify(all), result = await edit(all);
      if (JSON.stringify(all) !== before) { await storage.session.set({ ownership: all }); onChange(all); }
      return result;
    });
    queue = run.catch(() => {});
    return run;
  }

  const settings = async () => (await storage.local.get('connection')).connection;
  // Window changes are read and saved one at a time too, so an automatic rebind never lands over the person's choice.
  let windowQueue = Promise.resolve();
  function rebinding(edit) {
    const run = windowQueue.then(async () => {
      const config = await settings(), save = await edit(config);
      if (save) await storage.local.set({ connection: config });
      return save;
    });
    windowQueue = run.catch(() => {});
    return run;
  }

  // Chrome gives every window a new ID when it restarts, and may reuse an old ID for another window, so a remembered
  // window that is gone or unsuitable moves to the normal window used last instead of waiting for a click in the popup.
  // Lateef never creates or focuses a window to do this.
  async function liveWindow(windowId) {
    const saved = await windows.get(windowId).catch(() => null);
    if (usable(saved)) return saved;
    const last = await windows.getLastFocused({ windowTypes: ['normal'] }).catch(() => null);
    const next = usable(last) ? last : (await windows.getAll({ windowTypes: ['normal'] })).find(usable);
    if (!next) return null;
    // Re-read inside the queue: a pairing, disconnect or explicit window choice may have landed meanwhile.
    const moved = await rebinding(config => {
      if (!config || config.windowId !== windowId) return false;
      config.windowId = next.id; return true;
    });
    if (moved) announceWindow(next.id);
    return next;
  }
  // The window agents work in, rebinding first if it is gone.
  async function boundWindow() {
    const config = await settings();
    if (!config) fail('NOT_PAIRED', 'Pair the extension first.');
    const found = await liveWindow(config.windowId);
    if (!found) fail('WINDOW_CLOSED', 'No ordinary Chrome window is open. Open a window and try again.');
    return found;
  }

  // The person picks the window in the popup. The caller tells the broker.
  async function chooseWindow(windowId) {
    if (!usable(await windows.get(windowId).catch(() => null))) fail('BAD_WINDOW', 'Choose an ordinary, non-incognito window.');
    await rebinding(config => { if (!config) fail('NOT_PAIRED', 'Pair the extension first.'); config.windowId = windowId; return true; });
    return windowId;
  }

  // May this session use this tab? Returns the tab, or refuses with the reason.
  async function claim(sessionId, tabId) {
    const record = (await records())[tabId];
    if (record?.orphaned) fail('TAB_ORPHANED', 'A session that has ended opened this tab. Take it over with browser_tabs action:"adopt" first.');
    if (!record || record.sessionId !== sessionId) fail('TAB_NOT_SHARED', 'This tab does not belong to this session.');
    const bound = await boundWindow();
    const tab = await tabs.get(tabId).catch(() => null);
    if (!tab) fail('TAB_CLOSED', 'The owned tab was closed.');
    if (tab.windowId !== bound.id) fail('WINDOW_CHANGED', 'This tab is outside the selected window.');
    return tab;
  }

  const opened = (sessionId, tabId) => change(all => { all[tabId] = { sessionId, created: true }; });
  // A session takes over a tab left by one that ended.
  const adopt = (sessionId, tabId) => change(async all => {
    if (!all[tabId]?.orphaned) fail('NOT_ORPHANED', 'Only tabs listed under orphaned can be adopted.');
    const bound = await boundWindow(), tab = await tabs.get(tabId).catch(() => null);
    // A throw here would skip the save, so the forgotten record is returned as a marker and the refusal raised after.
    if (!tab || tab.windowId !== bound.id) { delete all[tabId]; return { gone: true }; }
    all[tabId] = { sessionId, created: true }; return tab;
  }).then(result => result.gone ? fail('TAB_CLOSED', 'That tab is gone.') : result);
  // The tabs a session holds, so the caller can try to close the ones it opened.
  const held = async sessionId => Object.entries(await records()).filter(([, record]) => record.sessionId === sessionId).map(([id, record]) => ({ tabId: Number(id), created: !!record.created }));
  // A session ended. outcomes: tabId → 'left' for each tab that is closed or released; an opened tab that did not
  // leave (unsaved changes, or no answer) stays as an orphan.
  const endSession = (sessionId, outcomes) => change(all => {
    for (const [id, record] of Object.entries(all)) if (record.sessionId === sessionId) {
      if (record.created && outcomes[id] !== 'left') all[id] = orphan(); else delete all[id];
    }
  });

  // The person shares one of their tabs with a session, from the popup.
  async function share(sessionId, tabId) {
    const bound = await boundWindow(), tab = await tabs.get(tabId);
    if (tab.windowId !== bound.id || !isWebPage(tab.url)) fail('TAB_NOT_IN_WINDOW', 'Share an http(s) tab from the selected window.');
    await change(all => {
      if (all[tabId] && all[tabId].sessionId !== sessionId) fail('TAB_BUSY', 'Another session already controls this tab.');
      all[tabId] = { sessionId, created: false };
    });
    return tab;
  }
  // An agent may close only a tab it opened; a tab the person shared is detached when the session ends, never closed.
  async function closable(sessionId, tabId) {
    const tab = await claim(sessionId, tabId);
    if (!(await records())[tabId]?.created) fail('NOT_OWNED', 'Shared user tabs are detached on session close, never closed by the agent.');
    return tab;
  }
  // The broker's live sessions. A session that disappeared without closing (its process was killed, or the companion
  // restarted) may have been mid-work, so its opened tabs stay as orphans. Returns the shared tabs given back.
  const sweep = active => change(all => {
    const live = new Set(active), released = [];
    for (const [id, record] of Object.entries(all)) if (!record.orphaned && !live.has(record.sessionId)) {
      if (record.created) all[id] = orphan(); else { delete all[id]; released.push(Number(id)); }
    }
    return released;
  });
  // A tab is gone (closed by anyone).
  const closed = tabId => change(all => { delete all[tabId]; });

  // Reads. A tab's record ({ sessionId, created, orphaned }) or undefined; every record; the session's and orphaned tabs in the window.
  const lookup = async tabId => (await records())[tabId];
  const isAgentTab = async tabId => !!(await lookup(tabId))?.created;
  const all = () => records();
  async function list(sessionId) {
    const bound = await boundWindow(), held = await records(), inWindow = await tabs.query({ windowId: bound.id });
    return { mine: inWindow.filter(tab => held[tab.id]?.sessionId === sessionId), orphaned: inWindow.filter(tab => held[tab.id]?.orphaned) };
  }

  return { lookup, isAgentTab, all, list, boundWindow, chooseWindow, claim, opened, adopt, held, endSession, share, closable, sweep, closed };
}
