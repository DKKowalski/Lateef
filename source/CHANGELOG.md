# Changelog

## 0.2.0-beta.17

Upgrading: update the companion and the extension together. Chrome Web Store installs update by themselves; for an unpacked install, replace the files in the folder Chrome already loads (`npx lateef@0.2.0-beta.17 extension --full <that folder>`) and click reload on Lateef at chrome://extensions. Then close your AI clients and run `npx lateef@latest stop` so the next session starts the new companion.

- `browser_click` moves focus the way a real mouse press does: to the pressed control (or the nearest focusable element around it), or off everything when nothing there can take focus. A page that cancels mousedown keeps its focus. Some forms work out which button submitted them from the focused element rather than from the click. Reddit's post composer is one: its flair "Add" and its "Post" button ignored Lateef's click because focus stayed on the previous control. Tested live on Reddit's flair dialog: with the old click, "Add" did nothing; with the beta.17 press, the flair was applied. The clicks are still untrusted DOM events.

## 0.2.0-beta.16

Upgrading: update the companion and the extension together. Chrome Web Store installs update by themselves; for an unpacked install, replace the files in the folder Chrome already loads (`npx lateef@0.2.0-beta.16 extension --full <that folder>`) and click reload on Lateef at chrome://extensions. Then close your AI clients and run `npx lateef@latest stop` so the next session starts the new companion.

