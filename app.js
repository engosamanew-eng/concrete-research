/* تكنولوجيا الخرسانة المتقدمة — عرض تفاعلي
   Reads ./data.json at runtime. No build step: replace data.json and the page follows. */

const STAGES = [
  { id: 'setup', nameAr: 'الإعداد', nameEn: 'Setup',
    does: 'مكان واحد بيتحدد فيه موضوع البحث والجمهور وقائمة الأسئلة، وكل سؤال ليه محور.',
    input: 'موضوع + جمهور + أسئلة', output: 'قائمة أسئلة مهيكلة',
    guard: 'الأسئلة هي اللي بتحدد شكل البحث، مش برومبت عام.' },
  { id: 'split', nameAr: 'تقسيم الأسئلة', nameEn: 'Split Out',
    does: 'كل سؤال بيطلع في عنصر مستقل، فمفيش سؤال بياخد مكان سؤال.',
    input: 'قائمة أسئلة', output: 'عنصر لكل سؤال',
    guard: 'سؤال واحد لكل وكيل يعني إجابة واحدة قابلة للمراجعة.' },
  { id: 'search', nameAr: 'البحث', nameEn: 'Search Tool',
    does: 'أداة بحث أكاديمي بترجع عنوان الدراسة وسنتها و DOI والملخص.',
    input: 'نص السؤال', output: 'أوراق + ملخصات',
    guard: 'المصدر من قاعدة بيانات، مش من ذاكرة الموديل.' },
  { id: 'agent', nameAr: 'الوكيل', nameEn: 'AI Agent',
    does: 'وكيل مستقل لكل سؤال بيقرأ الملخصات ويستخرج الأرقام ونسب الخلط وبنود الأكواد.',
    input: 'ملخصات + سؤال', output: 'JSON مهيكل',
    guard: 'ممنوع تأليف رابط أو رقم. لو الدليل ضعيف، الثقة تنزل والفجوة تتكتب.' },
  { id: 'merge', nameAr: 'التجميع', nameEn: 'Aggregate',
    does: 'بيلم إجابات الوكلاء في مصفوفة واحدة من غير إعادة صياغة.',
    input: 'إجابة لكل سؤال', output: 'مصفوفة نتائج',
    guard: 'الاقتباس والمصدر بيفضلوا مربوطين بكل نتيجة.' },
  { id: 'out', nameAr: 'المخرجات', nameEn: 'Report',
    does: 'ملف JSON واحد بيغذي الموقع والبريزنتيشن، فالاتنين بيقروا نفس الأرقام.',
    input: 'مصفوفة نتائج', output: 'data.json',
    guard: 'مصدر واحد للحقيقة: أي تعديل في البحث بيظهر في العرض.' },
];

const AXES_FALLBACK = [
  { id: 'hsc', code: 'HSC / UHPC', name_ar: 'خرسانة عالية وفائقة الأداء', name_en: 'High & Ultra-High Performance Concrete' },
  { id: 'scc', code: 'SCC', name_ar: 'خرسانة ذاتية الدمك', name_en: 'Self-Compacting Concrete' },
  { id: 'frc', code: 'FRC', name_ar: 'خرسانة مسلحة بالألياف', name_en: 'Fiber-Reinforced Concrete' },
  { id: '3dcp', code: '3DCP', name_ar: 'طباعة خرسانية ثلاثية الأبعاد', name_en: '3D Concrete Printing' },
  { id: 'shcdur', code: 'SHC / DUR', name_ar: 'الالتئام الذاتي والمتانة', name_en: 'Self-Healing & Durability' },
  { id: 'codes', code: 'CODES', name_ar: 'الأكواد والمواصفات', name_en: 'ACI · EN · ASTM · EFNARC' },
];

const CONF_AR = { high: 'ثقة عالية', medium: 'ثقة متوسطة', low: 'ثقة منخفضة', literal_match: 'مطابق حرفيًا', needs_verification: 'يحتاج تحقق', partial: 'مطابقة جزئية' };
const CONF_ORDER = ['high', 'medium', 'low'];
const TYPE_AR = { review: 'مراجعة', laboratory: 'معملية', field: 'ميدانية', standard: 'كود', preprint: 'مسودة' };
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

const state = { axis: 'all', conf: 'all', type: 'all', q: '', open: new Set() };
let DATA = null;
let AXES = AXES_FALLBACK;
let ITEMS = [];
let FIG_LOC = {};
let PIPE = null;

