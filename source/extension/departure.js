// Page Departure: leaving an agent's page (close, navigate, reload, back, forward) without stealing the person's focus
// and without losing their unsaved work. See GLOSSARY.md.

export const settle = (promise, ms, fallback) => Promise.race([promise, new Promise(resolve => setTimeout(() => resolve(fallback), ms))]);
export const isWebPage = url => { try { return ['http:', 'https:'].includes(new URL(url).protocol); } catch { return false; } };

// tabs: chrome.tabs (get, query, update, remove, reload). page: the in-page half, chromePage() below or a fake.
// isAgentTab(tabId): whether an agent opened the tab. hasDialog(tabId): whether a dialog is open on it.
export function createDeparture({ tabs, page, isAgentTab, hasDialog, limits: given = {} }) {
  const limits = { probe: 1500, close: 2500, start: 1500, history: 2500, front: 800, poll: 50, historyPoll: 100, restore: 2000, dialog: 50, ...given };
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
  const gone = async tabId => !(await tabs.get(tabId).catch(() => null));

  // how: close, navigate (with url), reload, back or forward. from: the page's URL as the caller last read it.
  // discard: the person agreed to lose the changes, so the page's prompt is switched off, and back on if the page stays.
  // careful: a page that does not answer the unsaved check counts as unsaved (used when a session ends).
  // Returns left, unsaved (refused, nothing done), kept (Chrome kept the tab open), dialog (a dialog holds the page),
  // or noHistory (no page to go back or forward to).
  async function leave(tabId, { how, url, from, discard = false, careful = false }) {
    if (how === 'close') {
      if (!(await mayLeave(tabId, discard, careful))) return 'unsaved';
      const left = await keepFront(tabId, async () => { await settle(tabs.remove(tabId).catch(() => {}), limits.close); return gone(tabId); });
      if (!left && discard) await settle(page.rearm(tabId), limits.probe);
      return left ? 'left' : 'kept';
    }
    const before = from ?? (await tabs.get(tabId)).url, move = () => startMove(tabId, how, url, before);
    if (!isWebPage(before)) return move();
    if (!(await mayLeave(tabId, discard, careful))) return 'unsaved';
    try { return await keepFront(tabId, move); } finally { if (discard) await settle(page.rearm(tabId), limits.probe); }
  }

  // Discarding switches the page's prompt off; otherwise the page must not object (or, when careful, must answer).
  async function mayLeave(tabId, discard, careful) {
    if (discard) { await settle(page.release(tabId), limits.probe); return true; }
    const dirty = await settle(page.unsaved(tabId), limits.probe, null);
    return !(dirty || (careful && dirty === null));
  }

  // Start the move and wait until it has begun, so beforeunload has run before the prompt could be switched back on.
  async function startMove(tabId, how, url, before) {
    if (how === 'back' || how === 'forward') {
      await page.go(tabId, how === 'back' ? -1 : 1);
      for (const end = Date.now() + limits.history; Date.now() < end;) { await pause(limits.historyPoll); if ((await tabs.get(tabId)).url !== before) return 'left'; }
      return 'noHistory';
    }
    if (how === 'navigate') await tabs.update(tabId, { url }); // never activates the tab
    else if (how === 'reload') await tabs.reload(tabId);
    else throw new Error(`Unknown departure: ${how}`);
    for (const end = Date.now() + limits.start; Date.now() < end && !hasDialog(tabId);) {
      const now = await tabs.get(tabId);
      if (now.status === 'loading' || (how === 'navigate' && now.url !== before)) break;
      await pause(limits.poll);
    }
    return hasDialog(tabId) ? 'dialog' : 'left';
  }

  // If Chrome brings the agent's tab forward to show "Leave site?", put the person's own tab back in front; the prompt
  // stays open on the agent's tab. Chrome shows it a moment after a reload or history step returns, so keep watching.
  async function keepFront(tabId, run) {
    const tab = await tabs.get(tabId).catch(() => null), [front] = tab ? await tabs.query({ windowId: tab.windowId, active: true }) : [];
    try { return await run(); }
    finally {
      if (front && front.id !== tabId) for (let end = Date.now() + limits.front; Date.now() < end;) {
        const [now] = await tabs.query({ windowId: tab.windowId, active: true }).catch(() => []);
        if (now?.id === tabId) { await tabs.update(front.id, { active: true }).catch(() => {}); break; }
        if (now?.id !== front.id) break; // the person switched tabs themselves
        await pause(limits.poll);
      }
    }
  }

  // Which tab each window showed before its latest switch, so a switch Chrome made to show a prompt can be undone.
  const fronts = new Map();
  function tabActivated({ tabId, windowId }) { const was = fronts.get(windowId); fronts.set(windowId, { tabId, previous: was?.tabId, at: Date.now() }); }

  // Chrome switches to a tab to show its "Leave site?" prompt. On a tab an agent opened, give the person their tab back;
  // the prompt stays open there. Other dialogs are not shown by switching, and a tab the person opened stays theirs.
  async function dialogOpened(tabId, type) {
    if (type !== 'beforeunload') return;
    await pause(limits.dialog); // let Chrome finish the switch
    if (!(await isAgentTab(tabId))) return;
    const tab = await tabs.get(tabId).catch(() => null), front = tab && fronts.get(tab.windowId);
    if (tab?.active && front?.tabId === tabId && front.previous && Date.now() - front.at < limits.restore) await tabs.update(front.previous, { active: true }).catch(() => {});
  }

  return { leave, tabActivated, dialogOpened };
}