- `browser_click` finishes its press with a click from the same mouse: the same pointer, the same whole-pixel position and a click count of 1. Before, the last click looked like a keyboard-style click with no position, and controls that check the click matches the press ignored it. (This entry first named Reddit's flair picker; testing on Reddit showed its cause was focus, fixed in beta.17.) Links that open in another tab get the same press. Clicks are still untrusted DOM events; nothing impersonates real input.
- A control that disables itself while being pressed gets no click, as in a browser, and `browser_click` answers `activated: false` instead of risking a second submission. Controls disabled by a surrounding `<fieldset>` count as disabled.
- If the page removes the element while it is being pressed, `browser_click` fails with `ELEMENT_CHANGED` and warns that the page may already have acted. If the page only replaces something inside it (an icon in a button), the click goes to the element, as a browser's would.
- A dropdown option that picks itself on mousedown and closes its list is reported as chosen.
- The popup tells two sessions of the same client apart: "claude-code (1)" and "claude-code (2)". A long client name wraps inside the Share button instead of spilling out of it, the activity line wraps to show the site, and hovering a name shows it in full.
- The extension's version number is now 0.2.0.16 (it was 0.2.0 for every beta), so the Chrome Web Store can deliver it as an update. Each release raises the last number.
- The `browser_click` description tells agents that a successful click means the events were sent, not that the app accepted them, and to check the page before retrying anything that changes data.

## 0.2.0-beta.15

Upgrading: replace the files in the folder Chrome already loads (`npx lateef@0.2.0-beta.15 extension --full <that folder>`) and click reload on Lateef at chrome://extensions. Only the extension DOM script changed, so the companion does not need restarting.

- Clicking an icon-only button, submit button, link, label or direct SVG reference whose hit target is an SVG (or other non-`HTMLElement`) node now dispatches a bubbling, cancelable, composed `click` event instead of throwing `spot.click is not a function`. Applied consistently to `browser_click`, custom dropdown option clicks, and `browser_fill` toggles.

## 0.2.0-beta.14

Upgrading: update the companion and the extension together. Replace the files in the folder Chrome already loads (`npx lateef@0.2.0-beta.14 extension --full <that folder>`) and click reload on Lateef at chrome://extensions; then close your AI clients and run `npx lateef@latest stop` so the next session starts the new companion.

- The popup shows what each AI client is doing, under "Right now": "Typing on example.com", or how many tabs it holds when idle, with a dot that fills while it is busy. The page marker uses the same words.
- Dropdowns are filled by the label a person sees. A native select matches an option's visible label as well as its value, and an unknown choice fails with `BAD_VALUE` listing the options instead of blanking the field. A custom dropdown (a combobox, or a button that opens a listbox) is opened and the matching option clicked; a typeahead takes the text and picks the exact suggestion.
- The MCP server exits within five seconds of its client going, so it can never keep a client waiting.
- Measured: on three small tasks, five runs each, Claude Code with Lateef used 38–53% fewer tokens than Claude Code with Claude in Chrome and finished in 28–43% of the time; all 45 runs were correct. The report, prompts and raw runs ship in `benchmarks/2026-12-02/`.
- The website lists all 22 tools, grouped, under the drawn gallery.

## 0.2.0-beta.13

Upgrading: replace the files in the folder Chrome already loads (`npx lateef@latest extension --full ~/lateef-extension-full`) and click reload on Lateef at chrome://extensions. Only the popup changed, so the companion does not need restarting.

- A quieter popup. The settings are switches in one grouped panel, the AI clients are one grouped list with the choice on the right, buttons give a small press, and Disconnect sits beside the version instead of as a red link.
- The popup says plainly that every connected AI client opens its own tabs in this window. "Share this tab with" is only for handing over a tab you already have open. With one client connected there is nothing to choose, so the button names it: "Share this tab with claude-code".
- Reduced motion keeps only fades and colour changes in the popup.

## 0.2.0-beta.12

Upgrading: update the companion and the extension together. To keep the pairing, replace the files in the folder Chrome already loads (`npx lateef@latest extension --full ~/lateef-extension-full`) and click reload on Lateef at chrome://extensions; loading a new folder installs a new, unpaired extension.

- No more errors on chrome://extensions while the companion is not running. The extension now asks the companion's `/health` first with a plain request, which Chrome does not record, and retries quietly until it answers. Before, every reconnect attempt was recorded as a WebSocket error.
- Full control forgets a tab's screenshot scale when the tab closes or Chrome drops the debugger, so coordinates on a later tab with the same ID are not scaled by an old screenshot.
- Inside: full control's per-tab debugger state (attaching, commands, console and network records, screenshot scale, dialogs) lives in `extension/tab-session.js` (Debugger Tab Session), tested against a fake debugger (11 new tests).

## 0.2.0-beta.11

Upgrading: update the companion and the extension together, then reload the extension.

- `lateef install claude --all-profiles` registers Lateef in every Claude Code account at once: the default `~/.claude.json` and each `~/.claude-*` folder used through `CLAUDE_CONFIG_DIR`. Each configuration is backed up first. Installing into one account now says which, and points to this option.
- Typing is refused when the cursor is in a password field inside a frame or a web component (full control). Before, only the top page was checked.
- Ownership can no longer be lost. A command that ran past its deadline could save an old copy of the tab ownership records over newer changes; every change now goes through one queue. An automatic window rebind after a restart can no longer land over a window the person just chose in the popup.
- Choosing a window that does not exist in the popup now reports `BAD_WINDOW`.
- Docs: the README and install page show the one-flag session (`claude --mcp-config "$(npx -y lateef@latest config)"`). Privacy and security pages now say the full control build has Chrome's debugger permission, the README states the 25 MiB upload cap, and the site links private vulnerability reporting.
- Inside: leaving a page lives in `extension/departure.js` (Page Departure) and tab ownership and window binding in `extension/custody.js` (Tab Custody), each with unit tests against a fake browser (19 new tests). `GLOSSARY.md` defines Lateef's terms.

## 0.2.0-beta.10

Upgrading: update the companion and the extension together, then reload the extension.

- No more re-pointing after a restart. Chrome gives windows new IDs when it restarts, so the paired window was lost and the popup had to be used again. Now, when the paired window is gone (or its ID belongs to a popup or incognito window), Lateef moves to the ordinary window you used last. It never creates or focuses a window, and never uses an incognito one.
- Agent tabs no longer jump to the front to ask "Leave site?". Chrome brings a tab forward to show that prompt. Before closing, navigating, reloading or going back or forward, Lateef now asks the page itself, in every frame (a synthetic `beforeunload`, which shows nothing), and, if it would object, leaves the tab alone: `browser_tabs` close answers `closed:false, unsaved:true`, and navigate and history fail with `UNSAVED_CHANGES`. Passing `discard:true` leaves anyway, without a prompt, once the person agrees to lose the changes. A session that ends keeps such tabs as orphans without prompting. If the prompt opens anyway (the page opened it itself, or did not answer the check in time), the full control build puts the person's own tab back in front for tabs the agent opened; the prompt stays on the agent's tab for `browser_dialog`. The standard build puts it back only when it was Lateef's own close, navigation, reload or history step that caused it.
- Typing by reference (`browser_input` type with ref) aims at a part of the element a pointer would actually hit, not only its centre, and checks that the cursor landed in it (through shadow roots) before typing. A click that swaps in a different editor (click-to-edit) is accepted. If the cursor is elsewhere, Lateef focuses the element directly, and if that fails too it types nothing and answers `TYPE_TARGET_MISSED`. Before, a click that missed the field typed into whichever field had the cursor, which on X looked like doubled text.

## 0.2.0-beta.9

Upgrading: update the companion and the extension together, then reload the extension.

Fixes from filling in a Slate application portal through Lateef (17 November 2026):

- `browser_dialog` (full control) reports and answers JavaScript dialogs: alert, confirm, prompt and "Leave site?". While one is open, other calls on that tab fail at once with `DIALOG_OPEN` instead of hanging, and `browser_navigate` reports the dialog. Dismissing "Leave site?" keeps the unsaved changes.
- `browser_tabs` close no longer hangs on a page that asks before leaving. It answers `closed:false` with the dialog. Closing a tab that is already gone answers `alreadyClosed`, so a retry is safe.
- A command the page never answers gives up at its deadline, so one frozen tab no longer holds up every other command.
- Sessions renew a lease. When a client is killed without closing, its session ends within a minute. Tabs it opened stay open as orphans, which `browser_tabs` list shows and `action:"adopt"` takes over, instead of belonging to no one. When a client closes normally, its tabs still close. If a tab refuses to close because of unsaved changes, it stays open as an orphan.
- A form that submits into a named iframe on the page (Slate's `fw_lazy_commit`) can be clicked; only forms that would open another window are refused. Clicking a checkbox or field inside such a form is never treated as a submission.
- A stale reference says why it is stale: it comes from an older snapshot, the page has loaded again since, or the element was removed.
- The README recommends registering Lateef with `lateef install` rather than through an ad-hoc bridge, and notes that each Claude account needs its own registration.

## 0.2.0-beta.8

- `browser_click` starts its events at the innermost element under the reference's centre, as a real click does, so apps that listen on an inner element (Slack's sidebar rows) respond.

## 0.2.0-beta.7

Upgrading: as for beta 6, update the companion and the extension together.

Fixes from posting on LinkedIn, X and Slack through Lateef (16 November 2026):

- `browser_click` sends pointer and mouse down/up before the click, so controls that act on mousedown (Slack's sidebar, X's composer buttons) respond.
- `browser_find` searches the whole page instead of stopping at the snapshot's 300-element limit, so a control near the end of a long page (a thread's "Also send" checkbox) is found.
- `browser_input` takes `ref` from a snapshot instead of coordinates, aiming at the element itself; `type` with `ref` clicks the element first.
- `browser_input` type turns line breaks into Shift+Enter, which breaks the line without sending a chat message; `newline: "Enter"` types plain Enter.
- `browser_input` key: Meta or Control with A, C, X, V, Z run select all, copy, cut, paste and undo, which simulated keys did not do on macOS.