const $ = (id) => document.getElementById(id);
const esc = (v) => String(v == null ? '' : v)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const safeUrl = (u) => /^https?:\/\//i.test(String(u || '')) ? String(u) : '#';
const num = (n) => Number(n || 0).toLocaleString('en-US');

function fmtDate(iso) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return String(iso || '');
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

const axisOf = (qid) => String(qid || '').split('_')[1] || 'other';
const axisMeta = (id) => AXES.find((a) => a.id === id) || null;

function flatten(data) {
  const out = [];
  (data.questions || []).forEach((q) => {
    (q.key_findings || []).forEach((f, i) => {
      out.push(Object.assign({}, f, { key: `${q.question_id}-${i}`, axis: axisOf(q.question_id), question: q }));
    });
  });
  return out;
}

/* ---------- render ---------- */

/* ---------- verification (derived from data.json only) ---------- */

const normTxt = (v) => String(v == null ? '' : v).toLowerCase().replace(/[^0-9a-z.]+/g, '');
const numsOf = (v) => (String(v == null ? '' : v).match(/\d+(?:\.\d+)?/g) || []);

function inQuoteTok(p, quote) {
  const tok = numsOf(p.value)[0];
  if (!tok) return false;
  const rx = new RegExp('(^|[^0-9.])' + tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^0-9]|$)');
  return rx.test(quote);
}

function verifyOf(it) {
  const quote = String(it.evidence_quote || '');
  const v = it.verification || {};
  const verdict = String(it.confidence || '') === 'literal_match' || String(v.literal_check || '') === 'matches';
  const hasVerdict = Boolean(it.confidence) || Boolean(v.literal_check);
  let pts = (it.question.data_points || []).filter((p) => p.source_url === it.source_url);
  const matched = pts.filter((p) => inQuoteTok(p, quote));
  if (matched.length) pts = matched;
  const literal = hasVerdict ? verdict : (Boolean(quote.trim()) && matched.length > 0);
  return { literal, quote, pts };
}

function dataPointsTotal(data) {
  return (data.questions || []).reduce((n, q) => n + ((q.data_points || []).length), 0);
}

function splitCounts() {
  let lit = 0;
  ITEMS.forEach((it) => { if (verifyOf(it).literal) lit += 1; });
  return { lit, total: ITEMS.length, needs: ITEMS.length - lit };
}

function renderOpener(data) {
  const q = (data.questions || []).length;
  const findings = ITEMS.length;
  const nums = dataPointsTotal(data);
  const srcs = (data.sources || []).length;
  const axes = AXES.length;
  const el = $('opener');
  if (!el) return;
  el.innerHTML = `النظام قرأ <bdi dir="ltr">${esc(num(srcs))}</bdi> ورقة منشورة، وطلّع
    <bdi dir="ltr">${esc(num(axes))}</bdi> محاور و<bdi dir="ltr">${esc(num(q))}</bdi> أسئلة
    و<bdi dir="ltr">${esc(num(findings))}</bdi> نتيجة و<bdi dir="ltr">${esc(num(nums))}</bdi> رقم منسوب لمصدره.`;
}

function renderProvenance(data) {
  const el = $('prov');
  if (!el) return;
  const { lit, total, needs } = splitCounts();
  const pct = total ? Math.round((lit / total) * 100) : 0;
  const sample = data.sample === true;
  el.innerHTML = `
    <div class="sc-prov-cell sc-prov-what">
      <span class="sc-prov-l">إيه اللي قدامك</span>
      <span class="sc-prov-v">مخرجات تشغيل آلي: كل نتيجة وراها اقتباس حرفي من ملخص ورقة منشورة، وكل رقم مربوط بمصدره. المطابقة بتتحسب من نص الاقتباس نفسه.</span>
    </div>
    <div class="sc-prov-cell">
      <span class="sc-prov-l">تاريخ التشغيل</span>
      <span class="sc-prov-v"><bdi dir="ltr">${esc(fmtDate(data.generated_at))}</bdi>${sample ? ' <span class="sc-prov-tag">بيانات تجريبية</span>' : ''}</span>
    </div>
    <div class="sc-prov-cell sc-prov-split">
      <span class="sc-prov-l">المطابقة الحرفية</span>
      <span class="sc-prov-v"><bdi dir="ltr">${esc(num(lit))}</bdi> من <bdi dir="ltr">${esc(num(total))}</bdi> نتيجة مطابق حرفيًا</span>
      <span class="sc-prov-bar" aria-hidden="true"><i style="width:${pct}%"></i></span>
      <span class="sc-prov-sub"><bdi dir="ltr">${esc(num(needs))}</bdi> نتيجة محتاجة تحقق، وكل واحدة معلّمة في كرتها</span>
    </div>`;
}

