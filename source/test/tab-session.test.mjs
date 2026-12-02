import test from 'node:test';
import assert from 'node:assert/strict';
import { createTabSessions } from '../extension/tab-session.js';

// A fake Chrome debugger: records commands, lets a test hang chosen ones, and fires events and detaches on demand.
function fakeDebugger({ hang = [] } = {}) {
  const listeners = { event: [], detach: [] }, sent = [], attached = new Set();
  return {
    sent, attached,
    attach: async ({ tabId }) => { attached.add(tabId); },
    detach: async ({ tabId }) => { attached.delete(tabId); },
    sendCommand: ({ tabId }, method, params) => { sent.push([tabId, method, params]); return hang.includes(method) ? new Promise(() => {}) : Promise.resolve({}); },
    onEvent: { addListener: fn => listeners.event.push(fn) },
    onDetach: { addListener: fn => listeners.detach.push(fn) },
    emit: (tabId, method, params) => listeners.event.forEach(fn => fn({ tabId }, method, params)),
    drop: tabId => { attached.delete(tabId); listeners.detach.forEach(fn => fn({ tabId })); },
  };
}
const fakeStorage = (values = { fullControl: true }) => ({ get: async key => (key in values ? { [key]: values[key] } : {}), set: async items => Object.assign(values, items), values });
const fakeScripting = ({ frozen = false } = {}) => ({ executeScript: () => (frozen ? new Promise(() => {}) : Promise.resolve([{ result: true }])) });
const code = (promise, expected) => assert.rejects(promise, error => { assert.equal(error.code, expected, error.message); return true; });
const limits = { enable: 20, command: 40, dialogReport: 5, frozen: 30 };
const sessions = ({ debug = fakeDebugger(), storage = fakeStorage(), scripting = fakeScripting(), opened = [] } = {}) =>
  ({ debug, storage, tabs: createTabSessions({ debugger: debug, storage, scripting, onDialogOpened: (...args) => opened.push(args), limits }) });

test('the standard build never reports a dialog and refuses full control', async () => {
  const tabs = createTabSessions({ debugger: undefined, storage: fakeStorage(), scripting: fakeScripting(), limits });
  assert.deepEqual(await tabs.state(), { available: false, on: false });
  assert.equal(tabs.dialog(5), null);
  await code(tabs.attach(5), 'FULL_CONTROL_UNAVAILABLE');
  await code(tabs.setFullControl(true), 'FULL_CONTROL_UNAVAILABLE');
});

test('with full control switched off, attaching is refused', async () => {
  const { tabs, debug } = sessions({ storage: fakeStorage({ fullControl: false }) });
  await code(tabs.attach(5), 'FULL_CONTROL_OFF');
  assert.equal(debug.attached.size, 0);
});

test('a dialog that opens is reported until it closes, and a "Leave site?" prompt is announced', async () => {
  const opened = [], { tabs, debug } = sessions({ opened });
  await tabs.attach(5);
  debug.emit(5, 'Page.javascriptDialogOpening', { type: 'beforeunload', message: '' });
  assert.deepEqual(tabs.dialog(5), { type: 'beforeunload', message: '' });
  assert.deepEqual(opened, [[5, 'beforeunload']]);
  debug.emit(5, 'Page.javascriptDialogClosed', {});
  assert.equal(tabs.dialog(5), null);
  debug.emit(5, 'Page.javascriptDialogOpening', { type: 'prompt', message: 'Name?', defaultPrompt: 'x' });
  assert.deepEqual(tabs.dialog(5), { type: 'prompt', message: 'Name?', defaultPrompt: 'x' });
});

