# Lateef and Claude in Chrome, three tasks, five runs each — 2 December 2026

**Result.** On three small tasks, Claude Code with Lateef used **38–53% fewer processed tokens** than Claude Code with Claude in Chrome, and finished in **28–43% of the time** (medians of five runs each). Every one of the 45 runs answered correctly.

| Task | Lateef tokens | Claude in Chrome tokens | Fewer | Lateef seconds | Claude in Chrome seconds |
|---|---:|---:|---:|---:|---:|
| 1. Read a page's title and first sentence | 37,508 | 80,470 | 53% | 5.1 | 18.0 |
| 2. Fill six fields on a form, verify, do not submit | 52,380 | 85,018 | 38% | 10.6 | 24.9 |
| 3. Find a command and a file name on a docs page | 68,975 | 121,512 | 43% | 9.1 | 24.9 |

## Setup

- Claude Code 2.1.319, `--model sonnet` (reported as claude-sonnet-5-5, plus a small claude-haiku-5-5 helper call in every run), built-in tools off, only the browser tools allowed, no session persistence.
- Lateef: the code at the commit that added this report (after 0.2.0-beta.13), started as an MCP server over stdio, with the full control extension in an ordinary signed-in Chrome on macOS.
- Claude in Chrome: Claude Code's `--chrome`, with the Claude in Chrome extension in the same Chrome.
- Codex CLI 0.169.0 with Lateef, its default model, read-only sandbox. Codex has no Claude in Chrome, so its row stands alone; its token counts come from a different model and are not comparable with Claude's.
- Within each repeat the two Claude sides alternated which went first, so neither always ran with the warmer cache.
- Run with `REPS=5 scripts/paired-benchmark.sh` (copied here); summarised by `paired-benchmark-summary.mjs`.

## Tasks (verbatim prompts)

1. Use the browser tools to open https://example.com in a new tab. Tell me the page title and its first sentence, then close the tab you opened.
2. Use the browser tools to open https://httpbin.org/forms/post in a new tab. Fill Customer name with Ada Lovelace, Telephone with 020 7946 0000 and E-mail address with ada@example.com, choose the Medium pizza size, and tick Onion and Extra Cheese. Do not submit the form. Then verify from the page that those six things are set, report them, and close the tab you opened.
3. Use the browser tools to open https://dkkowalski.github.io/Lateef/install.html in a new tab. Tell me the exact install command shown for Cursor and the file name of the npm package listed under downloads, then close the tab you opened.

An answer counts as correct when it contains the expected facts (task 1: "Example Domain"; task 2: Ada Lovelace, Medium, Onion, Cheese; task 3: `npx lateef install cursor` and a `lateef-0.2.0-beta.N.tgz` file name).

## All runs

"Processed tokens" is input + cache writes + cache reads + output for the main model (Claude); for Codex, input (which includes its cached input) + output. Cache reads are counted again on every turn, so these are not unique context tokens. Seconds are Claude Code's own `duration_ms`, which leaves out process start-up and shutdown; Codex reports none, so its figures are wall time including start-up.

| Task | Side | Runs correct | Processed tokens, median (range) | Seconds, median (range) | Turns, median |
|---|---|---:|---:|---:|---:|
| 1 | Claude Code + Lateef | 5/5 | 37,508 (37,501–37,525) | 5.1 (4–8) | 3 |
| 1 | Claude Code + Claude in Chrome | 5/5 | 80,470 (80,450–81,019) | 18 (17–20) | 5 |
| 1 | Codex + Lateef | 5/5 | 81,983 (81,826–146,638) | 23.6 (18–31) | 1 |
| 2 | Claude Code + Lateef | 5/5 | 52,380 (52,293–52,432) | 10.6 (9–12) | 5 |
| 2 | Claude Code + Claude in Chrome | 5/5 | 85,018 (84,908–100,468) | 24.9 (22–28) | 7 |
| 2 | Codex + Lateef | 5/5 | 155,501 (109,594–157,414) | 27 (21–41) | 1 |
| 3 | Claude Code + Lateef | 5/5 | 68,975 (68,851–182,644) | 9.1 (8–24) | 6 |
| 3 | Claude Code + Claude in Chrome | 5/5 | 121,512 (102,062–176,750) | 24.9 (21–40) | 8 |
| 3 | Codex + Lateef | 5/5 | 178,105 (134,563–222,844) | 28.7 (21–31) | 1 |

