/* AI assistant: a small model on the phone (llama.cpp, gemma3:1b) or the user's Ollama on the PC
   through companion/server.py. Turns plans into tasks, breaks tasks into steps, answers questions. */
(function (root) {
'use strict';
const N = root.NATIVE, I = root.I18N, L = root.TL, t = I.t;
const KM = /[\u1780-\u17FF]/;
let pingCache = { at: 0, ok: false, info: null }, busy = false;
let stopped = false, request = null;                    // Stop was tapped; the request the PC is answering now

function S() { return root.APP.store().settings; }
function pcBase() {
  if (N.isWeb) return '';
  let u = (S().pcUrl || '').trim();
  if (!u) return null;
  if (!/^https?:\/\//.test(u)) u = 'http://' + u;
  if (!/:\d+(\/|$)/.test(u.replace(/^https?:\/\//, ''))) u = u.replace(/\/$/, '') + ':8787';
  return u.replace(/\/$/, '');
}
async function pcFetch(path, opts = {}, ms = 4000, ctl = new AbortController()) {
  const base = pcBase(); if (base == null) throw new Error(t('pcNoAddr'));
  const timer = ms ? setTimeout(() => ctl.abort(), ms) : 0;
  try {
    const r = await fetch(base + path, Object.assign({}, opts, { signal: ctl.signal,
      headers: Object.assign({ 'X-Key': S().pcKey || '', 'Content-Type': 'application/json' }, opts.headers || {}) }));
    if (r.ok) return r;
    if (r.status === 401) throw new Error(t('pcBadKey'));
    if (r.status === 503) throw new Error(t('pcNoAI'));
    const j = await r.json().catch(() => null);          // the companion or Ollama says what is wrong: "model not found"
    throw new Error(j && j.error || 'HTTP ' + r.status);
  } catch (e) { throw noAnswer(e) ? new Error(t('pcOff')) : e; }
  finally { if (timer) clearTimeout(timer); }
}
/* No connection, or no answer in time. The browser's own words for it ("Failed to fetch") help nobody. */
const noAnswer = e => e.name === 'AbortError' || e instanceof TypeError;
async function ping(force) {
  if (!force && Date.now() - pingCache.at < 60000) return pingCache;
  try { const r = await pcFetch('/api/ping', {}, 2500); pingCache = { at: Date.now(), ok: true, info: await r.json() }; }
  catch (e) { pingCache = { at: Date.now(), ok: false, info: null, err: e.message }; }
  return pingCache;
}
function phoneReady() { if (!N.isApp || !N.ai.has()) return false; return !!N.ai.status().installed; }

async function pick(needKhmer) {
  const mode = S().aiEngine || 'auto';
  if (mode !== 'phone' && (N.isWeb || pcBase())) { const p = await ping(); if (p.ok) return { kind: 'pc', label: t('aiOnPC', { m: S().pcModel }) }; }
  if (mode !== 'pc' && phoneReady()) {
    const name = N.ai.status().name || 'gemma3:1b';
    return { kind: 'phone', name, label: t('aiOnPhone', { m: name }), weakKhmer: !/qwen3\.5:(2b|4b)|qwen3\.5:[4-9]/.test(name) };
  }
  return null;
}
const unthink = s => s.replace(/<think>[\s\S]*?(<\/think>\s*|$)/g, '');

/* one streaming request on whichever engine is picked */
async function run(eng, sys, user, { schema, grammar, max = 400, temp = 0.4, onTok } = {}) {
  if (stopped) return '';
  const tok = onTok && ((c, all) => onTok(c, unthink(all)));
  if (eng.kind === 'phone') {
    try { return unthink(await N.ai.generate(sys, user, grammar, max, temp, tok)); }
    catch (e) { if (grammar && /grammar/.test(e.message)) return unthink(await N.ai.generate(sys, user, '', max, temp, tok)); throw e; }
  }
  const body = { model: S().pcModel || 'qwen3.5:4b', stream: true, think: false,
    messages: [{ role: 'system', content: sys }, { role: 'user', content: user }],
    options: { temperature: temp, num_predict: max, num_ctx: 4096 } };
  if (schema) body.format = schema;
  const ctl = request = new AbortController(), dec = new TextDecoder();
  let buf = '', text = '', quiet = 0;
  const news = () => { clearTimeout(quiet); quiet = setTimeout(() => ctl.abort(), QUIET); };
  try {
    news();
    const r = await pcFetch('/api/chat', { method: 'POST', body: JSON.stringify(body) }, 0, ctl), rd = r.body.getReader();
    for (;;) {
      const { value, done } = await rd.read();
      if (done) break;
      news(); buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (!line) continue;
        let j; try { j = JSON.parse(line); } catch (e) { continue; }
        if (j.error) throw new Error(j.error);
        const c = j.message && j.message.content || '';
        if (c) { text += c; tok && tok(c, text); }
      }
    }
  } catch (e) { if (!stopped) throw noAnswer(e) ? new Error(t('pcOff')) : e; }       // stopped: what came so far is the answer
  finally { clearTimeout(quiet); if (request === ctl) request = null; }
  return unthink(text);
}
const QUIET = 300000;                                    // a large model may take minutes for its first word
const stop = () => { stopped = true; if (request) request.abort(); if (N.isApp) N.ai.stop(); };

function jsonFrom(text) {
  const a = text.indexOf('{'), b = text.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(text.slice(a, b + 1)); } catch (e) { return null; }
}
function dateTable(now) {
  const today = L.todayKey(now), out = [];
  for (let i = 0; i < 14; i++) {
    const k = L.addDays(today, i), d = L.pk(k);
    out.push(`${d.toLocaleDateString('en', { weekday: 'long' })} ${k}${i === 0 ? ' (today)' : i === 1 ? ' (tomorrow)' : ''}`);
  }
  return out.join('\n');
}
function taskLines(now, days = 7) {
  const st = root.APP.store(), today = L.todayKey(now), to = L.addDays(today, days);
  const items = L.instances(st.tasks, today, to).filter(i => !i.done).concat(L.lateList(st.tasks, now).filter(i => i.k < today))
    .sort((a, b) => a.due - b.due).slice(0, 40);
  const loose = st.tasks.filter(x => !x.deleted && !x.done && !x.date).sort((a, b) => b.star - a.star || L.byOrder(a, b)).slice(0, 12)
    .map(x => `- (no date) ${x.title}${x.prio === 2 ? ' [high priority]' : ''}${x.star ? ' [starred]' : ''}`);
  if (!items.length && !loose.length) return '(no tasks)';
  return items.map(i => `- ${i.k} ${i.t.time || 'all day'} ${i.t.title}${i.t.prio === 2 ? ' [high priority]' : ''}${L.isLate(i, now) ? ' [overdue]' : ''}${i.t.kind === 'event' ? ' [countdown event]' : ''}`).concat(loose).join('\n');
}

const TASKS_SCHEMA = { type: 'object', properties: { tasks: { type: 'array', items: { type: 'object',
  properties: { title: { type: 'string' }, date: { type: 'string' }, time: { type: 'string' }, priority: { type: 'string', enum: ['high', 'normal', 'low'] } },
  required: ['title', 'date', 'time', 'priority'] } } }, required: ['tasks'] };
const STEPS_SCHEMA = { type: 'object', properties: { steps: { type: 'array', items: { type: 'string' } } }, required: ['steps'] };
const G_BASE = `str ::= "\\"" ( [^"\\\\\\x7F\\x00-\\x1F] | "\\\\" ["\\\\/bfnrt] ){1,120} "\\""
ws ::= | " " | "\\n" | "\\n  "`;
const TASKS_GBNF = `root ::= "{" ws "\\"tasks\\":" ws "[" ws task ( "," ws task ){0,11} ws "]" ws "}"
task ::= "{" ws "\\"title\\":" ws str "," ws "\\"date\\":" ws date "," ws "\\"time\\":" ws time "," ws "\\"priority\\":" ws prio ws "}"
date ::= "\\"" [2] [0] [0-9] [0-9] "-" [0-1] [0-9] "-" [0-3] [0-9] "\\""
time ::= "\\"" ( [0-2] [0-9] ":" [0-5] [0-9] )? "\\""
prio ::= "\\"high\\"" | "\\"normal\\"" | "\\"low\\""
${G_BASE}`;
const STEPS_GBNF = `root ::= "{" ws "\\"steps\\":" ws "[" ws str ( "," ws str ){1,7} ws "]" ws "}"
${G_BASE}`;

async function makeTasks(text, onTok) {
  stopped = false;
  const now = Date.now(), km = KM.test(text) || S().lang === 'km', eng = await pick(km);
  if (!eng) throw new Error(t('aiNone'));
  const sys = `You turn the user's plans into a to-do list. Today is ${L.pk(L.todayKey(now)).toLocaleDateString('en', { weekday: 'long' })} ${L.todayKey(now)}.
Dates you can use:
${dateTable(now)}
Rules: one task for each thing to do. "date" must be one of the dates above, written YYYY-MM-DD; if no day is said, use today. "time" is 24-hour HH:MM, or "" if no time is said. "priority" is high only if it sounds urgent or important. Titles are short, at most 8 words${km ? ', written in Khmer' : ''}. Reply with JSON only.`;
  const out = await run(eng, sys, text, { schema: TASKS_SCHEMA, grammar: TASKS_GBNF, max: 500, temp: 0.2, onTok });
  const j = jsonFrom(out), today = L.todayKey(now);
  const list = (j && Array.isArray(j.tasks) ? j.tasks : []).map(x => ({
    title: String(x.title || '').trim().slice(0, 140),
    date: L.validKey(x.date) && x.date >= today ? x.date : today,
    time: L.validTime(x.time || '') ? (x.time || '') : '',
    prio: x.priority === 'high' ? 2 : x.priority === 'low' ? 0 : 1
  })).filter(x => x.title);
  return { eng, list };
}
async function steps(title, notes) {
  stopped = false;
  const km = KM.test(title) || S().lang === 'km', eng = await pick(km);
  if (!eng) throw new Error(t('aiNone'));
  const sys = `You break one task into 3 to 7 small, concrete steps, in order. Each step is a short action, at most 8 words${km ? ', written in Khmer' : ''}. Reply with JSON only.`;
  const out = await run(eng, sys, `Task: ${title}${notes ? '\nNotes: ' + notes : ''}`, { schema: STEPS_SCHEMA, grammar: STEPS_GBNF, max: 300, temp: 0.3 });
  const j = jsonFrom(out);
  return (j && Array.isArray(j.steps) ? j.steps : []).map(s => String(s).trim().slice(0, 140)).filter(Boolean).slice(0, 8);
}
async function ask(question, onTok) {
  stopped = false;
  const now = Date.now(), km = KM.test(question) || S().lang === 'km', eng = await pick(km);
  if (!eng) throw new Error(t('aiNone'));
  const sys = `You are a planning assistant inside a to-do app. Be brief and practical: at most 8 short lines, no tables. Today is ${L.pk(L.todayKey(now)).toLocaleDateString('en', { weekday: 'long' })} ${L.todayKey(now)}, time ${new Date(now).toTimeString().slice(0, 5)}.${km ? ' Answer in Khmer.' : ''}
The user's open tasks for the next 7 days:
${taskLines(now)}`;
  return { eng, text: await run(eng, sys, question, { max: 400, temp: 0.5, onTok }) };
}

/* ---------- panel ---------- */
const $ = s => document.querySelector(s);
let props = [];
const QUICK = {
  plan: ['Plan my day: put today\'s tasks in a sensible order with suggested times.', 'រៀបចំថ្ងៃនេះ៖ តម្រៀបការងារថ្ងៃនេះតាមលំដាប់សមរម្យ ជាមួយម៉ោងដែលណែនាំ។'],
  first: ['Which task should I do first, and why?', 'តើខ្ញុំគួរធ្វើការងារណាមុន ហើយហេតុអ្វី?'],
  week: ['Summarise my week: what is due, what is overdue, and what to watch.', 'សង្ខេបសប្តាហ៍របស់ខ្ញុំ៖ អ្វីដល់កំណត់ អ្វីហួសកំណត់ និងអ្វីត្រូវប្រុងប្រយ័ត្ន។']
};
async function showEngine() {
  const e = await pick(false);
  $('#ai-eng').textContent = e ? e.label : '';
  if (!e) { $('#ai-out').textContent = t('aiNone'); }
}
function setBusy(b) {
  busy = b;
  $('#ai-ask').textContent = b ? t('stop') : t('aiSend');
  $('#ai-make').disabled = b;
}
function fail(e) { $('#ai-out').textContent = e.message === t('aiNone') ? e.message : t('aiErr', { e: e.message }); }
function warnKhmer(eng, text) { if (eng.kind === 'phone' && eng.weakKhmer && (KM.test(text) || S().lang === 'km')) root.APP.toast(t('aiKhmer')); }

async function doAsk(q) {
  if (busy) { stop(); return; }
  q = (q || $('#ai-in').value).trim(); if (!q) return;
  props = []; renderProps();
  $('#ai-out').textContent = t('aiThinking');
  setBusy(true);
  try {
    const r = await ask(q, (c, all) => { $('#ai-out').textContent = all; });
    warnKhmer(r.eng, q);
    if (!r.text.trim()) $('#ai-out').textContent = stopped ? '' : '…';
  } catch (e) { fail(e); }
  setBusy(false);
}
async function doMake() {
  const q = $('#ai-in').value.trim(); if (!q || busy) return;
  $('#ai-out').textContent = t('aiThinking'); setBusy(true);
  try {
    const r = await makeTasks(q);
    warnKhmer(r.eng, q);
    props = r.list.map(x => Object.assign({ on: true }, x));
    $('#ai-out').textContent = props.length || stopped ? '' : t('aiNoTasks');
    renderProps();
  } catch (e) { fail(e); }
  setBusy(false);
}
function renderProps() {
  const box = $('#ai-props');
  box.innerHTML = props.map((p, i) => `<label class="prop"><input type="checkbox" data-i="${i}" ${p.on ? 'checked' : ''}>
    <div><b></b><small></small></div></label>`).join('');
  box.querySelectorAll('.prop').forEach((el, i) => {
    const p = props[i];
    el.querySelector('b').textContent = p.title;
    el.querySelector('small').textContent = I.fDate(p.date, { weekday: 'short', month: 'short', day: 'numeric' }) + ' · ' + I.fTime(p.time) + (p.prio === 2 ? ' · ' + t('pHigh') : '');
  });
  const n = props.filter(p => p.on).length;
  $('#ai-addw').hidden = !props.length;
  $('#ai-add').textContent = t('aiAddSel', { n });
  $('#ai-add').disabled = !n;
}
function bind() {
  $('#ai-ask').addEventListener('click', () => doAsk());
  $('#ai-make').addEventListener('click', doMake);
  $('#ai-quick').addEventListener('click', e => {
    const b = e.target.closest('[data-q]'); if (!b) return;
    const q = QUICK[b.dataset.q][S().lang === 'km' ? 1 : 0];
    $('#ai-in').value = q; doAsk(q);
  });
  $('#ai-props').addEventListener('change', e => { const i = e.target.dataset.i; if (i != null) { props[i].on = e.target.checked; renderProps(); } });
  $('#ai-add').addEventListener('click', () => {
    const list = props.filter(p => p.on);
    if (!list.length) return;
    root.APP.addTasks(list);
    root.APP.toast(t('aiAdded', { n: list.length }));
    props = []; renderProps(); $('#ai-in').value = ''; $('#ai-out').textContent = '';
    root.APP.closeSheet();
  });
  $('#ai-mic').addEventListener('click', () => root.APP.listen(txt => { $('#ai-in').value = ($('#ai-in').value + ' ' + txt).trim(); }));
}
function open() { showEngine(); setTimeout(() => $('#ai-in').focus(), 80); }

root.AI = { bind, open, steps, makeTasks, ask, ping, pcBase, pcFetch, pick, stop, isBusy: () => busy };
})(window);
