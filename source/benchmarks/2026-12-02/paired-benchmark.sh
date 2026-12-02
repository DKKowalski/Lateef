#!/bin/sh
# Paired runs: the same tasks, model and harness, with Lateef and with Claude in Chrome, each repeated REPS times;
# plus Codex with Lateef (Codex has no Claude in Chrome, so its numbers stand alone). Public pages only; nothing is
# submitted. Results go to artifacts/benchmark-<date>/, one JSON file per run, then a summary.
# Usage: REPS=5 ARMS="lateef chrome codex" scripts/paired-benchmark.sh
# Needs: the claude-personal wrapper (or LATEEF_BENCH_CLI), a paired Lateef browser, and for Claude in Chrome its extension.
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="${OUT:-$ROOT/artifacts/benchmark-$(date +%Y-%m-%d)}"
WORK="$OUT/cwd"
mkdir -p "$WORK"
cd "$WORK" || exit 1
MODEL="${MODEL:-sonnet}"
REPS="${REPS:-5}"
CLI="${LATEEF_BENCH_CLI:-claude-personal}"
T1='Use the browser tools to open https://example.com in a new tab. Tell me the page title and its first sentence, then close the tab you opened.'
T2='Use the browser tools to open https://httpbin.org/forms/post in a new tab. Fill Customer name with Ada Lovelace, Telephone with 020 7946 0000 and E-mail address with ada@example.com, choose the Medium pizza size, and tick Onion and Extra Cheese. Do not submit the form. Then verify from the page that those six things are set, report them, and close the tab you opened.'
T3='Use the browser tools to open https://dkkowalski.github.io/Lateef/install.html in a new tab. Tell me the exact install command shown for Cursor and the file name of the npm package listed under downloads, then close the tab you opened.'
LATEEF="{\"mcpServers\":{\"lateef\":{\"command\":\"node\",\"args\":[\"$ROOT/bin/lateef.mjs\",\"mcp\"]}}}"
NONE='{"mcpServers":{}}'
ARMS="${ARMS:-lateef chrome codex}"
# Alternate the sides within each repeat, so neither always runs with the warmer cache.
for r in $(seq 1 "$REPS"); do
  for n in 1 2 3; do
    eval "TASK=\$T$n"
    order="lateef chrome"; [ $((r % 2)) -eq 0 ] && order="chrome lateef"
    for arm in $order codex; do
      case " $ARMS " in *" $arm "*) ;; *) continue ;; esac
      base="$OUT/task$n-$arm-r$r"; start=$(node -e 'console.log(Date.now())')
      case "$arm" in
        lateef) "$CLI" -p "$TASK" --model "$MODEL" --output-format json --no-session-persistence --tools "" --strict-mcp-config --mcp-config "$LATEEF" --no-chrome --allowedTools "mcp__lateef" > "$base.json" 2> "$base.err" < /dev/null ;;
        chrome) "$CLI" -p "$TASK" --model "$MODEL" --output-format json --no-session-persistence --tools "" --strict-mcp-config --mcp-config "$NONE" --chrome --allowedTools "mcp__claude-in-chrome" > "$base.json" 2> "$base.err" < /dev/null ;;
        codex) codex exec --json --ephemeral --skip-git-repo-check -s read-only -c 'mcp_servers.lateef.default_tools_approval_mode="approve"' "$TASK" > "$base.jsonl" 2> "$base.err" < /dev/null ;;
      esac
      echo "$(( $(node -e 'console.log(Date.now())') - start ))" > "$base.ms"
      echo "task$n $arm r$r done"
    done
  done
done
node "$ROOT/scripts/paired-benchmark-summary.mjs" "$OUT" | tee "$OUT/summary.md"