## 0.2.0-beta.6

Upgrading: close your AI client, run `npx lateef@latest stop`, re-run the install command for your client, run `npx lateef@latest extension` and reload the extension in Chrome. Update both together: a beta 6 extension will not connect to an older companion. A beta 6 companion still accepts older extensions.

Fixes from the Gmail and Google Cloud billing field report (15 November 2026):

- Custom controls get references. A `<label>` around a hidden radio or checkbox stands in for it, and elements with ARIA roles such as radio, checkbox, switch, combobox, option, menuitem and tab are actionable. Names follow aria-labelledby before aria-label. Snapshots show checked, expanded/collapsed and a custom select's current choice. `browser_fill` with true/false sets custom radios, checkboxes and switches.
- `browser_text` reads an open modal or large dialog (such as an attachment viewer) instead of the page underneath, and says which it read (`scope`). `scope: "page"` reads everything; `selector` reads one element.
- `browser_snapshot`, `browser_find` and `browser_wait` take `selector` to read inside one element, and `frames: false` to skip iframes such as chat widgets.
- `browser_wait` looks in every frame, and returns the current title and URL.
- `browser_navigate` and `browser_tabs` action:"new" take `expect`: text the new view shows. They wait up to 10 seconds for it before returning or reading, so an agent does not act on the previous view of a client-rendered app.
- Downloads are attributed for 15 seconds after an action, up from 4, including downloads from links that open in a new tab.
- `browser_find` accepts `query` as well as `text`.

Security: the extension and the companion now prove the pairing to each other. Each side answers the other's fresh challenge with a proof derived from the token, so the token itself is no longer sent. Before pairing, the companion must prove it issued the pairing code before the extension sends it. A program squatting the port can no longer capture a token or a pairing.

## 0.2.0-beta.5

Upgrading: close your AI client, run `npx lateef@latest stop`, and re-run the install command for your client. The extension is unchanged from beta 4.

