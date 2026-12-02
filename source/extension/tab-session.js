// Debugger Tab Session: everything about full control's debugger connection to one tab (attaching, commands, the
// console and network records, the screenshot scale, and JavaScript dialogs). See GLOSSARY.md.

import { settle } from './departure.js';

const fail = (code, message) => { throw Object.assign(new Error(message), { code }); };

// debugger: chrome.debugger, or undefined in the standard build (which then never attaches and never sees a dialog).
// storage: chrome.storage.local, holding the person's Full control switch.
export function createTabSessions({ debugger: chromeDebugger, storage, scripting, onDialogOpened = () => {}, limits: given = {} }) {
  const limits = { enable: 2000, command: 10000, dialogReport: 300, frozen: 1500, ...given };
  const attached = new Set(), logs = new Map(), requests = new Map(), dialogs = new Map(), scales = new Map();
  const keep = (list, entry) => { list.push(entry); if (list.length > 300) list.shift(); };

  async function state() { return { available: !!chromeDebugger, on: !!chromeDebugger && (await storage.get('fullControl')).fullControl === true }; }

  async function attach(tabId) {
    const { available, on } = await state();
    if (!available) fail('FULL_CONTROL_UNAVAILABLE', 'This tool needs the Lateef full control extension. Run "lateef extension --full", load that folder at chrome://extensions and pair it.');
    if (!on) fail('FULL_CONTROL_OFF', 'Full control is switched off. Ask the person to turn it on in the Lateef popup.');
    if (attached.has(tabId)) return;
    try { await chromeDebugger.attach({ tabId }, '1.3'); } catch (error) { if (!/already attached/i.test(error.message)) fail('DEBUGGER_BUSY', 'Chrome could not attach to this tab: ' + error.message); }
    attached.add(tabId); logs.set(tabId, []); requests.set(tabId, []);
    // Page.enable never answers while a dialog that opened before attaching is showing, so none of these may wait long.
    for (const domain of ['Runtime.enable', 'Log.enable', 'Network.enable', 'Page.enable']) await settle(chromeDebugger.sendCommand({ tabId }, domain).catch(() => {}), limits.enable);
    // Lets a background tab behave as if focused, so typing and focus-dependent widgets work without activating it.
    await chromeDebugger.sendCommand({ tabId }, 'Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {});
  }

  // The person's switch in the popup. Switching off lets go of every tab.
  async function setFullControl(on) {
    if (!chromeDebugger) fail('FULL_CONTROL_UNAVAILABLE', 'This is the standard Lateef extension.');
    await storage.set({ fullControl: !!on });
    if (!on) for (const tabId of [...attached]) await detach(tabId);
    return !!on;
  }

  // A debugger command to an attached tab, given up on after the time limit.
  const send = (tabId, method, params) => Promise.race([chromeDebugger.sendCommand({ tabId }, method, params), new Promise((_, reject) => setTimeout(() => reject(Object.assign(new Error(`Chrome did not answer ${method} in time.`), { code: 'CDP_TIMEOUT' })), limits.command))]);

  // A JavaScript dialog (alert, confirm, prompt, or "Leave site?" from beforeunload) freezes the page until answered.
  // Only tabs the debugger is attached to report them. null when none is open.
  const dialog = tabId => dialogs.get(tabId) ?? null;
  // Report or answer the tab's dialog. action: status (default), accept or dismiss; promptText answers a prompt.
  // Returns { dialog } for status, { dialog: null, frozen: true } when the page is frozen by a dialog that opened
  // before Lateef attached (it can be seen frozen but not answered), or { handled, dialog } once answered.
  async function answer(tabId, action = 'status', promptText) {
    await attach(tabId);
    if (!dialogs.has(tabId)) await new Promise(resolve => setTimeout(resolve, limits.dialogReport)); // a dialog already open is reported on attach
    const open = dialog(tabId);
    if (!open) {
      const responsive = await settle(scripting.executeScript({ target: { tabId, frameIds: [0] }, func: () => true }).then(() => true, () => true), limits.frozen, false);
      if (!responsive) return { dialog: null, frozen: true };
    }
    if (action === 'status') return { dialog: open };
    if (!['accept', 'dismiss'].includes(action)) fail('BAD_ACTION', 'Use status, accept or dismiss.');
    if (!open) fail('NO_DIALOG', 'No dialog is open on this tab.');
    await send(tabId, 'Page.handleJavaScriptDialog', { accept: action === 'accept', ...(open.type === 'prompt' && promptText !== undefined ? { promptText: String(promptText) } : {}) });
    dialogs.delete(tabId);
    return { handled: action, dialog: open };
  }

  // The console or network record collected since full control first touched the tab. clear empties it after reading.
  function entries(tabId, kind, { clear = false } = {}) {
    const list = (kind === 'console' ? logs : requests).get(tabId) || [], copy = list.map(entry => ({ ...entry }));
    if (clear) list.length = 0;
    return copy;
  }

  // Screenshot pixels per CSS pixel for the tab's latest screenshot, so input coordinates can be read off it.
  const scale = tabId => scales.get(tabId) || 1;
  const setScale = (tabId, value) => { scales.set(tabId, value); };

  // Everything about a tab goes in one step, whether Lateef let go, the tab closed, or Chrome dropped the debugger.
  function forget(tabId) { attached.delete(tabId); dialogs.delete(tabId); logs.delete(tabId); requests.delete(tabId); scales.delete(tabId); }
  async function detach(tabId) { if (!attached.has(tabId)) return; forget(tabId); await chromeDebugger?.detach({ tabId }).catch(() => {}); }
  chromeDebugger?.onDetach.addListener(source => forget(source.tabId));

  chromeDebugger?.onEvent.addListener((source, method, params) => {
    const tabId = source.tabId, log = logs.get(tabId), sent = requests.get(tabId); if (!log) return;
    if (method === 'Page.javascriptDialogOpening') {
      dialogs.set(tabId, { type: params.type, message: String(params.message || '').slice(0, 500), ...(params.type === 'prompt' ? { defaultPrompt: String(params.defaultPrompt || '').slice(0, 200) } : {}) });
      onDialogOpened(tabId, params.type);
      return;
    }
    if (method === 'Page.javascriptDialogClosed') { dialogs.delete(tabId); return; }
    if (method === 'Runtime.consoleAPICalled') keep(log, { level: params.type, text: params.args.map(arg => arg.value !== undefined ? String(arg.value) : arg.description || arg.type).join(' ').slice(0, 1000) });
    else if (method === 'Runtime.exceptionThrown') keep(log, { level: 'exception', text: String(params.exceptionDetails.exception?.description || params.exceptionDetails.text).slice(0, 1000) });
    else if (method === 'Log.entryAdded') keep(log, { level: params.entry.level, text: String(params.entry.text).slice(0, 1000), ...(params.entry.url ? { url: params.entry.url } : {}) });
    else if (method === 'Network.requestWillBeSent') keep(sent, { id: params.requestId, method: params.request.method, url: params.request.url.slice(0, 500), type: params.type });
    else if (method === 'Network.responseReceived') { const entry = sent.findLast(r => r.id === params.requestId); if (entry) { entry.status = params.response.status; entry.mime = params.response.mimeType; } }
    else if (method === 'Network.loadingFailed') { const entry = sent.findLast(r => r.id === params.requestId); if (entry) entry.failed = params.errorText; }
  });

  return { state, attach, detach, forget, send, setFullControl, dialog, answer, entries, scale, setScale };
}
