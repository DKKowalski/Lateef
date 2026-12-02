# Glossary

Lateef's own words, so people and agents mean the same thing. Keep each entry to one line.

- **Agent-opened tab**: a tab Lateef opened for an agent session (`created` in the ownership record). An agent may close it; a tab the person shared is never closed by an agent.
- **Shared tab**: a tab the person handed to one session from the popup. The session may use it but not close it; it is released when the session ends.
- **Orphan**: an agent-opened tab whose session ended without closing it (killed client, or unsaved changes). Any session can list it and adopt it.
- **Paired window**: the Chrome window agents work in. When it is gone (Chrome restarted, or it was closed), Lateef rebinds to the ordinary window used last.
- **Tab Custody**: which session may use which tab (ownership records: opened, shared, orphaned) and which window agents work in, with every change made one at a time so none is lost. Lives in `extension/custody.js`.
- **Claim**: Tab Custody's check that a session may act on a tab: its own, not orphaned, still open, and in the paired window.
- **Sweep**: ending the sessions the broker no longer lists: their opened tabs become orphans and their shared tabs are given back.
- **Debugger Tab Session**: full control's debugger connection to one tab: attaching, commands with a time limit, the console and network records, the screenshot scale, and JavaScript dialogs, all forgotten in one step when the tab or the connection goes. The standard build has none and never reports a dialog. Lives in `extension/tab-session.js`.
- **Agent Activity**: what each connected client did last and where ("Typing on example.com"), shown under "Right now" in the popup; a client counts as busy for a minute after its last action. The page marker uses the same wording. Lives in `extension/activity.js`.
- **Page Departure**: leaving an agent's page (close, navigate, reload, back, forward) without stealing the person's focus or losing their unsaved work. Lives in `extension/departure.js`.
- **Unsaved check**: asking a page, with a synthetic `beforeunload`, whether it would say "Leave site?", without showing anything.
- **Release / rearm**: switching a page's "Leave site?" handling off after the person agreed to discard (`discard:true`), and back on if the page did not actually leave.
- **Giving back the front**: when Chrome switches to an agent's tab to show "Leave site?", switching the person back to the tab they were on.
- **Careful leave**: the session-end close, where a page that does not answer the unsaved check is kept as an orphan instead of closed.
- **Full control**: the separate extension build with Chrome's debugger permission (screenshots, real input, scripts, dialogs), switched on by the person in the popup.