- `browser_tabs` action:"new" and `browser_navigate` take `read: "text"` or `read: "snapshot"` to return the page in the same call, and `browser_batch` can end with a `close` step. The server no longer tells clients to call `browser_status` first. Together these remove two or three model turns from a simple read.

## 0.2.0-beta.4

Upgrading: close your AI client, run `npx lateef@latest stop`, re-run the install command for your client, run `npx lateef@latest extension` and reload the extension in Chrome.

- Snapshots are plain lines by default, one per element, instead of JSON that listed every element twice. On the two pages measured they are 55–80% smaller than in beta 3. `format: "json"` returns the old shape and `filter: "interactive"` keeps only actionable lines. References are shorter, radios and submit inputs have their real roles, checkboxes and radios report `checked`, and a label is no longer repeated beside its control.

- Full control, as a separate opt-in build (`lateef extension --full`): `browser_screenshot`, `browser_input` (real mouse and keyboard), `browser_evaluate`, `browser_console` and `browser_network`, through Chrome's debugger. Off until switched on in the popup; works on background tabs.
- `browser_history` (back, forward, reload) and `browser_downloads` (files a session caused Chrome to download). Adds the `downloads` permission.
- Uploads up to 25 MiB (was 2 MiB). Large files are sent to the page in pieces and arrive byte for byte.
- Six new tools: `browser_text`, `browser_wait`, `browser_scroll`, `browser_hover`, `browser_press`, and `browser_batch`, which runs up to 20 steps in one call.
- Iframes: snapshots and finds read every frame, and fill, click, press, hover and upload work inside them.
- Presence: you can now tell when an agent is working. The toolbar icon shows how many tabs an agent controls; tabs the agent opens are collected in an orange "Lateef" tab group; controlled pages show a small chip in a corner that says what the agent is doing (reading, clicking, typing, attaching) and a little flag that hops to whatever is being clicked, filled or attached. The chip steps aside when your mouse comes near. The popup has a switch to turn the tab group and page markers off. Adds the `tabGroups` permission.
- The flag is a drawing. Actions are still DOM actions; no mouse or keyboard events are produced, and background tabs are not delayed by it.
- `browser_fill` now works in rich text editors that keep their own model (the kind used by X's composer and many comment boxes): the text is offered as a paste first, with the old DOM edit as the fallback. The result says which path was used.
- Snapshots report the contents of an editable region as its `value` (up to 2,000 characters), so text placed in an editor can be read back before submitting.
- Windows: npx cache paths are recognised with either path separator. CI runs on Ubuntu, macOS and Windows.

## 0.2.0-beta.3

- First npm release. `lateef install <codex|claude|cursor>` registers the MCP server with a client; `lateef extension` copies the Chrome extension to a stable folder for Load unpacked.
- A copy run through npx registers itself as `npx -y lateef@<version> mcp`, so the client keeps working if the npx cache is cleared.
- Extension: a standing 30-second alarm reconnects after the service worker is suspended or the computer sleeps; previously it stayed disconnected until the popup was opened.
- Popup: clearer status, sharing controls only when a client is connected, stale-worker notice.

## 0.2.0-beta.2

- Breaking rename: the command is now only `lateef` (`node bin/lateef.mjs`); the state directory override is only `LATEEF_STATE_DIR`, and `LATEEF_TEST_CHROMIUM` selects the test Chromium.
- Upgrading: the state directory moved from `~/.config/quiet-chrome` to `~/.config/lateef`; move it, or pair again.
- Broker no longer exits on malformed extension frames (non-object or invalid JSON closes the socket) and survives stray unhandled rejections; commands carry an optional `deadline` so the extension skips work the client already saw time out; the extension reconnects with 1–30 s exponential backoff, avoids double connects, and stops retrying after the pairing is revoked; uploads resolve symlinks, refuse hidden paths, `~/Library` and the state directory by default, and honour an optional `LATEEF_UPLOAD_ROOTS` allowlist.

## 0.2.0-beta.1 — review build

- Lateef working brand and extension icon set; compatibility with previous CLI and state directory retained.
- Browser upload tool for 1–4 authorized regular files, 2 MiB total, with exact origin guard and hidden file-input references.
- DOM rows/cells, semantic depth, visible leaf text, link destinations and explicit truncation diagnostics.
- Setup/config/doctor commands; version/capability reporting and outdated-broker upload refusal.
- Sanitized release export, CI, product-page and store-submission drafts.

Not yet published. Live Gmail Sent/attachments, broader platform support, final publisher/contact, store approval and independent review remain release gates.
