// Agent Activity: what each connected client did last, in words for the popup and the on-page marker. See GLOSSARY.md.

// One wording for every place that says what an agent is doing.
const WORDS = { snapshot: 'Reading', text: 'Reading', find: 'Looking', wait: 'Waiting', scroll: 'Scrolling', hover: 'Hovering', press: 'Pressing a key', history: 'Going back', navigate: 'Opening', screenshot: 'Looking at the page', input: 'Using the mouse and keyboard', evaluate: 'Running a script', console: 'Reading the logs', network: 'Reading the logs', click: 'Clicking', fill: 'Typing', upload: 'Attaching a file', dialog: 'Answering a dialog' };
export const doing = method => WORDS[method] || 'Working';

// A client counts as busy for a minute after its last action.
const BUSY_FOR = 60_000;
const host = url => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };

// Two sessions of one client (two Claude Code windows) share a name; number them in connection order so they can be told apart.
export function sessionLabels(sessions) {
  const total = {}, seen = {}, labels = {};
  for (const { name } of sessions) total[name] = (total[name] || 0) + 1;
  for (const { id, name } of sessions) labels[id] = total[name] > 1 ? `${name} (${seen[name] = (seen[name] || 0) + 1})` : name;
  return labels;
}

// sessions: the broker's clients; records: Tab Custody's ownership records; last: sessionId → { method, url, at }.
export function activityRows({ sessions, records, last, now }) {
  const labels = sessionLabels(sessions);
  return sessions.map(({ id }) => {
    const name = labels[id];
    const tabs = Object.values(records).filter(record => record.sessionId === id).length, recent = last[id];
    const active = !!recent && now - recent.at < BUSY_FOR, where = active ? host(recent.url) : '';
    const line = active ? doing(recent.method) + (where ? ' on ' + where : '') : tabs ? `${tabs} ${tabs === 1 ? 'tab' : 'tabs'}, idle` : 'No tabs yet';
    return { id, name, line, tabs, active };
  });
}