// The in-page half, run in every frame of the page's own JavaScript world.
export function chromePage(scripting) {
  const inject = (tabId, func, extra = {}) => scripting.executeScript({ target: { tabId, allFrames: true }, world: 'MAIN', func, ...extra });
  return {
    // Ask the page whether it would object to leaving: a synthetic beforeunload runs its handlers without any prompt.
    // true: it would ask; false: it would not; null: the page could not be asked.
    unsaved: tabId => inject(tabId, () => {
      if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return false; // Chrome never prompts then
      const event = document.createEvent('BeforeUnloadEvent'); event.initEvent('beforeunload', false, true);
      window.dispatchEvent(event);
      return event.defaultPrevented || (typeof event.returnValue === 'string' && event.returnValue !== '');
    }, { injectImmediately: true }).then(results => results.some(frame => frame?.result === true), () => null),
    // Only after the person agreed to lose the changes: switch off the page's "Leave site?" handling. Handlers run in
    // any order, so the two ways of asking are made to do nothing. rearm() puts it back if the page is still there.
    release: tabId => inject(tabId, () => {
      if (window.__lateefReleased) return;
      const preventDefault = Event.prototype.preventDefault, returnValue = Object.getOwnPropertyDescriptor(BeforeUnloadEvent.prototype, 'returnValue');
      const handler = window.onbeforeunload, stop = event => { window.__lateefFired = true; event.stopImmediatePropagation(); };
      window.onbeforeunload = null;
      Event.prototype.preventDefault = function () { if (this.type !== 'beforeunload') return preventDefault.call(this); };
      Object.defineProperty(BeforeUnloadEvent.prototype, 'returnValue', { configurable: true, get: () => '', set: () => {} });
      window.addEventListener('beforeunload', stop, { capture: true });
      window.__lateefReleased = () => {
        Event.prototype.preventDefault = preventDefault; Object.defineProperty(BeforeUnloadEvent.prototype, 'returnValue', returnValue);
        window.removeEventListener('beforeunload', stop, { capture: true }); if (window.onbeforeunload === null) window.onbeforeunload = handler;
        delete window.__lateefReleased; delete window.__lateefFired;
      };
    }, { injectImmediately: true }).catch(() => {}),
    rearm: tabId => inject(tabId, async () => {
      // A leave that is under way fires beforeunload a moment later; wait for it, so the page's handling is not back in time to ask.
      for (let waited = 0; waited < 500 && window.__lateefReleased && !window.__lateefFired; waited += 50) await new Promise(resolve => setTimeout(resolve, 50));
      window.__lateefReleased?.();
    }).catch(() => {}),
    // Chrome's own back button skips pages the person never interacted with, which is every page an agent visits.
    // history.go() in the page moves exactly one entry, so that is used instead.
    go: (tabId, delta) => scripting.executeScript({ target: { tabId }, world: 'ISOLATED', func: step => { history.go(step); }, args: [delta] }),
  };
}
