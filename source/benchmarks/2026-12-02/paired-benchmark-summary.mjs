// Summarise scripts/paired-benchmark.sh results: per task and side, the median, lowest and highest of processed tokens,
// seconds and model turns, and how many runs answered correctly. Prints Markdown, then every run as a raw line.
import { readFileSync, readdirSync } from 'node:fs';
const out = process.argv[2];
// What a correct answer must mention, per task.
const expected = { 1: [/example domain/i], 2: [/ada lovelace/i, /medium/i, /onion/i, /cheese/i], 3: [/npx lateef install cursor/i, /lateef-0\.2\.0-beta\.\d+\.tgz/i] };
const read = file => { try { return readFileSync(`${out}/${file}`, 'utf8'); } catch { return null; } };
const runs = [];
for (const file of readdirSync(out).filter(name => /^task\d-\w+-r\d+\.(json|jsonl)$/.test(name)).sort()) {
  const [, task, arm, rep] = file.match(/^task(\d)-(\w+)-r(\d+)/), text = read(file);
  // Claude Code reports its own duration, which leaves out start-up and shutdown; Codex does not, so its wall time is used.
  let ms = Number(read(file.replace(/\.jsonl?$/, '.ms'))) || null;
  let processed = null, turns = null, answer = '', cost = null, failed = false;
  if (file.endsWith('.jsonl')) { // Codex: JSONL events; usage arrives with each completed turn.
    for (const line of text.split('\n').filter(Boolean)) {
      let event; try { event = JSON.parse(line); } catch { continue; }
      if (event.type === 'turn.completed' && event.usage) { const u = event.usage; processed = (processed || 0) + (u.input_tokens || 0) + (u.output_tokens || 0); turns = (turns || 0) + 1; }
      if (event.type === 'item.completed' && event.item?.type === 'agent_message') answer = event.item.text || answer;
      if (event.type === 'turn.failed' || event.type === 'error') failed = true;
    }
  } else {
    let run; try { run = JSON.parse(text); } catch { failed = true; }
    if (run) { const u = run.usage || {}; processed = (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.output_tokens || 0); turns = run.num_turns; answer = String(run.result || ''); cost = run.total_cost_usd ?? null; failed = !!run.is_error; if (run.duration_ms) ms = run.duration_ms; }
  }
  const correct = !failed && expected[task].every(pattern => pattern.test(answer));
  runs.push({ task: Number(task), arm, rep: Number(rep), processed, turns, seconds: ms && ms / 1000, cost, correct, answer: answer.replace(/\s+/g, ' ').slice(0, 160) });
}
const median = values => { const v = values.filter(x => x != null).sort((a, b) => a - b); return v.length ? (v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2) : null; };
const span = values => { const v = values.filter(x => x != null); return v.length ? `${Math.round(Math.min(...v)).toLocaleString('en')}–${Math.round(Math.max(...v)).toLocaleString('en')}` : '–'; };
const fmt = (value, digits = 0) => value == null ? '–' : Number(value.toFixed(digits)).toLocaleString('en');
console.log('| Task | Side | Runs correct | Processed tokens, median (range) | Seconds, median (range) | Turns, median |');
console.log('|---|---|---:|---:|---:|---:|');
for (const task of [1, 2, 3]) for (const arm of ['lateef', 'chrome', 'codex']) {
  const set = runs.filter(run => run.task === task && run.arm === arm); if (!set.length) continue;
  console.log(`| ${task} | ${{ lateef: 'Claude Code + Lateef', chrome: 'Claude Code + Claude in Chrome', codex: 'Codex + Lateef' }[arm]} | ${set.filter(run => run.correct).length}/${set.length} | ${fmt(median(set.map(r => r.processed)))} (${span(set.map(r => r.processed))}) | ${fmt(median(set.map(r => r.seconds)), 1)} (${span(set.map(r => r.seconds))}) | ${fmt(median(set.map(r => r.turns)))} |`);
}
console.log('\nRaw runs:\n');
for (const run of runs) console.log(`- task${run.task} ${run.arm} r${run.rep}: correct=${run.correct} processed=${run.processed} turns=${run.turns} seconds=${run.seconds} cost=${run.cost ?? '–'} | ${run.answer}`);
