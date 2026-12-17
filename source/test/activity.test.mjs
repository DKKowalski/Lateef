import test from 'node:test';
import assert from 'node:assert/strict';
import { activityRows, sessionLabels } from '../extension/activity.js';

const sessions = [{ id: 'a', name: 'claude-code' }, { id: 'b', name: 'codex' }];
const now = 1_000_000;

test('a client that just acted says what it is doing and where', () => {
  const rows = activityRows({ sessions, records: { 5: { sessionId: 'a', created: true } }, last: { a: { method: 'fill', url: 'https://www.example.com/forms/post', at: now - 2000 } }, now });
  assert.deepEqual(rows[0], { id: 'a', name: 'claude-code', line: 'Typing on example.com', tabs: 1, active: true });
});

test('a quiet client counts its tabs, and one with none says so', () => {
  const records = { 5: { sessionId: 'a', created: true }, 6: { sessionId: 'a', created: false }, 7: { sessionId: null, created: true, orphaned: 1 } };
  const rows = activityRows({ sessions, records, last: { a: { method: 'snapshot', url: 'https://example.com/', at: now - 5 * 60_000 } }, now });
  assert.deepEqual(rows.map(row => row.line), ['2 tabs, idle', 'No tabs yet']);
  assert.deepEqual(rows.map(row => row.active), [false, false]);
});

test('one tab reads as singular', () => {
  const rows = activityRows({ sessions: [sessions[0]], records: { 5: { sessionId: 'a', created: true } }, last: {}, now });
  assert.equal(rows[0].line, '1 tab, idle');
});

test('two sessions of the same client are told apart, in connection order', () => {
  const twins = [{ id: 'a', name: 'claude-code' }, { id: 'b', name: 'codex' }, { id: 'c', name: 'claude-code' }];
  assert.deepEqual(sessionLabels(twins), { a: 'claude-code (1)', b: 'codex', c: 'claude-code (2)' });
  assert.deepEqual(activityRows({ sessions: twins, records: {}, last: {}, now }).map(row => row.name), ['claude-code (1)', 'codex', 'claude-code (2)']);
});