test('the console and network records keep only the latest 300 entries', async () => {
  const { tabs, debug } = sessions();
  await tabs.attach(5);
  for (let i = 0; i < 305; i++) debug.emit(5, 'Runtime.consoleAPICalled', { type: 'log', args: [{ value: i }] });
  const kept = tabs.entries(5, 'console');
  assert.equal(kept.length, 300); assert.equal(kept[0].text, '5'); assert.equal(kept.at(-1).text, '304');
  debug.emit(5, 'Network.requestWillBeSent', { requestId: 'r', request: { method: 'GET', url: 'https://example.test/' }, type: 'Document' });
  debug.emit(5, 'Network.responseReceived', { requestId: 'r', response: { status: 200, mimeType: 'text/html' } });
  assert.deepEqual(tabs.entries(5, 'network', { clear: true }), [{ id: 'r', method: 'GET', url: 'https://example.test/', type: 'Document', status: 200, mime: 'text/html' }]);
  assert.deepEqual(tabs.entries(5, 'network'), []);
  for (let i = 0; i < 305; i++) debug.emit(5, 'Network.requestWillBeSent', { requestId: String(i), request: { method: 'GET', url: `https://example.test/${i}` }, type: 'Fetch' });
  const sent = tabs.entries(5, 'network'); assert.equal(sent.length, 300); assert.equal(sent[0].id, '5');
});

test('switching full control off lets go of every tab', async () => {
  const { tabs, debug, storage } = sessions();
  await tabs.attach(5); await tabs.attach(6);
  assert.equal(await tabs.setFullControl(false), false);
  assert.equal(storage.values.fullControl, false); assert.equal(debug.attached.size, 0);
  await code(tabs.attach(5), 'FULL_CONTROL_OFF');
});

test('detaching, closing the tab, or Chrome dropping the debugger forgets everything about the tab', async () => {
  for (const end of ['detach', 'forget', 'drop']) {
    const { tabs, debug } = sessions();
    await tabs.attach(5); tabs.setScale(5, 0.5);
    debug.emit(5, 'Runtime.consoleAPICalled', { type: 'log', args: [{ value: 'hi' }] });
    debug.emit(5, 'Page.javascriptDialogOpening', { type: 'alert', message: 'x' });
    if (end === 'detach') await tabs.detach(5); else if (end === 'forget') tabs.forget(5); else debug.drop(5);
    assert.equal(tabs.dialog(5), null, end); assert.deepEqual(tabs.entries(5, 'console'), [], end); assert.equal(tabs.scale(5), 1, end);
    await tabs.attach(5); assert.equal(debug.sent.filter(([, method]) => method === 'Runtime.enable').length, 2, `${end}: attaches afresh`);
  }
});

test('a page whose debugger setup never answers still attaches within the limit', async () => {
  const { tabs } = sessions({ debug: fakeDebugger({ hang: ['Page.enable'] }) });
  const started = Date.now(); await tabs.attach(5);
  assert.ok(Date.now() - started < 500);
});

test('a debugger command that never answers gives up with CDP_TIMEOUT', async () => {
  const { tabs } = sessions({ debug: fakeDebugger({ hang: ['Page.captureScreenshot'] }) });
  await tabs.attach(5);
  await code(tabs.send(5, 'Page.captureScreenshot', {}), 'CDP_TIMEOUT');
  assert.deepEqual(await tabs.send(5, 'Runtime.evaluate', { expression: '1' }), {});
});

test('answering a prompt sends the reply and its text; with no dialog open it says NO_DIALOG', async () => {
  const { tabs, debug } = sessions();
  await tabs.attach(5);
  debug.emit(5, 'Page.javascriptDialogOpening', { type: 'prompt', message: 'Name?', defaultPrompt: '' });
  assert.deepEqual(await tabs.answer(5, 'status'), { dialog: { type: 'prompt', message: 'Name?', defaultPrompt: '' } });
  assert.deepEqual(await tabs.answer(5, 'accept', 'Ada'), { handled: 'accept', dialog: { type: 'prompt', message: 'Name?', defaultPrompt: '' } });
  assert.deepEqual(debug.sent.at(-1), [5, 'Page.handleJavaScriptDialog', { accept: true, promptText: 'Ada' }]);
  assert.equal(tabs.dialog(5), null);
  await code(tabs.answer(5, 'dismiss'), 'NO_DIALOG');
  await code(tabs.answer(5, 'maybe'), 'BAD_ACTION');
});

test('a page frozen by a dialog that opened before attaching is reported as frozen', async () => {
  const { tabs } = sessions({ scripting: fakeScripting({ frozen: true }) });
  assert.deepEqual(await tabs.answer(5, 'status'), { dialog: null, frozen: true });
});