function renderHeader(data) {
  const sample = data.sample === true;
  $('samplePill').hidden = !sample;
  $('note').textContent = sample
    ? 'المصادر والأرقام والاقتباسات هنا حقيقية من ملخصات أوراق منشورة، والصياغة العربية ودرجات الثقة توضيحية، لحد ما الوركفلو يطلع نتايج التشغيل الكامل.'
    : 'كل رقم هنا جاي من تشغيل مسجل للوركفلو. الصفحة بتقرا ملف data.json، فبتعرض آخر تشغيل اتحمّل فيه، وتاريخه في شريط التشغيل فوق.';
  $('limits-sample').hidden = !sample;

  const s = data.stats || {};
  const findings = ITEMS.length;
  const sources = (data.sources || []).length;
  const points = dataPointsTotal(data);
  const codes = (data.questions || []).reduce((n, q) => n + (q.code_references || []).length, 0);
  const cells = [
    [AXES.length, 'محاور'],
    [(data.questions || []).length, 'أسئلة'],
    [findings, 'نتيجة'],
    [points || s.data_points || 0, 'رقم من الورق'],
    [sources, 'مصدر'],
    [codes, 'مرجع كود'],
  ];
  $('stats').innerHTML = cells.map(([v, l]) =>
    `<div class="sc-stat"><span class="sc-stat-v">${esc(num(v))}</span><span class="sc-stat-l">${esc(l)}</span></div>`
  ).join('');
}

function renderPipeline() {
  const track = STAGES.map((s, i) =>
    `<button type="button" role="tab" class="sc-stage" data-i="${i}" aria-selected="${i === 0}">
       <span class="sc-stage-n">${String(i + 1).padStart(2, '0')}</span>
       <span class="sc-stage-name">${esc(s.nameAr)}</span>
       <span class="sc-stage-en" dir="ltr">${esc(s.nameEn)}</span>
     </button>`).join('');

  $('pipe').innerHTML = `
    <div class="sc-pipe-top">
      <div class="sc-track" role="tablist" aria-label="مراحل الوركفلو">${track}</div>
      <span class="sc-pipe-actions">
        <button type="button" class="sc-play" id="tour">جولة على المراحل</button>
        <button type="button" class="sc-play" id="play">إيقاف</button>
      </span>
    </div>
    <div class="sc-detail" id="detail"></div>`;

  let active = 0;
  let timer = null;
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function paint() {
    const s = STAGES[active];
    $('detail').innerHTML = `
      <div class="sc-detail-head"><h3>${esc(s.nameAr)}</h3><span class="sc-detail-en" dir="ltr">${esc(s.nameEn)}</span></div>
      <p class="sc-detail-does">${esc(s.does)}</p>
      <div class="sc-io">
        <div class="sc-io-box"><span class="sc-io-l">داخل</span><span class="sc-io-v">${esc(s.input)}</span></div>
        <div class="sc-io-arrow" aria-hidden="true">←</div>
        <div class="sc-io-box"><span class="sc-io-l">طالع</span><span class="sc-io-v">${esc(s.output)}</span></div>
      </div>
      <p class="sc-guard"><span class="sc-guard-l">قاعدة</span>${esc(s.guard)}</p>`;
    document.querySelectorAll('.sc-stage').forEach((b, i) => {
      b.dataset.active = String(i === active);
      b.dataset.done = String(i < active);
      b.setAttribute('aria-selected', String(i === active));
    });
  }

  function start() {
    stop();
    if (reduce) return;
    timer = window.setInterval(() => { active = (active + 1) % STAGES.length; paint(); }, 2400);
    $('play').textContent = 'إيقاف';
  }
  function stop() {
    if (timer) { window.clearInterval(timer); timer = null; }
    $('play').textContent = 'تشغيل';
  }

  document.querySelectorAll('.sc-stage').forEach((b) => {
    b.addEventListener('click', () => { active = Number(b.dataset.i); paint(); stop(); });
  });
  $('play').addEventListener('click', () => { if (timer) stop(); else start(); });

  PIPE = {
    count: STAGES.length,
    get: () => active,
    select: (i) => { active = i; paint(); stop(); },
    resume: () => start(),
  };

  paint();
  start();
  wireTour();
}