## Limits

- Three small tasks on simple public pages, one model in one client. Long sessions, heavy apps, and tasks that need vision (where a screenshot-first approach may do better) are not covered.
- Five runs per task per side: enough for a median, not for fine distinctions. Lateef's task 3 range includes one run that took 14 turns instead of 6.
- In that run Claude Code reported finishing in 24 s, but its process exited about 31 minutes later; the wall time was a shutdown hang, which is why seconds here use Claude Code's own duration. The cause was not found: Lateef's MCP server exits in under a second when its client closes it (`test/mcp-exit.test.mjs`). Since then the server also exits explicitly, at most five seconds after its client goes, so it cannot be what keeps a client waiting.
- Lateef ran from the development code, not a published release, and its tool descriptions were written with this kind of task in mind.

## Raw runs

Every run's full JSON (Claude Code) or JSONL (Codex) output is in `raw/`. Chrome tab and window IDs are replaced by small numbers, and session and browser IDs by zeros; nothing else is changed.


- task1 chrome r1: correct=true processed=80450 turns=5 seconds=17.3 cost=0.021974999999999998 | The page title is "Example Domain". The first sentence is: "This domain is for use in documentation examples without needing permission." I've closed the tab I 
- task1 chrome r2: correct=true processed=80470 turns=5 seconds=17.639 cost=0.019370900000000003 | I opened https://example.com in a new tab and then closed that tab. - **Page title:** Example Domain - **First sentence:** "This domain is for use in documentat
- task1 chrome r3: correct=true processed=80452 turns=5 seconds=19.628 cost=0.019190900000000004 | The page title is **Example Domain**. The first sentence is: "This domain is for use in documentation examples without needing permission." I've closed the tab 
- task1 chrome r4: correct=true processed=81019 turns=6 seconds=18.378 cost=0.0206346 | The page title is **Example Domain**. The first sentence is: "This domain is for use in documentation examples without needing permission." I closed the tab I o
- task1 chrome r5: correct=true processed=80607 turns=5 seconds=18.038 cost=0.0198322 | The page title is **Example Domain**. The first sentence is "This domain is for use in documentation examples without needing permission." I've closed the tab I
- task1 codex r1: correct=true processed=81945 turns=1 seconds=19.26 cost=– | Title: **Example Domain** First sentence: “This domain is for use in documentation examples without needing permission.” Closed the tab I opened.
- task1 codex r2: correct=true processed=81826 turns=1 seconds=31.264 cost=– | Title: **Example Domain** First sentence: “This domain is for use in documentation examples without needing permission.” The tab is closed.
- task1 codex r3: correct=true processed=124715 turns=1 seconds=23.59 cost=– | Title: **Example Domain** First sentence: “This domain is for use in documentation examples without needing permission.” Closed the tab I opened.
- task1 codex r4: correct=true processed=146638 turns=1 seconds=24.12 cost=– | Title: **Example Domain** First sentence: “This domain is for use in documentation examples without needing permission.” Closed the tab I opened.
- task1 codex r5: correct=true processed=81983 turns=1 seconds=17.534 cost=– | Title: **Example Domain** First sentence: “This domain is for use in documentation examples without needing permission.” Closed the tab I opened.
- task1 lateef r1: correct=true processed=37508 turns=3 seconds=4.367 cost=0.0160829 | **Title:** Example Domain **First sentence:** "This domain is for use in documentation examples without needing permission." I closed the tab I opened.
- task1 lateef r2: correct=true processed=37514 turns=3 seconds=7.807 cost=0.013287199999999999 | **Title:** Example Domain **First sentence:** "This domain is for use in documentation examples without needing permission." I closed the tab I opened.
- task1 lateef r3: correct=true processed=37501 turns=3 seconds=5.122 cost=0.0132862 | - **Title:** Example Domain - **First sentence:** "This domain is for use in documentation examples without needing permission." I closed the tab I opened.
- task1 lateef r4: correct=true processed=37525 turns=3 seconds=4.415 cost=0.0133208 | The page title is **Example Domain**. The first sentence is: "This domain is for use in documentation examples without needing permission." I closed the tab I o
- task1 lateef r5: correct=true processed=37508 turns=3 seconds=6.168 cost=0.0132793 | **Title:** Example Domain **First sentence:** "This domain is for use in documentation examples without needing permission." I closed the tab I opened.
- task2 chrome r1: correct=true processed=85008 turns=7 seconds=21.948 cost=0.0338447 | I filled in the form without submitting it. I then read the values back from the page, and all six were set: - **Customer name:** Ada Lovelace - **Telephone:** 
- task2 chrome r2: correct=true processed=85018 turns=7 seconds=24.666 cost=0.0307083 | I filled in the form without submitting it. I then read the values back from the page, and all six were set: - **Customer name:** Ada Lovelace - **Telephone:** 
- task2 chrome r3: correct=true processed=100457 turns=7 seconds=24.939 cost=0.032391300000000005 | The form is filled in and I closed the tab without submitting. I read the values back from the page's form fields before closing, and all six were set: - **Cust
- task2 chrome r4: correct=true processed=84908 turns=7 seconds=25.356 cost=0.030130399999999998 | I filled in the form without submitting it. I read the values back from the form's data on the page, and all six are set: - **Customer name:** Ada Lovelace - **
- task2 chrome r5: correct=true processed=100468 turns=7 seconds=27.753 cost=0.032399700000000003 | Closed the form tab after verifying the values. Here's what the page showed before I closed it: - **Customer name:** Ada Lovelace - **Telephone:** 020 7946 0000
- task2 codex r1: correct=true processed=155513 turns=1 seconds=25.569 cost=– | Verified on the page: - Customer name: Ada Lovelace - Telephone: 020 7946 0000 - E-mail address: ada@example.com - Pizza size: Medium selected - Onion: checked 
- task2 codex r2: correct=true processed=157414 turns=1 seconds=26.963 cost=– | Verified from the page: - Customer name: Ada Lovelace - Telephone: 020 7946 0000 - E-mail address: ada@example.com - Pizza size: Medium selected - Onion: checke
- task2 codex r3: correct=true processed=109594 turns=1 seconds=21.471 cost=– | Verified on the page: - Customer name: Ada Lovelace - Telephone: 020 7946 0000 - E-mail address: ada@example.com - Pizza size: Medium selected - Onion: checked 
- task2 codex r4: correct=true processed=155500 turns=1 seconds=31.27 cost=– | Verified on the page: - Customer name: Ada Lovelace - Telephone: 020 7946 0000 - E-mail address: ada@example.com - Pizza size: Medium selected - Onion: checked 
- task2 codex r5: correct=true processed=155501 turns=1 seconds=40.804 cost=– | Verified from the page: - Customer name: Ada Lovelace - Telephone: 020 7946 0000 - E-mail address: ada@example.com - Pizza size: Medium selected - Onion: checke
- task2 lateef r1: correct=true processed=52380 turns=5 seconds=8.896 cost=0.0260574 | I filled in the form, checked it on the page, and closed the tab. I did not submit the form. The form's own data showed these six values: - **Customer name:** A
- task2 lateef r2: correct=true processed=52432 turns=5 seconds=11.541 cost=0.0235358 | I filled in the form and read the values back from the page before closing the tab. I didn't submit it. - **Customer name:** Ada Lovelace - **Telephone:** 020 7
- task2 lateef r3: correct=true processed=52338 turns=5 seconds=10.609 cost=0.023301000000000002 | I filled in the form without submitting it. I then read the values back from the page, and all six were set: - **Customer name:** Ada Lovelace - **Telephone:** 
- task2 lateef r4: correct=true processed=52293 turns=5 seconds=12.149 cost=0.023198700000000003 | I filled in the form without submitting it. I read the values back from the page's form fields, and all six were set: - **Customer name:** Ada Lovelace - **Tele
- task2 lateef r5: correct=true processed=52395 turns=5 seconds=10.647 cost=0.023441200000000002 | I filled the form without submitting it. I then read the values back from the page, and all six were set: - **Customer name:** Ada Lovelace - **Telephone:** 020
- task3 chrome r1: correct=true processed=123417 turns=9 seconds=24.85 cost=0.0431069 | The install page shows this command for Cursor: `npx lateef install cursor` The npm package listed under downloads is `lateef-0.2.0-beta.13.tgz`. I closed the t
- task3 chrome r2: correct=true processed=102813 turns=7 seconds=28.101 cost=0.033464600000000004 | I've finished and closed the install page tab. Here's what it showed: - **Cursor install command:** `npx lateef install cursor`. The page says it edits `~/.curs
- task3 chrome r3: correct=true processed=121512 turns=8 seconds=23.715 cost=0.037144 | - **Cursor install command:** `npx lateef install cursor`. The page says it adds a `lateef` entry to `~/.cursor/mcp.json`. - **npm package file under downloads:
- task3 chrome r4: correct=true processed=102062 turns=7 seconds=20.829 cost=0.0314786 | I've read the install page and closed the tab I opened. Here's what it shows: - **Cursor install command:** `npx lateef install cursor` - **npm package file und
- task3 chrome r5: correct=true processed=176750 turns=13 seconds=40.17 cost=0.0526302 | The install page gives these two answers: - **Cursor install command:** `npx lateef install cursor`. The page says it adds a `lateef` entry to `~/.cursor/mcp.js
- task3 codex r1: correct=true processed=134563 turns=1 seconds=21.464 cost=– | - Cursor install command: `npx lateef install cursor` - npm package filename: `lateef-0.2.0-beta.13.tgz` Closed the tab I opened.
- task3 codex r2: correct=true processed=178100 turns=1 seconds=28.652 cost=– | - Cursor install command: `npx lateef install cursor` - npm package filename: `lateef-0.2.0-beta.13.tgz` Closed the tab I opened.
- task3 codex r3: correct=true processed=178105 turns=1 seconds=29.612 cost=– | - Cursor install command: `npx lateef install cursor` - npm package filename: `lateef-0.2.0-beta.13.tgz` Closed the tab I opened.
- task3 codex r4: correct=true processed=178154 turns=1 seconds=26.622 cost=– | - Cursor install command: `npx lateef install cursor` - npm package filename: `lateef-0.2.0-beta.13.tgz` Closed the tab I opened.
- task3 codex r5: correct=true processed=222844 turns=1 seconds=30.853 cost=– | - Cursor install command: `npx lateef install cursor` - npm package filename: `lateef-0.2.0-beta.13.tgz` Closed the tab I opened.
- task3 lateef r1: correct=true processed=68851 turns=6 seconds=10.79 cost=0.0299558 | - **Cursor install command:** `npx lateef install cursor`. The page shows it after you select the Cursor tab. It adds a `lateef` entry to `~/.cursor/mcp.json`. 
- task3 lateef r2: correct=true processed=68975 turns=6 seconds=8.891 cost=0.0270012 | - **Cursor install command:** `npx lateef install cursor`. It adds a `lateef` entry to `~/.cursor/mcp.json`. - **npm package file name:** `lateef-0.2.0-beta.13.
- task3 lateef r3: correct=true processed=68880 turns=6 seconds=7.746 cost=0.0269647 | - **Cursor install command:** `npx lateef install cursor`. It adds a `lateef` entry to `~/.cursor/mcp.json`, leaves your other servers alone, and keeps a copy o
- task3 lateef r4: correct=true processed=69009 turns=6 seconds=9.097 cost=0.027250800000000002 | - **Cursor install command:** `npx lateef install cursor`. The page shows this after you select the Cursor tab. It adds a `lateef` entry to `~/.cursor/mcp.json`
- task3 lateef r5: correct=true processed=182644 turns=14 seconds=24.324 cost=0.0476082 | The Cursor install command is `npx lateef install cursor`. The npm package listed under downloads is `lateef-0.2.0-beta.13.tgz`. The tab is closed. The first op