function renderAxes() {
  const counts = {};
  ITEMS.forEach((it) => {
    counts[it.axis] = counts[it.axis] || { high: 0, medium: 0, low: 0 };
    counts[it.axis][it.confidence] = (counts[it.axis][it.confidence] || 0) + 1;
  });

  $('axes-grid').innerHTML = AXES.map((a) => {
    const c = counts[a.id] || { high: 0, medium: 0, low: 0 };
    const total = c.high + c.medium + c.low;
    return `<button type="button" class="sc-axis" data-axis="${esc(a.id)}">
      <span class="sc-axis-code" dir="ltr">${esc(a.code)}</span>
      <span class="sc-axis-name">${esc(a.name_ar)}</span>
      <span class="sc-axis-en" dir="ltr">${esc(a.name_en)}</span>
      <span class="sc-axis-count"><b>${total}</b> نتيجة</span>
      <span class="sc-bar" aria-hidden="true">
        <i class="sc-bar-h" style="flex-grow:${c.high}"></i>
        <i class="sc-bar-m" style="flex-grow:${c.medium}"></i>
        <i class="sc-bar-l" style="flex-grow:${c.low}"></i>
      </span>
    </button>`;
  }).join('');

  document.querySelectorAll('.sc-axis').forEach((b) => {
    b.addEventListener('click', () => {
      state.axis = b.dataset.axis;
      syncFilters();
      applyFilters();
      document.getElementById('results').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  const qs = DATA.questions || [];
  $('questions').innerHTML = `<div class="sc-qs">
    <h3 class="sc-qs-h">الأسئلة اللي اتسألت</h3>
    <ol class="sc-qlist">${qs.map((q, i) => {
      const a = axisMeta(axisOf(q.question_id));
      return `<li class="sc-qitem">
        <span class="sc-qn" dir="ltr">${String(i + 1).padStart(2, '0')}</span>
        <span class="sc-qt">${esc(q.question_ar)}</span>
        <span class="sc-qmeta"><b>${(q.key_findings || []).length}</b> نتيجة
          <span class="sc-dot" aria-hidden="true">·</span>
          <span class="sc-qaxis" dir="ltr">${esc(a ? a.code : '—')}</span></span>
      </li>`;
    }).join('')}</ol></div>`;
}

function chip(label, value, group, on, attrs) {
  return `<button type="button" class="sc-chip-btn" data-group="${group}" data-value="${esc(value)}" data-on="${on}" aria-pressed="${on}" ${attrs || ''}>${esc(label)}</button>`;
}

function renderFilters() {
  const types = Array.from(new Set(ITEMS.map((i) => i.study_type))).filter(Boolean);
  const confs = Array.from(new Set(ITEMS.map((i) => i.confidence))).filter(Boolean);
  const confOrder = CONF_ORDER.filter((c) => confs.includes(c)).concat(confs.filter((c) => !CONF_ORDER.includes(c)));
  $('f-axis').innerHTML = chip('الكل', 'all', 'axis', true) +
    AXES.map((a) => chip(a.code, a.id, 'axis', false, 'dir="ltr"')).join('');
  $('f-conf').innerHTML = chip('الكل', 'all', 'conf', true) +
    confOrder.map((c) => chip(CONF_AR[c] || c, c, 'conf', false)).join('');
  $('f-type').innerHTML = chip('الكل', 'all', 'type', true) +
    types.map((t) => chip(TYPE_AR[t] || t, t, 'type', false)).join('');

  document.querySelectorAll('.sc-chip-btn').forEach((b) => {
    b.addEventListener('click', () => {
      const g = b.dataset.group;
      state[g] = b.dataset.value;
      syncFilters();
      applyFilters();
    });
  });
  $('f-q').addEventListener('input', (e) => { state.q = e.target.value; applyFilters(); });
  $('reset').addEventListener('click', resetAll);
  $('reset2').addEventListener('click', resetAll);
}

function resetAll() {
  state.axis = 'all'; state.conf = 'all'; state.type = 'all'; state.q = '';
  $('f-q').value = '';
  syncFilters();
  applyFilters();
}

function syncFilters() {
  document.querySelectorAll('.sc-chip-btn').forEach((b) => {
    const on = state[b.dataset.group] === b.dataset.value;
    b.dataset.on = String(on);
    b.setAttribute('aria-pressed', String(on));
  });
}

function card(it) {
  const a = axisMeta(it.axis);
  const v = verifyOf(it);
  const pts = v.pts;
  const main = pts[0];
  const rest = pts.slice(1);
  const open = state.open.has(it.key);

  const numHtml = main
    ? `<span class="sc-num" dir="ltr"><bdi class="sc-num-v">${esc(main.value)}</bdi><bdi class="sc-num-u">${esc(main.unit || '')}</bdi></span>`
    : `<span class="sc-num sc-num-none">بدون رقم في الملخص</span>`;
  const sameText = main ? normTxt(main.property) === normTxt(it.finding_ar) : false;
  const propHtml = main && main.property && !sameText ? `<span class="sc-num-p" dir="auto">${esc(main.property)}</span>` : '';
  const ctxSame = main && main.context ? normTxt(main.context) === normTxt(it.evidence_quote) : false;
  const ctxHtml = main && main.context && !ctxSame ? `<span class="sc-num-c">${esc(main.context)}</span>` : '';
  const vf = v.literal
    ? '<span class="sc-vf sc-vf-ok">مطابق حرفيًا</span>'
    : '<span class="sc-vf sc-vf-warn">يحتاج تحقق</span>';

  const dp = rest.length ? `<ul class="sc-dps">${rest.map((p) =>
    `<li class="sc-dp"><bdi class="sc-dp-v" dir="ltr">${esc(p.value)}${p.unit ? ' ' + esc(p.unit) : ''}</bdi>
     <span class="sc-dp-p" dir="ltr">${esc(p.property)}</span>
     ${p.context ? `<span class="sc-dp-c">${esc(p.context)}</span>` : ''}</li>`).join('')}</ul>` : '';

  const codes = (it.question.code_references || []).filter((c) => c.source_url === it.source_url);
  const cd = codes.length ? `<div class="sc-codes">${codes.map((c) =>
    `<div class="sc-code">
       <span class="sc-code-id" dir="ltr">${esc(c.code)}</span>
       <span class="${c.status === 'confirmed_in_source' ? 'sc-code-ok' : 'sc-code-warn'}">${c.status === 'confirmed_in_source' ? 'متحقق في المصدر' : 'يحتاج تحقق'}</span>
       <span class="sc-code-req">${esc(c.requirement_ar)}</span>
       <span class="sc-code-clause">البند: ${esc(c.clause || 'غير مذكور')}</span>
     </div>`).join('')}</div>` : '';

  const extra = open ? `<div class="sc-extra">
      ${it.question.confidence_note_ar ? `<p><span class="sc-extra-l">ملاحظة</span>${esc(it.question.confidence_note_ar)}</p>` : ''}
      ${it.question.gaps_ar ? `<p><span class="sc-extra-l">الفجوة</span>${esc(it.question.gaps_ar)}</p>` : ''}
      <p class="sc-q"><span class="sc-extra-l">السؤال</span>${esc(it.question.question_ar)}</p>
    </div>` : '';

  return `<article class="sc-card" data-key="${esc(it.key)}">
    <div class="sc-card-top">
      <span class="sc-chip" dir="ltr">${esc(a ? a.code : '—')}</span>
      ${TYPE_AR[it.study_type] ? `<span class="sc-badge">${esc(TYPE_AR[it.study_type])}</span>` : ''}
    </div>
    <div class="sc-numrow">
      ${numHtml}
      <div class="sc-numside">${propHtml}${ctxHtml}${vf}</div>
    </div>
    <p class="sc-finding">${esc(it.finding_ar)}</p>
    <blockquote class="sc-quote" dir="ltr" lang="en">${esc(it.evidence_quote)}</blockquote>
    ${dp}
    ${cd}
    ${it.figure_id ? `<a class="sc-fig-link" href="#fig-${esc(String(it.figure_id).replace(/[^a-zA-Z0-9_-]/g, ''))}">شاهد ${esc(FIG_LOC[it.figure_id] || 'الشكل')} ↗</a>` : ''}
    <div class="sc-src">
      <a class="sc-src-title" href="${esc(safeUrl(it.source_url))}" target="_blank" rel="noreferrer noopener" dir="ltr" lang="en">${esc(it.source_title)}</a>
      <span class="sc-src-meta">${[
        it.year ? `<bdi dir="ltr">${esc(it.year)}</bdi>` : '',
        (TYPE_AR[it.study_type] || it.study_type) ? esc(TYPE_AR[it.study_type] || it.study_type) : '',
        `<a class="sc-doi" href="${esc(safeUrl(it.source_url))}" target="_blank" rel="noreferrer noopener">DOI</a>`
      ].filter(Boolean).join('<span class="sc-dot" aria-hidden="true">·</span>')}</span>
    </div>
    <button type="button" class="sc-more" data-key="${esc(it.key)}" aria-expanded="${open}">${open ? 'إغلاق' : 'الفجوة وملاحظة الثقة'}</button>
    ${extra}
  </article>`;
}

function applyFilters() {
  const needle = state.q.trim().toLowerCase();
  const shown = ITEMS.filter((it) => {
    if (state.axis !== 'all' && it.axis !== state.axis) return false;
    if (state.conf !== 'all' && it.confidence !== state.conf) return false;
    if (state.type !== 'all' && it.study_type !== state.type) return false;
    if (!needle) return true;
    return `${it.finding_ar} ${it.evidence_quote} ${it.source_title} ${it.question.question_ar}`.toLowerCase().includes(needle);
  });

  $('count').innerHTML = `بتبين <b>${shown.length}</b> من <b>${ITEMS.length}</b> نتيجة`;
  const dirty = state.axis !== 'all' || state.conf !== 'all' || state.type !== 'all' || state.q;
  $('reset').hidden = !dirty;
  $('empty').hidden = shown.length > 0;
  $('grid').innerHTML = shown.map(card).join('');
  SHOWN = shown.map((it) => it.key);
  if (P.i >= SHOWN.length) P.i = 0;
  paintStage();
  document.querySelectorAll('.sc-more').forEach((b) => {
    b.addEventListener('click', () => {
      const k = b.dataset.key;
      if (state.open.has(k)) state.open.delete(k); else state.open.add(k);
      applyFilters();
    });
  });
}

const mediaUrl = (u) => {
  const v = String(u || '').trim();
  if (!v) return '';
  if (/^(https?:)?\/\//i.test(v)) return v;
  if (/^[a-z][a-z0-9+.-]*:/i.test(v)) return '#';
  return v.replace(/^\.\//, '');
};

/* ---------- figures ---------- */

const LIC_SHORT = (l) => String(l || '').trim();

function renderFigures(data) {
  const list = (Array.isArray(data.figures) ? data.figures : [])
    .filter((f) => f && (f.caption_ar || f.source_url));
  const sec = $('figures');
  if (!list.length) {
    sec.hidden = true;
    $('nav-figures').hidden = true;
    const sk = $('sources-kicker');
    if (sk) sk.textContent = '05 / SOURCES';
    return;
  }
  const sk2 = $('sources-kicker');
  if (sk2) sk2.textContent = '06 / SOURCES';
  $('figures-grid').innerHTML = list.map((f, i) => {
    const id = 'fig-' + String(f.id || i + 1).replace(/[^a-zA-Z0-9_-]/g, '');
    const hosted = Boolean(f.url);
    const isVideo = f.type === 'video';
    const doi = safeUrl(f.source_url);
    const media = hosted
      ? `<figure class="sc-fig-media">
           <img src="${esc(mediaUrl(isVideo ? (f.poster_url || f.url) : f.url))}" alt="${esc(f.caption_ar || 'شكل من الورقة')}">
           ${isVideo ? '<span class="sc-fig-play" aria-hidden="true">▶</span>' : ''}
         </figure>`
      : '';
    const loc = f.locator ? `<span class="sc-fig-loc" dir="ltr">${esc(f.locator)}</span>` : '';
    const kind = `<span class="sc-fig-kind">${isVideo ? 'مقطع فيديو من الورقة' : 'شكل من الورقة'}</span>`;
    const orig = f.caption_original
      ? `<p class="sc-fig-orig" dir="ltr" lang="en">${esc(f.caption_original)}</p>` : '';
    const lic = f.license
      ? `<span class="sc-fig-lic${/^(cc|public|pd)/i.test(String(f.license)) ? ' sc-fig-lic-ok' : ''}">${esc(LIC_SHORT(f.license))}</span>` : '';
    const year = f.year ? `<span class="sc-fig-year" dir="ltr">${esc(f.year)}</span>` : '';
    return `<article class="sc-fig" id="${esc(id)}">
      ${media}
      <div class="sc-fig-top">${loc}${year}${kind}</div>
      <p class="sc-fig-cap">${esc(f.caption_ar || '')}</p>
      ${orig}
      <div class="sc-fig-credit">
        <span class="sc-fig-from"><span class="sc-fig-from-l">من الورقة</span><a href="${esc(doi)}" target="_blank" rel="noreferrer noopener" dir="ltr" lang="en">${esc(f.source_title || f.source_url)}</a></span>
        ${lic}
      </div>
      <a class="sc-fig-open" href="${esc(doi)}" target="_blank" rel="noreferrer noopener">${hosted ? 'الورقة الأصلية' : 'الشكل في الورقة الأصلية'} ↗</a>
    </article>`;
  }).join('');
  sec.hidden = false;
  $('nav-figures').hidden = false;
}

/* ---------- guided tour over the pipeline ---------- */

const TOUR = { on: false, i: 0 };

function tourPaint() {
  const bar = $('tourbar');
  if (!bar || !PIPE) return;
  if (!TOUR.on) { bar.hidden = true; return; }
  const s = STAGES[TOUR.i];
  bar.hidden = false;
  bar.innerHTML = `
    <span class="sc-tour-n" dir="ltr">${TOUR.i + 1} / ${STAGES.length}</span>
    <span class="sc-tour-body"><b>${esc(s.nameAr)}</b> — ${esc(s.does)}</span>
    <span class="sc-tour-keys"><span class="sc-tour-guard">قاعدة: ${esc(s.guard)}</span></span>
    <span class="sc-tour-btns">
      <button type="button" class="sc-tour-btn" id="tour-prev">السابق</button>
      <button type="button" class="sc-tour-btn sc-tour-next" id="tour-next">${TOUR.i + 1 === STAGES.length ? 'إنهاء' : 'التالي'}</button>
      <button type="button" class="sc-tour-btn sc-tour-x" id="tour-x">إغلاق</button>
    </span>`;
  PIPE.select(TOUR.i);
  $('tour-prev').addEventListener('click', () => { if (TOUR.i > 0) { TOUR.i -= 1; tourPaint(); } });
  $('tour-next').addEventListener('click', () => {
    if (TOUR.i + 1 < STAGES.length) { TOUR.i += 1; tourPaint(); } else { tourStop(); }
  });
  $('tour-x').addEventListener('click', tourStop);
}

function tourStart() {
  TOUR.on = true; TOUR.i = 0; tourPaint();
  const bar = $('tourbar');
  if (bar) bar.scrollIntoView({ block: 'center', behavior: 'smooth' });
}

function tourStop() {
  TOUR.on = false;
  const bar = $('tourbar');
  if (bar) bar.hidden = true;
  if (PIPE) PIPE.resume();
}

function wireTour() {
  const btn = $('tour');
  if (btn) btn.addEventListener('click', () => { if (TOUR.on) tourStop(); else tourStart(); });
  document.addEventListener('keydown', (ev) => {
    if (!TOUR.on) return;
    const tag = (ev.target && ev.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (ev.key === 'ArrowLeft' || ev.key === 'ArrowDown') { ev.preventDefault(); if (TOUR.i + 1 < STAGES.length) { TOUR.i += 1; tourPaint(); } }
    if (ev.key === 'ArrowRight' || ev.key === 'ArrowUp') { ev.preventDefault(); if (TOUR.i > 0) { TOUR.i -= 1; tourPaint(); } }
    if (ev.key === 'Escape') tourStop();
  });
}

/* ---------- presenter mode ---------- */

let SHOWN = [];
const P = { on: false, i: 0 };

function paintStage() {
  const cards = Array.from(document.querySelectorAll('.sc-card'));
  const total = cards.length;
  if (P.i > total - 1) P.i = Math.max(0, total - 1);
  cards.forEach((c, i) => c.classList.toggle('is-stage', i === P.i));
  const nav = $('stage-nav');
  if (nav) {
    nav.hidden = !P.on || !total;
    const ind = $('snav-i');
    if (ind) ind.textContent = `${total ? P.i + 1 : 0} / ${total}`;
  }
}

function stepStage(delta) {
  const total = document.querySelectorAll('.sc-card').length;
  if (!total) return;
  P.i = (P.i + delta + total) % total;
  paintStage();
  const active = document.querySelector('.sc-card.is-stage');
  if (active) {
    const r = active.getBoundingClientRect();
    if (r.top < 60 || r.bottom > window.innerHeight) {
      active.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }
}

function setPresenter(on) {
  P.on = Boolean(on);
  document.body.classList.toggle('sc-presenter', P.on);
  const btn = $('present-btn');
  if (btn) {
    btn.textContent = P.on ? 'خروج من وضع العرض' : 'وضع العرض';
    btn.setAttribute('aria-pressed', String(P.on));
  }
  if (!P.on && document.fullscreenElement && document.exitFullscreen) document.exitFullscreen();
  paintStage();
  if (P.on) {
    const first = document.querySelector('.sc-card');
    if (first) first.scrollIntoView({ block: 'start' });
  }
}

function wirePresenter() {
  const btn = $('present-btn');
  if (btn) btn.addEventListener('click', () => setPresenter(!P.on));
  const prev = $('snav-prev');
  const next = $('snav-next');
  if (prev) prev.addEventListener('click', () => stepStage(-1));
  if (next) next.addEventListener('click', () => stepStage(1));
  document.addEventListener('keydown', (ev) => {
    const tag = (ev.target && ev.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || ev.target.isContentEditable) return;
    if (ev.key === 'f' || ev.key === 'F') {
      if (document.fullscreenElement) {
        if (document.exitFullscreen) document.exitFullscreen();
      } else if (document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen();
      }
      return;
    }
    if (ev.key === 'p' || ev.key === 'P') { setPresenter(!P.on); return; }
    if (ev.key === 'Escape' && P.on) { setPresenter(false); return; }
    if (!P.on) return;
    if (ev.key === 'ArrowLeft' || ev.key === 'ArrowDown' || ev.key === 'PageDown') { ev.preventDefault(); stepStage(1); }
    if (ev.key === 'ArrowRight' || ev.key === 'ArrowUp' || ev.key === 'PageUp') { ev.preventDefault(); stepStage(-1); }
  });
}

function renderSources() {
  const list = (DATA.sources || []).slice().sort((x, y) => (y.year || 0) - (x.year || 0));
  $('sourcesTitle').textContent = `${list.length} مصدر، كلهم بروابط`;
  $('sources-list').innerHTML = list.map((s) =>
    `<li class="sc-source">
       <a href="${esc(safeUrl(s.url))}" target="_blank" rel="noreferrer noopener" dir="ltr" lang="en">${esc(s.title)}</a>
       <span class="sc-source-meta"><bdi dir="ltr">${esc(s.year)}</bdi>${CONF_AR[s.confidence] ? `<span class="sc-dot" aria-hidden="true">·</span><span class="sc-badge sc-badge-${esc(s.confidence)}">${esc(CONF_AR[s.confidence])}</span>` : ''}</span>
     </li>`).join('');
}

function renderFooter() {
  const sample = DATA.sample === true;
  $('foot').innerHTML = `
    <span class="sc-fresh">آخر تحديث للبيانات: <bdi dir="ltr">${esc(fmtDate(DATA.generated_at))}</bdi></span>
    <span>مخطط البيانات <bdi dir="ltr">schema v${esc(DATA.schema_version)}</bdi></span>
    <span class="${sample ? 'sc-fresh-sample' : 'sc-fresh-live'}">${sample ? 'بيانات تجريبية — النتائج النهائية من الوركفلو' : 'بيانات حقيقية من آخر تشغيل للوركفلو'}</span>`;
}

/* ---------- boot ---------- */

function valid(d) {
  return d && typeof d === 'object' && d.schema_version && Array.isArray(d.questions) && d.questions.length > 0;
}

async function load() {
  try {
    const r = await fetch('./data.json?v=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const d = await r.json();
    if (!valid(d)) throw new Error('schema');
    return d;
  } catch (e) {
    try {
      const r2 = await fetch('./data.json', { cache: 'no-store' });
      const d2 = await r2.json();
      if (valid(d2)) return d2;
    } catch (e2) { /* fall through */ }
    return null;
  }
}

(async function boot() {
  const data = await load();
  if (!data) {
    $('banner').dataset.show = 'true';
    $('banner').textContent = 'مش قادر أحمّل بيانات التشغيل دلوقتي. الصفحة محتاجة ملف data.json جنب index.html، ولو الملف موجود جرّب تحديث الصفحة.';
    return;
  }
  DATA = data;
  if (Array.isArray(data.axes) && data.axes.length) {
    AXES = data.axes.map((a) => Object.assign({}, a, { code: a.code || a.name_en || a.id }));
  }
  ITEMS = flatten(data);
  FIG_LOC = {};
  (Array.isArray(data.figures) ? data.figures : []).forEach((f, i) => {
    if (f && f.id) FIG_LOC[f.id] = f.locator || 'الشكل';
  });

  renderHeader(data);
  renderOpener(data);
  renderProvenance(data);
  wirePresenter();
  renderPipeline();
  renderAxes();
  renderFilters();
  applyFilters();
  renderFigures(data);
  renderSources();
  renderFooter();

  if (data.sample === true) {
    $('banner').dataset.show = 'true';
    $('banner').textContent = 'دي بيانات تجريبية: المصادر والأرقام حقيقية، لكن الصياغة العربية ودرجات الثقة توضيحية لحد أول تشغيل كامل للوركفلو.';
  }
})();
