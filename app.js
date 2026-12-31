"use strict";
/* تطبيق آبار CPF2 و CPF-3 — static site, reads data.json (relative, cache-busted). */

const GROUP_LABELS = {
  station: "آبار المحطة CPF2",
  srp_panel: "لوح SRP",
  is99: "مجموعة تنكات IS-99",
  is7: "مجموعة تنكات IS-7",
  basins: "آبار تعمل على الأحواض",
  cpf3: "آبار CPF-3",
  cpf3_srp: "آبار SRP من CPF-3",
  east: "آبار East",
  west: "آبار West",
  all66: "جميع الآبار",
  top30: "أفضل 30 بئر",
  follow: "آبار المتابعة",
};

const ICON_GRID = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="8" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/></svg>';
const ICON_DROP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3c3.5 4.2 6 7.6 6 11a6 6 0 1 1-12 0c0-3.4 2.5-6.8 6-11z"/></svg>';
const ICON_LAYERS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/></svg>';
const ICON_SWAP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h13"/><path d="M14 3l4 4-4 4"/><path d="M20 17H7"/><path d="M10 13l-4 4 4 4"/></svg>';
const ICON_TROPHY = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 21h8M12 17v4M7 4h10v6a5 5 0 0 1-10 0V4z"/><path d="M7 6H4a2 2 0 0 0 2 4h1M17 6h3a2 2 0 0 1-2 4h-1"/></svg>';
const ICON_SEARCH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.8-3.8"/></svg>';
const ICON_TRUCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 6h12v10H2z"/><path d="M14 10h4l3 3v3h-7"/><circle cx="6.5" cy="18" r="1.8"/><circle cx="17" cy="18" r="1.8"/></svg>';
const ICON_TANK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><ellipse cx="12" cy="5" rx="7" ry="2.5"/><path d="M5 5v14c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5V5"/><path d="M5 12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5"/></svg>';

let DATA = null;
let BY_NAME = new Map();
const state = { cpf2Tab: "station", cpf3Tab: "cpf3", transferDir: null, searchQ: "", allFilter: "working", strengthTab: "current", blocksQ: "", blocksFilter: "all", blocksSort: "bopd" };

const $app = document.getElementById("app");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g,
  (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = (v, digits = 1) =>
  v === null || v === undefined || Number.isNaN(v) ? "—"
    : Number(v).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const fmtInt = (v) =>
  v === null || v === undefined ? "—" : Math.round(Number(v)).toLocaleString("en-US");

function groupWells(key) {
  return (DATA.groups[key] || []).map((n) => BY_NAME.get(n)).filter(Boolean);
}

/* حالة التحويل: الافتراضية المشتركة جاية من شيت CPF-3 صفحة «تحويل»
   (data.json -> transfer.transferred + transfer.log). أزرار التطبيق
   بتعدّل فوقها محليًا على الجهاز بس (localStorage) ومش بتكتب في الشيت؛
   الحالة المشتركة بتتظبط من الشيت وبتوصل مع التصدير/المزامنة.
   لو حالة الشيت اتغيرت، التعديلات المحلية القديمة بتتلغي والشيت يكسب. */
const TRANSFER_KEY = "cpf2-transfer-local-v1";
/* ترحيل 2026-12-30 مرة واحدة: East الـ14 رجعت على محطة 2 والألارم
   اتفك (مطفي) بطلب المستخدم. أي اختيار محلي قديم حاطط East على
   CPF3 أو ألارم شغال بيتلغي مرة واحدة عشان الزائر يشوف الحالة
   الجديدة، وباقي الإدخالات المحلية (تحميل/تنكات/NP/West وغيرها)
   بتفضل زي ما هي. بعد الترحيل أي دوس جديد محلي ويتحفظ. */
const EAST_RETURN_VERSION = 1;
const EAST_RETURN_KEY = "cpf2-east-return-2026-12-30-v1";
let LOCAL_MEM = null;
function migrateEastReturnOnce() {
  try {
    if (window.localStorage.getItem(EAST_RETURN_KEY)) return;
    window.localStorage.setItem("cpf2-alarm-local-v1", "off");
    window.localStorage.setItem(EAST_RETURN_KEY, "1");
  } catch (e) { /* in-memory */ }
}

function sheetTransferred() {
  return (DATA && DATA.transfer && DATA.transfer.transferred) || [];
}
function sheetLog() {
  return (DATA && DATA.transfer && DATA.transfer.log) || [];
}
function transferBaseKey() {
  return JSON.stringify(sheetTransferred().map((t) => [t.name, t.transferred_at || ""]).sort());
}
function loadLocalTransfer() {
  let raw = LOCAL_MEM;
  try { raw = window.localStorage.getItem(TRANSFER_KEY) || raw; } catch (e) { /* in-memory */ }
  let local = null;
  try { local = raw ? JSON.parse(raw) : null; } catch (e) { local = null; }
  if (!local || typeof local !== "object") {
    local = { baseKey: transferBaseKey(), overrides: {}, log: [],
              version: EAST_RETURN_VERSION };
  }
  if (!local.overrides || typeof local.overrides !== "object") local.overrides = {};
  if (!Array.isArray(local.log)) local.log = [];
  if (local.version !== EAST_RETURN_VERSION) {
    const eastNames = new Set((DATA && DATA.groups && DATA.groups.east) || []);
    for (const name of Object.keys(local.overrides)) {
      if (eastNames.has(name)) delete local.overrides[name];
    }
    local.baseKey = transferBaseKey();
    local.version = EAST_RETURN_VERSION;
    saveLocalTransfer(local);
  } else if (local.baseKey !== transferBaseKey()) {
    local = { baseKey: transferBaseKey(), overrides: {}, log: [],
              version: EAST_RETURN_VERSION };
  }
  return local;
}
function saveLocalTransfer(local) {
  LOCAL_MEM = JSON.stringify(local);
  try { window.localStorage.setItem(TRANSFER_KEY, LOCAL_MEM); } catch (e) { /* in-memory */ }
}
function clearLocalTransfer() {
  LOCAL_MEM = null;
  try { window.localStorage.removeItem(TRANSFER_KEY); } catch (e) { /* in-memory */ }
}
/* تصحيح المستخدم 2026-12-20: CSS-327 وCSS-322 East مش West.
   وفي 2026-12-30 قال «رجع ابار الاست على محطة 2 وفك الالرمات
   واظهرهم على قوة 2» ثم «حدث»، فEast الـ14 كلها على محطة 2
   افتراضيًا منشورة وظاهرة وداخلة القوة، والألارم مطفي افتراضيًا.
   التصحيح بيتنفذ على القراءة حتى لو الشيت/التصدير فضل حاطط
   CSS-327 West أو مش حاطط CSS-322 أصلًا، عشان العضوية تثبت مع
   كل تصدير/تحديث، من غير ما يفرض أي تحويل. أي دوس بعد كده
   (تحويل/رجوع) محلي على جهاز اللي داس (localStorage) ومش بيكتب
   في الشيت أو data.json أو حالة حد تاني. قيم CSS-322 الاحتياطية
   بيانات 18 ديسمبر 2026 وبتتستخدم بس لو التصدير لسه مفيهوش
   البئر؛ التصدير بيجددها. */
const DIRECTION_CORRECTIONS = { "CSS-327": "east", "CSS-322": "east" };
const CORRECTION_WELLS = [
  { name: "CSS-322", bfpd: 121.4, bopd: 21.5, water: 99.9, wc: 82.3,
    status: "Producer", dfl: null, comparison: "—", compared_bopd: null,
    top30: null, rank: null, steam: 10005, temp: 73, station: "CPF-3",
    groups: ["cpf3", "east"],
    history: [{ date: "2026-12-18", bfpd: 121.4, bopd: 21.5, wc: 82.3 }],
    transferred: false, transfer_direction: "east",
    transferred_at: null, tag: null },
];
const DEFAULT_TRANSFERRED = [];
/* CS-17 أضافها المستخدم لآبار محطة 2 في 2026-12-29 لحد ما تظهر
   بياناتها: مش موجودة في Scimitar لا CSS-17 ولا ISS-17، فمعدلاتها
   صفر وحالتها «بياناتها لسه ما ظهرتش» وبرّه القوة طول ما جروسها صفر.
   لو التصدير جابها ببيانات حقيقية قيمه تكسب. */
function applyCs17() {
  if (!DATA || !DATA.groups) return;
  if (!Array.isArray(DATA.wells)) DATA.wells = [];
  if (!DATA.wells.some((w) => w.name === "CS-17")) {
    DATA.wells.push({ name: "CS-17", bfpd: 0, bopd: 0, water: 0, wc: null,
      status: "بياناتها لسه ما ظهرتش", dfl: null, comparison: "—",
      compared_bopd: null, top30: "لا", rank: null, steam: null, temp: null,
      station: "CPF2", groups: ["station"], history: [],
      transferred: false, transfer_direction: null, transferred_at: null,
      tag: null, manual_status: null, manual_status_ar: null, manual_note: null });
  }
  for (const key of ["station", "all66"]) {
    if (!Array.isArray(DATA.groups[key])) DATA.groups[key] = [];
    if (!DATA.groups[key].includes("CS-17")) {
      const i = DATA.groups[key].indexOf("IS-151");
      if (i >= 0) DATA.groups[key].splice(i + 1, 0, "CS-17");
      else DATA.groups[key].push("CS-17");
    }
  }
}
/* طلب المستخدم 2026-12-31: IS-377 (المسجل ISS-377) رجع تشغيل على
   محطة 2 من غير أي معدلات. يظهر في آبار محطة 2 وجميع الآبار والبحث
   بالبادئتين IS-377 وISS-377، وحالته «تشغيل على محطة 2 — معدلاتها
   لسه ما ظهرتش» طول ما جروسه صفر، وبرّه القوة الحالية وكاملها
   والتحميل عددًا وجروسًا وزيتًا، ويدخل طبيعيًا أول ما تظهر معدلاته
   أكبر من صفر. رجوعه مش زيادة إنتاج. هو أصلًا West فعضويته في
   West/CPF-3 باقية للتصنيف، وظهوره في آبار محطة 2 من غير تكرار في
   جميع الآبار أو القوة. أي ختم إيقاف يدوي قديم بيتمسح هنا وفي
   البلوكات، فالمزامنة/التصدير ما يرجّعوش واقف ولا يحذفه. */
const RETURNED_377_LABEL = "تشغيل على محطة 2 — معدلاتها لسه ما ظهرتش";
const RETURNED_377_NOTE = "IS-377 (المسجل ISS-377) رجع تشغيل على محطة 2 بطلب المستخدم 2026-12-31 من غير أي معدلات: ظاهر في آبار محطة 2 وجميع الآبار والبحث، وبرّه القوة الحالية وكاملها والتحميل عددًا وجروسًا وزيتًا طول ما جروسه صفر، ويدخل طبيعيًا أول ما تظهر معدلاته. رجوعه مش زيادة إنتاج.";
function isReturned377(w) {
  return !!w && (w.name === "ISS-377" || w.name === "IS-377");
}
function isReturnedNoRates(w) {
  return isReturned377(w) && Number(w.bfpd || 0) === 0;
}
function returned377Badge(w) {
  return isReturnedNoRates(w)
    ? ` <span class="badge badge-workover">${RETURNED_377_LABEL}</span>` : "";
}
function applyReturned377() {
  if (!DATA || !DATA.groups) return;
  if (!Array.isArray(DATA.wells)) DATA.wells = [];
  let w = DATA.wells.find((x) => x.name === "ISS-377" || x.name === "IS-377");
  if (!w) {
    w = { name: "ISS-377", bfpd: 0, bopd: 0, water: 0, wc: null,
      status: RETURNED_377_LABEL, dfl: null, comparison: "—",
      compared_bopd: null, top30: null, rank: null, steam: 0, temp: null,
      station: "CPF2", groups: ["station", "cpf3", "cpf3_srp", "west"],
      history: [], transferred: false, transfer_direction: "west",
      transferred_at: null, tag: null };
    DATA.wells.push(w);
  }
  w.name = "ISS-377";
  w.station = "CPF2";
  w.groups = Array.isArray(w.groups) ? w.groups : [];
  for (const key of ["station", "cpf3", "cpf3_srp", "west"]) {
    if (!w.groups.includes(key)) w.groups.push(key);
  }
  delete w.manual_status; delete w.manual_status_ar; delete w.manual_note;
  w.manual_status = null; w.manual_status_ar = null; w.manual_note = null;
  if (Number(w.bfpd || 0) === 0) {
    w.bfpd = 0; w.bopd = 0; w.water = 0; w.wc = null;
    w.status = RETURNED_377_LABEL;
    w.comparison = "—"; w.compared_bopd = null;
    w.returned_status_ar = RETURNED_377_LABEL;
    w.returned_note = RETURNED_377_NOTE;
  } else {
    w.returned_status_ar = null; w.returned_note = null;
  }
  w.transferred = false; w.transferred_at = null;
  if (!w.transfer_direction) w.transfer_direction = "west";
  for (const key of ["station", "cpf3", "cpf3_srp", "west", "all66"]) {
    if (!Array.isArray(DATA.groups[key])) DATA.groups[key] = [];
    DATA.groups[key] = DATA.groups[key].filter((n) => n !== "IS-377");
    if (!DATA.groups[key].includes("ISS-377")) DATA.groups[key].push("ISS-377");
  }
  /* جميع الآبار من غير تكرار: ISS-377 مرة واحدة بس رغم ظهوره في
     آبار محطة 2 وWest/CPF-3. */
  const seenAll = new Set();
  DATA.groups.all66 = DATA.groups.all66.filter((n) => {
    if (seenAll.has(n)) return false;
    seenAll.add(n); return true;
  });
  if (DATA.transfer && Array.isArray(DATA.transfer.transferred)) {
    DATA.transfer.transferred = DATA.transfer.transferred
      .filter((t) => t.name !== "ISS-377" && t.name !== "IS-377");
    if (DATA.meta) DATA.meta.transferred_count = DATA.transfer.transferred.length;
  }
  /* البلوكات: شيل أي ختم إيقاف يدوي قديم، والحالة الأصلية في البيانات
     (Troubleshooting بصفر ببيانات 28 ديسمبر) تفضل باينة من غير واقف. */
  const blockWells = (DATA.blocks && DATA.blocks.wells) || [];
  for (const bw of blockWells) {
    if (bw.name === "ISS-377" || bw.name === "IS-377") {
      delete bw.manual_status; delete bw.manual_status_ar; delete bw.manual_note;
      if (Number(bw.bfpd || 0) === 0) {
        bw.returned_status_ar = RETURNED_377_LABEL;
        bw.returned_note = RETURNED_377_NOTE;
      }
    }
  }
  /* ترحيل مرة واحدة على الجهاز: أي اختيار محلي قديم (تحويل/إيقاف/NP/
     حوض) كان مخفي البئر أو موقفه بيتلغي عشان يظهر تشغيل على محطة 2،
     وباقي إدخالات الجهاز زي ما هي. */
  try {
    const migKey = "cpf2-is377-returned-2026-12-31-v1";
    if (!window.localStorage.getItem(migKey)) {
      for (const key of ["cpf2-well-run-local-v1",
                         "cpf2-nonproducing-local-v1",
                         "cpf2-basin-local-v1"]) {
        try {
          const saved = JSON.parse(window.localStorage.getItem(key) || "null");
          if (saved && saved.choices) {
            delete saved.choices["ISS-377"]; delete saved.choices["IS-377"];
            window.localStorage.setItem(key, JSON.stringify(saved));
          }
        } catch (e) { /* ignore */ }
      }
      try {
        const saved = JSON.parse(window.localStorage.getItem(TRANSFER_KEY) || "null");
        if (saved && saved.overrides) {
          delete saved.overrides["ISS-377"]; delete saved.overrides["IS-377"];
          window.localStorage.setItem(TRANSFER_KEY, JSON.stringify(saved));
          LOCAL_MEM = null;
        }
      } catch (e) { /* ignore */ }
      window.localStorage.setItem(migKey, "1");
    }
  } catch (e) { /* in-memory */ }
}
function applyDirectionCorrections() {
  if (!DATA || !DATA.groups) return;
  if (!Array.isArray(DATA.wells)) DATA.wells = [];
  if (!DATA.transfer) DATA.transfer = { transferred: [], log: [] };
  if (!Array.isArray(DATA.transfer.transferred)) DATA.transfer.transferred = [];
  if (!Array.isArray(DATA.transfer.log)) DATA.transfer.log = [];
  for (const spec of CORRECTION_WELLS) {
    if (!DATA.wells.some((w) => w.name === spec.name)) {
      DATA.wells.push({ ...spec, groups: [...spec.groups],
                        history: spec.history.map((h) => ({ ...h })) });
    }
  }
  for (const [name, dir] of Object.entries(DIRECTION_CORRECTIONS)) {
    const other = dir === "east" ? "west" : "east";
    if (Array.isArray(DATA.groups[other])) {
      DATA.groups[other] = DATA.groups[other].filter((n) => n !== name);
    }
    const well = DATA.wells.find((w) => w.name === name);
    if (!well) continue;
    for (const key of [dir, "cpf3", "all66"]) {
      if (Array.isArray(DATA.groups[key]) && !DATA.groups[key].includes(name)) {
        DATA.groups[key].push(name);
      }
    }
    well.groups = (well.groups || []).filter((g) => g !== other);
    for (const key of ["cpf3", dir]) {
      if (!well.groups.includes(key)) well.groups.push(key);
    }
    if (!well.station) well.station = "CPF-3";
    well.transfer_direction = dir;
    for (const t of DATA.transfer.transferred) {
      if (t.name === name) t.direction = dir;
    }
    for (const e of DATA.transfer.log) {
      if (e.name === name) e.direction = dir;
    }
  }
  for (const def of DEFAULT_TRANSFERRED) {
    const well = DATA.wells.find((w) => w.name === def.name);
    if (!well) continue;
    if (!DATA.transfer.transferred.some((t) => t.name === def.name)) {
      DATA.transfer.transferred.push({ ...def });
    }
    if (!DATA.transfer.log.some((e) => e.name === def.name
        && e.event === "transfer" && e.at === def.transferred_at)) {
      DATA.transfer.log.push({ at: def.transferred_at, name: def.name,
        direction: def.direction, event: "transfer", note: def.note,
        source: "correction" });
    }
    well.transferred = true;
    well.transfer_direction = def.direction;
    if (!well.transferred_at) well.transferred_at = def.transferred_at;
  }
  if (DATA.meta) DATA.meta.transferred_count = DATA.transfer.transferred.length;
}
/* مجموعة تحويل West موسعة بطلب المستخدم 2026-12-18: آبار West الحالية
   (27 بعد نقل CSS-327 وCSS-322 إلى East) + آبار زيادة للتحويل. تصحيح 2026-12-19: IS-414 وIS-413 وIS-22
   على أحواض منفصلة، و2026-12-20 IS-375 وIS-293 على أحواض كمان،
   فمش داخلين West ولا قوة المحطة ولا كامل القوة ولا توتال محطة 2
   طول ما زرار الحوض مضيء. */
const WEST_TRANSFER_EXTRA = ["IS-151", "IS-373", "IS-369", "IS-152", "IS-240",
  "IS-241", "IS-242", "IS-243", "IS-244", "IS-415",
  "IS-404", "IS-406", "IS-407", "IS-377"];
function transferGroupWells(dir) {
  if (dir === "east") return groupWells("east");
  const base = groupWells("west");
  const seen = new Set(base.map((w) => w.name));
  /* IS-377 هو ISS-377 الموجود أصلًا في West، فيتحسب مرة واحدة بس. */
  const alias = { "IS-377": "ISS-377" };
  const extra = WEST_TRANSFER_EXTRA
    .map((n) => alias[n] || n).filter((n) => !seen.has(n))
    .map((n) => BY_NAME.get(n)).filter(Boolean);
  return [...base, ...extra];
}
function wellDirection(w) {
  if (!w) return null;
  if (DIRECTION_CORRECTIONS[w.name]) return DIRECTION_CORRECTIONS[w.name];
  if ((w.groups || []).includes("east")) return "east";
  if ((w.groups || []).includes("west")) return "west";
  if (WEST_TRANSFER_EXTRA.includes(w.name)) return "west";
  return w.transfer_direction || null;
}
/* Map: name -> {transferred, at, source: "sheet"|"local", direction} */
function effectiveTransfer() {
  const map = new Map();
  for (const t of sheetTransferred()) {
    map.set(t.name, { transferred: true, at: t.transferred_at || null,
                      source: "sheet", direction: t.direction || wellDirection(BY_NAME.get(t.name)) });
  }
  const local = loadLocalTransfer();
  for (const [name, o] of Object.entries(local.overrides)) {
    if (!BY_NAME.has(name)) continue;
    map.set(name, { transferred: !!o.transferred, at: o.at || null,
                    source: "local", direction: wellDirection(BY_NAME.get(name)) });
  }
  return map;
}
function isTransferred(name) {
  const e = effectiveTransfer().get(name);
  return !!(e && e.transferred);
}
/* ربط آبار East بين CPF2 وCPF3 زي الداخلي: الافتراضي المنشور من
   2026-12-30 إن الـ14 على محطة 2 وظاهرة بكل بياناتها وداخلة
   القوة. لو اتحولت على CPF3 بياناتها بتتخفى من تطبيق آبار CPF2 —
   القوائم والبحث وصفحة البئر وأفضل 30 والعدد والإجماليات والقوة
   الحالية والتحميل بعد التحويلات — وظاهرة رسالة نصية بعددهم
   وأسمائهم بس، مع زراير CPF2 وCPF3 للمجموعة ولكل بئر: اللي البئر
   عليه أخضر منور والتاني أحمر. دوس CPF2 يرجّعها محليًا بكل
   بياناتها والألارم ويدخلها الحسابات المحلية ويبدل الإضاءة، ودوس
   CPF3 يحوّلها تاني فتختفي بياناتها وتظهر الرسالة. أي دوس محلي
   على جهاز اللي داس بس (localStorage فوق الحالة الافتراضية) —
   ممنوع يكتب في الشيت أو data.json أو حالة أي حد تاني، والافتراضي
   المنشور يفضل الـ14 على محطة 2. */
function eastWells() { return transferGroupWells("east"); }
function isEastName(name) {
  return eastWells().some((w) => w.name === name);
}
function eastHiddenWells() {
  return eastWells().filter((w) => isTransferred(w.name));
}
function eastReturnedWells() {
  return eastWells().filter((w) => !isTransferred(w.name));
}
function isEastHidden(name) {
  return isEastName(name) && isTransferred(name);
}
function eastStationButtons(name) {
  const onCpf3 = isTransferred(name);
  const btn = (station, lit) => `<button type="button"
      class="east-station-btn is-${station.toLowerCase()}${lit ? " is-lit-green" : " is-red"}"
      data-east-well="${esc(name)}" data-east-station="${station}"
      aria-pressed="${lit}" aria-label="${esc(name)} على ${station}">${station}</button>`;
  return `<span class="east-station-choice" role="group"
    aria-label="ربط ${esc(name)} بين CPF2 وCPF3">${btn("CPF2", !onCpf3)}${btn("CPF3", onCpf3)}</span>`;
}
function eastGroupButtons() {
  const hidden = eastHiddenWells().length;
  const total = eastWells().length;
  const partial = hidden > 0 && hidden < total;
  const btn = (station, lit) => `<button type="button"
      class="east-station-btn east-group-btn is-${station.toLowerCase()}${partial ? " is-partial" : lit ? " is-lit-green" : " is-red"}"
      data-east-group="${station}" aria-pressed="${lit}"
      aria-label="مجموعة East كلها على ${station}">${station}</button>`;
  return `<span class="east-station-choice east-group-choice" role="group"
    aria-label="ربط مجموعة East كلها بين CPF2 وCPF3">${btn("CPF2", hidden === 0)}${btn("CPF3", hidden === total)}</span>`;
}
function eastLinkageBlock(opts = {}) {
  const all = eastWells();
  const only = opts.onlyNames ? new Set(opts.onlyNames) : null;
  const shown = only ? all.filter((w) => only.has(w.name)) : all;
  const hidden = eastHiddenWells();
  const returned = eastReturnedWells();
  const names = (wells) => wells.map((w) => esc(w.name)).join("، ");
  const message = hidden.length && returned.length
    ? `آبار East المتحولة على CPF3: <b>${fmtInt(hidden.length)} بئر</b> — ${names(hidden)}.
       بياناتهم مخفية خالص من تطبيق آبار CPF2 هنا ومش داخلة حساب محطة 2.
       واللي على CPF2 دلوقتي: <b>${fmtInt(returned.length)} بئر</b> — ${names(returned)} —
       بياناتهم ظاهرة وداخلة الحسابات على الجهاز ده.`
    : hidden.length
      ? `آبار East الـ<b>${fmtInt(hidden.length)}</b> متحولة على <b>CPF3</b>: ${names(hidden)}.
         بياناتهم مخفية خالص من تطبيق آبار CPF2 هنا — القوائم والبحث وصفحة البئر
         وأفضل 30 والعدد والإجماليات والقوة الحالية والتحميل بعد التحويلات —
         ومش داخلة حساب محطة 2، وظاهر عددهم وأسمائهم بس.`
      : `آبار East الـ<b>${fmtInt(returned.length)}</b> على <b>CPF2</b> دلوقتي على الجهاز ده:
         ${names(returned)}. بياناتهم ظاهرة بكل حاجة والألارم وداخلة الحسابات المحلية.`;
  const rows = shown.map((w) => {
    const onCpf3 = isTransferred(w.name);
    return `<div class="east-link-row${onCpf3 ? " is-on-cpf3" : " is-on-cpf2"}">
      <span class="east-link-name">${esc(w.name)}</span>
      <span class="east-link-state">${onCpf3 ? "متحولة على CPF3 — بياناتها مخفية" : "على CPF2 — بياناتها ظاهرة"}</span>
      ${eastStationButtons(w.name)}
    </div>`;
  }).join("");
  return `<section class="east-linkage" id="east-linkage" aria-label="ربط آبار East بين CPF2 وCPF3">
    <div class="east-linkage-head">
      <h3>ربط آبار East بين CPF2 وCPF3</h3>
      <span class="east-linkage-count">${fmtInt(hidden.length)} على CPF3 · ${fmtInt(returned.length)} على CPF2</span>
    </div>
    <p class="east-linkage-message">${message}</p>
    <div class="east-linkage-group">
      <span>المجموعة كلها (${fmtInt(all.length)} بئر)</span>
      ${eastGroupButtons()}
    </div>
    <div class="east-link-list">${rows}</div>
    <p class="note">الأخضر المنور هو المحطة اللي البئر عليها دلوقتي، والأحمر هو
      المحطة التانية. دوس CPF2 يرجّع البئر أو المجموعة بكل بياناتها والألارم
      ويدخلها الحسابات، ودوس CPF3 يحوّلها فتختفي بياناتها وتظهر الرسالة.
      أي دوس محلي على جهاز اللي داس بس (localStorage) — مش بيكتب في الشيت
      ولا في data.json ولا بيأثر على أي حد تاني، والافتراضي المنشور للكل
      إن الـ${fmtInt(all.length)} على CPF3. بيانات ${esc(DATA.meta.data_date_ar)}.</p>
  </section>`;
}
function transferredWells() {
  const map = effectiveTransfer();
  return [...transferGroupWells("east"), ...transferGroupWells("west")]
    .filter((w) => map.get(w.name) && map.get(w.name).transferred);
}
function activeWells(key) {
  const map = effectiveTransfer();
  return groupWells(key).filter((w) => !(map.get(w.name) && map.get(w.name).transferred));
}
function totalsFor(wells) {
  const sum = (k) => Math.round(wells.reduce((a, w) => a + (w[k] || 0), 0) * 10) / 10;
  const bfpd = sum("bfpd"), bopd = sum("bopd"), water = sum("water");
  return { count: wells.length, bfpd, bopd, water,
           wc: bfpd ? Math.round(1000 * water / bfpd) / 10 : null,
           bfpd_m3h: Math.round(bfpd * 0.006624 * 100) / 100,
           bopd_m3h: Math.round(bopd * 0.006624 * 100) / 100 };
}
/* آبار الحساب: برّه المتحول East/West على 3، وبرّه آبار التنكات
   المختارة (IS-140 أو ZS-35) بعددها وجروسها وزيتها — باتحاد المجموعات
   فمفيش خصم مزدوج لو بئر تنكات اتخصم أصلًا في خطوة East/West. */
function uniqueWells(wells) {
  const seen = new Set();
  return wells.filter((w) => {
    if (!w || seen.has(w.name)) return false;
    seen.add(w.name);
    return true;
  });
}
function accountingWells(key) {
  const chosen = new Set(tankChosenNames());
  return activeWells(key).filter((w) => !chosen.has(w.name)
    && !isOnBasin(w) && wellIsRunning(w));
}
/* إجماليات الحساب بعد التحويل وخصم التنكات: المتحول برّه جميع الآبار
   وCPF-3 وEast/West، والمختار للتنكات برّه توتال محطة 2 وجميع الآبار. */
function effectiveTotals() {
  return {
    station: totalsFor(uniqueWells([...accountingWells("station"),
      ...basinReturnedWells().filter(wellIsRunning)])),
    cpf3: totalsFor(activeWells("cpf3").filter((w) => wellIsRunning(w) && !isOnBasin(w))),
    cpf3_srp: totalsFor(activeWells("cpf3_srp").filter((w) => wellIsRunning(w) && !isOnBasin(w))),
    east: totalsFor(activeWells("east").filter((w) => wellIsRunning(w) && !isOnBasin(w))),
    west: totalsFor(activeWells("west").filter((w) => wellIsRunning(w) && !isOnBasin(w))),
    all66: totalsFor(uniqueWells([...accountingWells("all66"),
      ...basinReturnedWells().filter(wellIsRunning)])),
    transferred: totalsFor(transferredWells().filter((w) => wellIsRunning(w) && !isOnBasin(w))),
  };
}
function fmtTime(v) {
  if (!v) return "—";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return String(v);
  return d.toLocaleString("ar-EG", { timeZone: "Africa/Cairo",
    year: "numeric", month: "numeric", day: "numeric",
    hour: "numeric", minute: "2-digit" });
}
function applyTransfer(names, toTransferred) {
  const local = loadLocalTransfer();
  const sheet = new Map(sheetTransferred().map((t) => [t.name, true]));
  const now = new Date().toISOString();
  let changed = 0;
  for (const name of names) {
    const w = BY_NAME.get(name);
    if (!w || !wellDirection(w)) continue;
    if (isTransferred(name) === toTransferred) continue;
    if (!!sheet.get(name) === toTransferred) delete local.overrides[name];
    else local.overrides[name] = { transferred: toTransferred, at: now };
    local.log.push({ at: now, name, direction: wellDirection(w),
                     event: toTransferred ? "transfer" : "return", source: "local" });
    changed++;
  }
  if (changed) saveLocalTransfer(local);
  return changed;
}
function transferLogAll() {
  const local = loadLocalTransfer();
  return [...sheetLog(), ...local.log].sort((a, b) =>
    String(b.at || "").localeCompare(String(a.at || "")));
}

/* تحويلات التنكات: أربع آبار محطة ليها وجهة صريحة: محطة 2 أو تنكات
   IS-140 أو تنكات ZS-35. الأربعة رجعوا من مجموعة IS-140 إلى محطة 2
   مساء 2026-12-19، فالافتراضي «محطة 2» وإنتاجهم داخل توتال محطة 2
   ومجموعة IS-140 فاضية. البئر المختار له تنك بيتخصم من توتال آبار
   محطة 2 بعدده وجروسه وزيته وبيظهر في مجموعته. أي تغيير بيتحفظ
   محليًا على جهاز اللي داس بس (localStorage) — مفيش أي كتابة شبكية
   ولا في الشيت ولا في data.json ولا عند حد تاني. */
const TANK_WELLS = ["IS-373", "IS-369", "IS-151", "IS-152"];
const TANKS = {
  station2: "محطة 2",
  is140: "تنكات IS-140",
  zs35: "تنكات ZS-35",
};
const TANK_KEY = "cpf2-tank-transfer-local-v1";
let TANK_MEM = null;

function loadTankChoices() {
  let raw = TANK_MEM;
  try { raw = window.localStorage.getItem(TANK_KEY) || raw; } catch (e) { /* in-memory */ }
  let saved = null;
  try { saved = raw ? JSON.parse(raw) : null; } catch (e) { saved = null; }
  const choices = {};
  /* نسخة الحالة 2: الأربعة رجعوا لمحطة 2، فاختيارات IS-140 القديمة
     المحلية قبل الرجوع ما ترجعش تخصمهم؛ أي دوس بعد كده محلي ويتحفظ. */
  const currentSaved = saved && saved.version === 2 ? saved : null;
  for (const name of TANK_WELLS) {
    const savedChoice = currentSaved && currentSaved.choices
      ? currentSaved.choices[name] : null;
    choices[name] = (savedChoice === "is140" || savedChoice === "zs35"
      || savedChoice === "station2") ? savedChoice : "station2";
  }
  return choices;
}
function saveTankChoices(choices) {
  TANK_MEM = JSON.stringify({ version: 2, choices });
  try { window.localStorage.setItem(TANK_KEY, TANK_MEM); } catch (e) { /* in-memory */ }
}
/* choice: "station2" | "is140" | "zs35" */
function setTankChoice(name, choice) {
  if (!TANK_WELLS.includes(name)) return;
  const choices = loadTankChoices();
  choices[name] = (choice === "is140" || choice === "zs35") ? choice : "station2";
  saveTankChoices(choices);
}
function tankWells() {
  return TANK_WELLS.map((n) => BY_NAME.get(n)).filter(Boolean);
}
function tankTotals() {
  const choices = loadTankChoices();
  const wells = tankWells();
  return {
    choices,
    is140: totalsFor(wells.filter((w) => choices[w.name] === "is140"
      && wellIsRunning(w) && !isOnBasin(w))),
    zs35: totalsFor(wells.filter((w) => choices[w.name] === "zs35"
      && wellIsRunning(w) && !isOnBasin(w))),
    station2: totalsFor(wells.filter((w) => choices[w.name] === "station2"
      && wellIsRunning(w) && !isOnBasin(w))),
  };
}

function tankChosenNames() {
  const choices = loadTankChoices();
  return TANK_WELLS.filter((n) => choices[n] === "is140" || choices[n] === "zs35");
}
/* حساب آبار محطة 2 والتنكات: التوتال قبل الخصم، مجموعتا التنكات،
   اللي على محطة 2، والمتبقي بعد خصم المختارين —
   الخصم شامل عدد الآبار والجروس وصافي الزيت. */
function stationDisplayWells() {
  const seen = new Set();
  return [...groupWells("station"), ...basinWells()].filter((w) => {
    if (seen.has(w.name)) return false;
    seen.add(w.name);
    return true;
  });
}
function stationTankAccounting() {
  const tt = tankTotals();
  const station = groupWells("station");
  const display = stationDisplayWells();
  return {
    tt,
    before: totalsFor(display),
    chosen: totalsFor(tankWells().filter((w) => tt.choices[w.name])),
    basinOn: totalsFor(basinOnWells()),
    basinReturned: totalsFor(basinReturnedWells()),
    remain: totalsFor(uniqueWells([
      ...station.filter((w) => tt.choices[w.name] !== "is140"
        && tt.choices[w.name] !== "zs35" && !isOnBasin(w) && wellIsRunning(w)),
      ...basinReturnedWells().filter(wellIsRunning),
    ])),
  };
}
/* الحساب العام بترتيب الخصم المعلن: كامل قوة المحطة قبل أي تحويل
   (جميع الآبار 68 بس؛ آبار الأحواض IS-414 وIS-413 وIS-22 برّه الحساب)،
   ناقص East/West
   المتحولة على 3، ناقص آبار التنكات المختارة اللي لسه ما اتخصمتش في
   خطوة East/West — اتحاد مجموعات فمفيش خصم مزدوج (الأربعة ضمن West
   الموسعة، فلو West اتحولت ما يتخصموش مرتين). */
function generalAccounting() {
  const east = transferGroupWells("east");
  const west = transferGroupWells("west");
  const beforeMap = new Map();
  for (const w of groupWells("all66")) {
    if (!beforeMap.has(w.name)) beforeMap.set(w.name, w);
  }
  /* بئر الأحواض الافتراضي اللي رجع للمحطة يرجع لكامل القوة والقوة
     الحالية؛ واللي لسه على حوض يفضل مخصوم بعدده وجروسه وزيته.
     وأي بئر واقفة — جروسها صفر في البيانات أو إيقاف باختيار المستخدم —
     برّه كامل القوة والقوة الحالية والتحميل بعددها وجروسها وزيتها،
     و«تشغيل» يرجّعها فيزيد الجروس وصافي الزيت بنفس أرقامها. */
  for (const w of basinReturnedWells()) {
    if (!beforeMap.has(w.name)) beforeMap.set(w.name, w);
  }
  const membershipWells = [...beforeMap.values()];
  const stoppedWells = membershipWells.filter((w) => !wellIsRunning(w) && !isReturnedNoRates(w));
  const beforeWells = membershipWells.filter((w) => wellIsRunning(w) && !isOnBasin(w));
  const movedMap = new Map();
  for (const w of [...east, ...west]) {
    if (isTransferred(w.name) && wellIsRunning(w) && !isOnBasin(w)) movedMap.set(w.name, w);
  }
  const tt = tankTotals();
  const chosen = tankWells().filter((w) => (tt.choices[w.name] === "is140"
    || tt.choices[w.name] === "zs35") && wellIsRunning(w) && !isOnBasin(w));
  const tankExtra = chosen.filter((w) => !movedMap.has(w.name));
  const afterEWWells = beforeWells.filter((w) => !movedMap.has(w.name));
  const finalWells = afterEWWells.filter((w) => tt.choices[w.name] !== "is140"
    && tt.choices[w.name] !== "zs35");
  const counted = (wells) => wells.filter((w) => wellIsRunning(w) && !isOnBasin(w));
  return {
    east: totalsFor(counted(east)), west: totalsFor(counted(west)),
    before: totalsFor(beforeWells),
    movedEW: totalsFor([...movedMap.values()]),
    afterEW: totalsFor(afterEWWells),
    chosen: totalsFor(chosen),
    tankExtra: totalsFor(tankExtra),
    final: totalsFor(finalWells),
    stopped: totalsFor(stoppedWells),
    stoppedNames: stoppedWells.map((w) => w.name),
    basinOn: totalsFor(basinOnWells()),
  };
}
const DEDUCTION_ORDER_NOTE = "ترتيب الخصم: كامل القوة الشغالة قبل أي تحويل (الواقفة واللي على حوض برّه)، " +
  "ناقص East/West المتحولة على 3، ناقص آبار التنكات المختارة اللي لسه ما اتخصمتش " +
  "في خطوة East/West — فمفيش خصم مزدوج، والخصم شامل عدد الآبار والجروس وصافي الزيت.";
function acctRow(label, t, cls) {
  return `<div class="acct-row ${cls || ""}">
      <span>${esc(label)}</span>
      <b>${t.count} بئر</b>
      <b>جروس ${fmt(t.bfpd)} BFPD</b>
      <b>زيت ${fmt(t.bopd)} BOPD</b></div>`;
}
/* برتشن حساب محطة 2 والتنكات — بيظهر في الرئيسية وصفحة تحويلات التنكات. */
function tankAccountingBlock() {
  const a = stationTankAccounting();
  const tt = a.tt;
  return `<section class="transfer-accounting tank-accounting" aria-label="حساب آبار محطة 2 والتنكات">
    <h3>حساب آبار محطة 2 بعد خصم التنكات</h3>
    ${acctRow("1) إجمالي آبار المحطة في العرض 33 (29 محطة شامل IS-375 وCS-17 وIS-377 صفر + 4 أحواض برّه المحطة)", a.before, "acct-before")}
    ${acctRow("2) مجموعة تنكات IS-140 — تتخصم من محطة 2", tt.is140, "acct-tank140")}
    ${acctRow("مجموعة تنكات ZS-35 — تتخصم من محطة 2", tt.zs35, "acct-tank35")}
    ${acctRow("آبار على أحواض — برّه قوة المحطة وكامل القوة والتحميل", a.basinOn, "acct-basin")}
    ${acctRow("على محطة 2 — داخل توتال محطة 2", tt.station2, "acct-station2")}
    ${acctRow("3) المتبقي الشغال داخل حساب محطة 2 بعد خصم التنكات والأحواض والواقفة", a.remain, "acct-remain")}
    <p class="note">${esc(DEDUCTION_ORDER_NOTE)}</p>
  </section>`;
}
function tankBadge(w) {
  const choice = w ? loadTankChoices()[w.name] : null;
  return choice ? ` <span class="badge badge-tank${choice === "station2" ? " badge-tank-station2" : ""}">${esc(TANKS[choice])}</span>` : "";
}

/* آبار على أحواض اللي حددها المستخدم افتراضيًا: IS-22 وIS-414 وIS-413
   وIS-375 وIS-293. زرار «على حوض» جنب كل آبار محطة 2 بس في برتشن
   جميع الآبار (مش جنب آبار CPF-3): الدوس يخفي البئر من جميع الآبار
   ويظهرها في برتشن الأحواض، ويخصم عددها وجروسها وصافي زيتها من توتال
   المحطة وقوتها الحالية وكامل قوتها والتحميل. «رجوع للمحطة» من برتشن
   الأحواض يرجّعها لجميع الآبار والحسابات. الاختيار محلي على جهاز اللي
   داس بس (localStorage) — مفيش كتابة في الشيت أو data.json. */
const BASIN_WELLS = ["IS-22", "IS-414", "IS-413", "IS-375", "IS-293"];
const BASIN_KEY = "cpf2-basin-local-v1";
let BASIN_MEM = null;
function basinWells() {
  return BASIN_WELLS.map((n) => BY_NAME.get(n)).filter(Boolean);
}
/* آبار محطة 2 اللي ليها زرار حوض: آبار المحطة الـ27 + آبار الأحواض
   الافتراضية اللي برّه مجموعة المحطة (IS-22 وIS-414 وIS-413 وIS-293).
   آبار CPF-3 وIS-99 والمتابعة ملهاش زرار حوض. */
function isStation2Well(w) {
  return !!w && ((w.groups || []).includes("station") || BASIN_WELLS.includes(w.name));
}
function loadBasinChoices() {
  let raw = BASIN_MEM;
  try { raw = window.localStorage.getItem(BASIN_KEY) || raw; } catch (e) { /* in-memory */ }
  let saved = null;
  try { saved = raw ? JSON.parse(raw) : null; } catch (e) { saved = null; }
  const savedChoices = (saved && saved.choices && typeof saved.choices === "object")
    ? saved.choices : {};
  const choices = {};
  for (const name of BASIN_WELLS) {
    choices[name] = savedChoices[name] === undefined ? true : !!savedChoices[name];
  }
  for (const [name, value] of Object.entries(savedChoices)) {
    /* اختيارات حوض قديمة لآبار CPF-3 (قبل قصر الزرار على محطة 2)
       ما تتطبقش، عشان ما تخصمش بئر ملهاش زرار رجوع في البرتشن. */
    if (isStation2Well(BY_NAME.get(name))) choices[name] = !!value;
  }
  return choices;
}
function saveBasinChoices(choices) {
  BASIN_MEM = JSON.stringify({ choices });
  try { window.localStorage.setItem(BASIN_KEY, BASIN_MEM); } catch (e) { /* in-memory */ }
}
function setBasinChoice(name, onBasin) {
  if (!isStation2Well(BY_NAME.get(name))) return;
  const choices = loadBasinChoices();
  choices[name] = !!onBasin;
  saveBasinChoices(choices);
  if (!onBasin) {
    /* «رجوع للمحطة» رجوع كامل: لو البئر كانت متحولة على محطة 3 أو
       مختارة لتنكات IS-140/ZS-35 ترجع لمحطة 2 وتظهر في جميع الآبار. */
    if (isTransferred(name)) applyTransfer([name], false);
    if (TANK_WELLS.includes(name)) setTankChoice(name, "station2");
  }
}
function isOnBasin(w) {
  return !!w && !!loadBasinChoices()[w.name];
}
function basinOnWells() {
  const choices = loadBasinChoices();
  return [...BY_NAME.values()].filter((w) => choices[w.name] && isStation2Well(w));
}
function basinReturnedWells() {
  const choices = loadBasinChoices();
  return basinWells().filter((w) => !choices[w.name]);
}
function basinBadge(w) {
  if (!w) return "";
  if (isOnBasin(w)) return ' <span class="badge badge-basin">على حوض</span>';
  return BASIN_WELLS.includes(w.name)
    ? ' <span class="badge badge-onstation">رجع للمحطة</span>' : "";
}
function basinButton(w) {
  if (!isStation2Well(w)) return "";
  const onBasin = isOnBasin(w);
  return `<button type="button" class="well-ctl-btn ctl-basin${onBasin && alarmOn() ? " is-lit" : ""}${onBasin ? " active" : ""}"
      data-basin-well="${esc(w.name)}" data-basin-choice="${onBasin ? "0" : "1"}" aria-pressed="${onBasin}">${onBasin ? "رجوع للمحطة" : "على حوض"}</button>`;
}


/* تشغيل/إيقاف كل بئر + مفتاح الألارم: اختيارات محلية على جهاز اللي
   داس بس (localStorage). أي بئر واقفة — جروسها صفر في آخر بيانات أو
   «إيقاف» باختيار المستخدم — تختفي من الآبار الشغالة وتتخصم من قوة
   المحطة وكامل القوة والتحميل بعددها وجروسها وصافي زيتها، و«تشغيل»
   يرجّعها فيزيد الجروس والزيت بنفس أرقامها. ببيانات 18 ديسمبر وبعد
   تحويل East الـ14 وIS-375 على حوض القوة الافتراضية 47 بئرًا شغالة.
   البئر الواقف في البيانات عليه لمبة حمرا وكلمة واقف، وإيقاف الألارم
   يطفي اللمبات والتوهج بس من غير ما يخفي الحالة. */
const RUN_KEY = "cpf2-well-run-local-v1";
const ALARM_KEY = "cpf2-alarm-local-v1";
let RUN_MEM = null, ALARM_MEM = null;
function loadRunChoices() {
  let raw = RUN_MEM;
  try { raw = window.localStorage.getItem(RUN_KEY) || raw; } catch (e) { /* in-memory */ }
  let saved = null;
  try { saved = raw ? JSON.parse(raw) : null; } catch (e) { saved = null; }
  return (saved && saved.choices && typeof saved.choices === "object") ? saved.choices : {};
}
/* IS-406 كان واقف إصلاح ورك أوفر ورجع اشتغل بتصحيح المستخدم
   2026-12-22، رغم إن بيانات 21 ديسمبر لسه جايباه صفر. يظهر شغال
   في قوة المحطة بعدده بس من غير أي معدلات مخترعة، والحالة دي
   بتتلغي لوحدها أول ما معدلاته تظهر أكبر من صفر فتدخل طبيعي. */
function isWorkoverReturned(w) {
  return !!w && w.name === "IS-406" && Number(w.bfpd || 0) === 0;
}
/* IS-377 (ISS-377) رجع تشغيل على محطة 2 في 2026-12-31 من غير
   معدلات (applyReturned377 فوق): طول ما جروسه صفر برّه القوة
   الحالية وكاملها والتحميل عددًا وجروسًا وزيتًا، حتى لو اتداس
   «تشغيل» محليًا، ويدخل طبيعيًا أول ما تظهر معدلاته أكبر من صفر. */
function workoverBadge(w) {
  return isWorkoverReturned(w)
    ? ' <span class="badge badge-workover">رجع من ورك أوفر، معدلاته لسه ما ظهرتش</span>' : "";
}
function wellIsRunning(w) {
  if (!w) return true;
  if (isNonProducing(w)) return false;
  if (isReturnedNoRates(w)) return false;
  const choices = loadRunChoices();
  if (choices[w.name] !== undefined) return !!choices[w.name];
  if (isWorkoverReturned(w)) return true;
  return Number(w.bfpd || 0) > 0;
}
function setWellRunning(name, running) {
  if (!BY_NAME.has(name)) return;
  const choices = loadRunChoices();
  choices[name] = !!running;
  RUN_MEM = JSON.stringify({ choices });
  try { window.localStorage.setItem(RUN_KEY, RUN_MEM); } catch (e) { /* in-memory */ }
}
function stoppedByChoiceNames() {
  const choices = loadRunChoices();
  return Object.keys(choices).filter((n) => choices[n] === false && BY_NAME.has(n));
}
function alarmOn() {
  /* الافتراضي المنشور من 2026-12-30: الألارم مطفي (لمبات/توهج
     بس، كلمة «واقف» وحسابات الواقف باقية). التشغيل اختيار محلي
     صريح على جهاز اللي داس بس. */
  migrateEastReturnOnce();
  let raw = ALARM_MEM;
  try { raw = window.localStorage.getItem(ALARM_KEY) || raw; } catch (e) { /* in-memory */ }
  return raw === "on";
}
function setAlarm(on) {
  ALARM_MEM = on ? "on" : "off";
  try { window.localStorage.setItem(ALARM_KEY, ALARM_MEM); } catch (e) { /* in-memory */ }
}
function isStoppedInData(w) {
  return !!w && Number(w.bfpd || 0) === 0 && !isWorkoverReturned(w)
    && !isReturnedNoRates(w);
}
function stoppedLamp(w) {
  if (isReturnedNoRates(w)) return returned377Badge(w);
  if (!isStoppedInData(w)) return "";
  const label = w.name === "IS-102" ? "واقف / عطل" : "واقف";
  return ` <span class="stopped-lamp${alarmOn() ? " is-lit" : " is-off"}" role="status"><i aria-hidden="true"></i>${label}</span>`;
}
function alarmSwitchHtml() {
  const on = alarmOn();
  return `<div class="alarm-switch" role="group" aria-label="الألارم تشغيل أو إيقاف">
    <span>الألارم</span>
    <button type="button" class="alarm-btn alarm-on${on ? " active" : ""}" data-alarm="1" aria-pressed="${on}">تشغيل</button>
    <button type="button" class="alarm-btn alarm-off${on ? "" : " active"}" data-alarm="0" aria-pressed="${!on}">إيقاف</button>
  </div>`;
}
function runButtons(w) {
  const running = isReturnedNoRates(w) ? true : wellIsRunning(w);
  const btn = (value, label, cls) => `<button type="button" class="well-run-btn ${cls}${running === value ? " active" : ""}"
      data-run-well="${esc(w.name)}" data-running="${value ? "1" : "0"}"
      aria-pressed="${running === value}" aria-label="${label} ${esc(w.name)}">${label}</button>`;
  return `<div class="well-run-choice" role="group" aria-label="تشغيل أو إيقاف ${esc(w.name)}">
    ${btn(true, "تشغيل", "run-on")}${btn(false, "إيقاف", "run-off")}</div>`;
}

/* زرار NP (غير منتج) جنب كل بئر محطة 2 ومحطة 3 (طلب المستخدم
   2026-12-29 ووافق «طبق برة»): الدوس يخفي البئر من جميع الآبار
   وقوائم المحطتين ويظهرها في صفحة «الآبار الغير منتجة» ويخصم
   عددها وجروسها وصافي زيتها من القوة الحالية وكامل القوة والتحميل،
   وزرار «منتج» هناك يرجّعها. الاختيار محلي على جهاز اللي داس بس
   (localStorage) ومش بيكتب في الشيت أو data.json أو عند حد تاني. */
const NP_KEY = "cpf2-nonproducing-local-v1";
let NP_MEM = null;
function loadNpChoices() {
  let raw = NP_MEM;
  try { raw = window.localStorage.getItem(NP_KEY) || raw; } catch (e) { /* in-memory */ }
  let saved = null;
  try { saved = raw ? JSON.parse(raw) : null; } catch (e) { saved = null; }
  return (saved && saved.choices && typeof saved.choices === "object") ? saved.choices : {};
}
function isNpEligible(w) {
  if (!w) return false;
  const g = w.groups || [];
  return g.includes("station") || g.includes("cpf3") || BASIN_WELLS.includes(w.name);
}
function isNonProducing(w) {
  return !!w && isNpEligible(w) && !!loadNpChoices()[w.name];
}
function setNonProducing(name, on) {
  const w = BY_NAME.get(name);
  if (!isNpEligible(w)) return;
  const choices = loadNpChoices();
  if (on) choices[name] = true; else delete choices[name];
  NP_MEM = JSON.stringify({ choices });
  try { window.localStorage.setItem(NP_KEY, NP_MEM); } catch (e) { /* in-memory */ }
}
function nonProducingWells() {
  return [...BY_NAME.values()].filter((w) => isNonProducing(w) && !isEastHidden(w.name))
    .sort((a, b) => (b.bopd || 0) - (a.bopd || 0));
}
function npBadge(w) {
  return isNonProducing(w) ? ' <span class="badge badge-np">NP غير منتج</span>' : "";
}
function npButton(w) {
  if (!isNpEligible(w)) return "";
  return isNonProducing(w)
    ? `<button type="button" class="well-ctl-btn ctl-producing" data-np-well="${esc(w.name)}" data-np-choice="0" aria-label="منتج ${esc(w.name)}">منتج</button>`
    : `<button type="button" class="well-ctl-btn ctl-np" data-np-well="${esc(w.name)}" data-np-choice="1" aria-label="NP غير منتج ${esc(w.name)}">NP</button>`;
}
function viewNonProducing() {
  const wells = nonProducingWells();
  const t = totalsFor(wells);
  return `<h2 class="section">الآبار الغير منتجة — ${fmtInt(wells.length)} بئر</h2>
  <p class="note">الآبار اللي دوست عليها NP (غير منتج) على جهازك بس، بيانات ${esc(DATA.meta.data_date_ar)}: مخفية من جميع الآبار وقوائم محطة 2 ومحطة 3، ومخصومة بعددها وجروسها وصافي زيتها من القوة الحالية وكامل القوة والتحميل. دوس «منتج» جنب أي بئر يرجّعها تاني للقوة. الاختيار محلي على جهاز اللي داس بس ومش بيكتب في الشيت أو data.json.</p>
  ${wells.length ? `${partitionBlock("إجمالي الغير منتجة المخصوم", t, "np")}
  <div class="unified-list">${wells.map(unifiedWellCard).join("")}</div>`
    : `<p class="empty">مفيش آبار غير منتجة. دوس NP جنب أي بئر محطة 2 أو محطة 3 وهتظهر هنا.</p>`}`;
}
function viewStrength() {
  const g = generalAccounting();
  const tab = state.strengthTab === "full" ? "full" : "current";
  const t = tab === "full" ? g.before : g.final;
  const chip = (key, label) => `<button type="button" class="unified-chip${tab === key ? " active" : ""}"
      data-strength-tab="${key}" aria-pressed="${tab === key}">${label}</button>`;
  const row = (label, bblDay) => {
    const cell = (hours) => `<td class="num"><b>${fmt(bblDay * 0.158987 * hours / 24, 2)}</b> م³<br>${fmt(bblDay * hours / 24, 1)} برميل</td>`;
    return `<tr><td class="well">${label}</td>${cell(1)}${cell(12)}${cell(24)}</tr>`;
  };
  return `<h2 class="section">قوة المحطة — ${tab === "full" ? "كامل القوة" : "القوة الحالية"} ${fmtInt(t.count)} بئر</h2>
  <p class="note">صفحة مختصرة لقوة المحطة ببيانات ${esc(DATA.meta.data_date_ar)}: الجروس وصافي الزيت بالمتر المكعب والبرميل في الساعة وفي 12 ساعة و24 ساعة. القوة الحالية بعد خصم الواقفة والأحواض وEast المتحولة والغير منتجة NP على جهازك، وكامل القوة قبل التحويلات. CS-17 صفر لحد ما تظهر بياناتها وبرّه العدد، وIS-377 (ISS-377) تشغيل على محطة 2 من غير معدلات وبرّه العدد والقوة طول ما جروسه صفر ويدخل طبيعيًا أول ما تظهر معدلاته.</p>
  <div class="unified-chips" role="group" aria-label="القوة الحالية أو كامل القوة">
    ${chip("current", `القوة الحالية (${fmtInt(g.final.count)})`)}
    ${chip("full", `كامل القوة (${fmtInt(g.before.count)})`)}
  </div>
  <div class="table-wrap"><table>
    <thead><tr><th></th><th class="num">في الساعة</th><th class="num">12 ساعة</th><th class="num">24 ساعة</th></tr></thead>
    <tbody>${row("الجروس", t.bfpd)}${row("صافي الزيت", t.bopd)}</tbody>
  </table></div>
  ${partitionBlock(tab === "full" ? "كامل قوة المحطة" : "قوة المحطة الحالية", t, "cpf2")}`;
}
function cmpClass(cmp) {
  if (!cmp) return "";
  if (cmp.includes("▲") || cmp.includes("صعود")) return "cmp-up";
  if (cmp.includes("▼") || cmp.includes("نزول") || cmp.includes("هبوط")) return "cmp-down";
  return "cmp-flat";
}

function cmpDiff(w) {
  if (!w.comparison) return null;
  const m = w.comparison.match(/([+-]?\d+(?:\.\d+)?)/);
  if (!m) return 0;
  const v = parseFloat(m[1]);
  return (w.comparison.includes("▼") && v > 0) ? -v : v;
}

/* ملخص القسم متقسم برتشن/كروت منظمة زي صفحة بيانات كل بئر لوحده:
   كل قيمة (عدد الآبار، الزيت، الجروس، المياه، الواتر كات، م³/ساعة)
   في خانة واضحة بعنوانها. الأرقام من إجماليات data.json كما هي. */
function partitionBlock(title, t, tone = "") {
  if (!t) return "";
  const card = (label, value, unit) => `<div class="card partition-card">
      <div class="label">${esc(label)}</div>
      <div class="value">${esc(value)}</div>
      <div class="unit">${esc(unit)}</div></div>`;
  return `<section class="partition ${tone ? "partition-" + tone : ""}">
    <h3 class="partition-title">${esc(title)}</h3>
    <div class="partition-grid">
      ${card("عدد الآبار", fmtInt(t.count), "بئر")}
      ${card("صافي الزيت", fmt(t.bopd), "BOPD")}
      ${card("الجروس", fmt(t.bfpd), "BFPD")}
      ${card("المياه", fmt(t.water), "برميل/يوم")}
      ${card("الواتر كات", t.wc === null || t.wc === undefined ? "—" : fmt(t.wc) + "%", "")}
      ${card("صافي الزيت م³/ساعة", fmt(t.bopd_m3h, 2), "م³ *1 ساعة")}
      ${card("الجروس م³/ساعة", fmt(t.bfpd_m3h, 2), "م³ *1 ساعة")}
    </div>
  </section>`;
}

/* علامة عرض جنب الاسم (data.json -> tag، من مصدر التصدير عشان تفضل مع
   المزامنة): IS-151 مميز بلون ومكتوب جنبه «مكتب 7». الاسم الأساسي
   والبيانات والإجماليات زي ما هي. */
function wellTagBadge(w) {
  return w && w.tag ? ` <span class="badge badge-well-tag">${esc(w.tag)}</span>` : "";
}
function wellHighlightClass(w) {
  return w && w.tag ? " well-highlight" : "";
}
function is99Badge(w) {
  return w && ((w.groups || []).includes("is99") || w.name === "IS-121" || w.name === "IS-125")
    ? ' <span class="badge badge-is99">تنكات IS-99</span>' : "";
}
function is7Badge(w) {
  return w && w.name === "IS-7"
    ? ' <span class="badge badge-is7">تنكات IS-7</span>' : "";
}

/* برتشن تنكات IS-99 وبرتشن تنكات IS-7 في تطبيق CPF2، قسمين منفصلين
   برّه قوة المحطة والتحميل. جنب كل بئر في البرتشنين دول بس زرارا
   «على تنك» و«على حوض» والحالة الحالية منورة: اللي يتحول على حوض
   معدلاته تتخصم من إجمالي مجموعته وعدد الشغالة على التنك، ولو رجع
   على تنك معدلاته وعدده يرجعوا. الافتراضي المنشور IS-120 وIS-125 رجعوا على التنك بطلب المستخدم 2026-12-29،
   وIS-102 واقف/عطل بمعدلات صفر ومخصوم. أي دوس محلي على جهاز اللي
   داس بس (localStorage) ومش بيكتب في الشيت أو data.json أو عند حد
   تاني. IS-7 بتاع المستخدم لوحده، مش CSS-7 بتاع محطة 3. */
const TANK_PARTITION_KEY = "cpf2-is99-is7-route-local-v1";
let TANK_PARTITION_MEM = null;
const TANK_PARTITION_DEFAULTS = {};
const TANK_PARTITION_VERSION = 2;
function tankPartitionWells(key) {
  if (key === "is7") return [BY_NAME.get("IS-7")].filter(Boolean);
  /* قائمة IS-99 تمانية بإضافة IS-121 زي تطبيق مجموعات التنكات
     بتصحيح المستخدم «ظبطها» 2026-12-22. IS-121 بتاع المستخدم
     مش CSS-121 بتاع محطة 3. */
  const wells = groupWells("is99").filter((w) => w.name !== "IS-125");
  const is121 = BY_NAME.get("IS-121");
  if (is121 && !wells.some((w) => w.name === "IS-121")) {
    const at = wells.findIndex((w) => w.name === "IS-120");
    wells.splice(at >= 0 ? at + 1 : wells.length, 0, is121);
  }
  /* IS-125 مضاف لمجموعة IS-99 تاسع آبارها بطلب المستخدم 2026-12-22،
     ورجع على التنك بطلب المستخدم 2026-12-29 فداخل في إجمالي
     المجموعة وعدد الشغالة على التنك. */
  const is125 = BY_NAME.get("IS-125");
  if (is125) wells.push(is125);
  return wells;
}
function tankPartitionNames() {
  return [...tankPartitionWells("is99"), ...tankPartitionWells("is7")]
    .map((w) => w.name);
}
function loadTankPartitionChoices() {
  let raw = TANK_PARTITION_MEM;
  try { raw = window.localStorage.getItem(TANK_PARTITION_KEY) || raw; } catch (e) { /* in-memory */ }
  let saved = null;
  try { saved = raw ? JSON.parse(raw) : null; } catch (e) { saved = null; }
  const savedChoices = (saved && saved.choices && typeof saved.choices === "object")
    ? saved.choices : {};
  const choices = {};
  for (const name of tankPartitionNames()) {
    choices[name] = (savedChoices[name] === "basin" || savedChoices[name] === "tank")
      ? savedChoices[name] : (TANK_PARTITION_DEFAULTS[name] || "tank");
  }
  /* رجوع IS-120 وIS-125 على التنك بطلب المستخدم 2026-12-29 يلغي أي
     اختيار حوض محفوظ قديم على الجهاز مرة واحدة، وبعدها الدوس المحلي
     يفضل شغال عادي. */
  if (!saved || saved.version !== TANK_PARTITION_VERSION) {
    choices["IS-120"] = "tank";
    choices["IS-125"] = "tank";
  }
  return choices;
}
function setTankPartitionChoice(name, choice) {
  if (!tankPartitionNames().includes(name)) return;
  const choices = loadTankPartitionChoices();
  choices[name] = choice === "basin" ? "basin" : "tank";
  TANK_PARTITION_MEM = JSON.stringify({ version: TANK_PARTITION_VERSION, choices });
  try { window.localStorage.setItem(TANK_PARTITION_KEY, TANK_PARTITION_MEM); } catch (e) { /* in-memory */ }
}
function tankPartitionRoute(w) {
  return w ? (loadTankPartitionChoices()[w.name] || null) : null;
}
function tankPartitionActiveWells(key) {
  return tankPartitionWells(key).filter((w) =>
    tankPartitionRoute(w) === "tank" && wellIsRunning(w));
}
function tankPartitionTotals(key) {
  return totalsFor(tankPartitionActiveWells(key));
}
function tankPartitionBadge(w) {
  const route = tankPartitionRoute(w);
  if (!route) return "";
  return route === "basin"
    ? ' <span class="badge badge-basin">على حوض</span>'
    : ' <span class="badge badge-on-tank">على تنك</span>';
}
function tankPartitionButtons(w) {
  const route = tankPartitionRoute(w);
  if (!route) return "";
  const btn = (value, label, cls) => `<button type="button"
      class="well-ctl-btn ${cls}${route === value ? " active" : ""}"
      data-tank-partition-well="${esc(w.name)}" data-tank-partition-choice="${value}"
      aria-pressed="${route === value}">${label}</button>`;
  return `<div class="well-controls tank-partition-controls" role="group"
      aria-label="حالة ${esc(w.name)} على تنك أو على حوض">
    ${btn("tank", "على تنك", "ctl-on-tank")}${btn("basin", "على حوض", "ctl-basin")}</div>`;
}
/* آبار تنكات IS-99 وIS-7 اللي على حوض دلوقتي: بتظهر في برتشن الأحواض بكل بياناتها وزرايرها، بس خصمها
   من إجمالي مجموعتها مش من قوة المحطة لأنها برّه القوة أصلًا. */
function tankPartitionBasinWells() {
  return [...tankPartitionWells("is99"), ...tankPartitionWells("is7")]
    .filter((w) => tankPartitionRoute(w) === "basin");
}
function tankPartitionSection(key) {
  const wells = tankPartitionWells(key);
  const active = tankPartitionActiveWells(key);
  const t = totalsFor(active);
  const title = key === "is7" ? "تنكات IS-7" : "تنكات IS-99";
  const deducted = wells.filter((w) => !active.includes(w));
  const deductedText = deducted.map((w) => tankPartitionRoute(w) === "basin"
    ? `${w.name} على حوض` : `${w.name} واقف/عطل`).join(" و");
  const cards = wells.map((w, i) => {
    const route = tankPartitionRoute(w);
    const counted = active.includes(w);
    return `<article class="unified-well tank-partition-well${counted ? "" : " is-deducted"}">
      <div class="unified-well-head">
        <span class="well-serial" aria-label="تسلسل ${i + 1}">${i + 1}</span>
        <button type="button" class="unified-well-name" data-well-card="${esc(w.name)}">${esc(w.name)}</button>
        ${stoppedLamp(w)}${tankPartitionBadge(w)}
        <span class="unified-badges"><span class="badge ${key === "is7" ? "badge-is7" : "badge-is99"}">${esc(title)}</span></span>
      </div>
      <div class="unified-rates">
        <span>الجروس <b>${fmt(w.bfpd)}</b> BFPD</span>
        <span>صافي الزيت <b>${fmt(w.bopd)}</b> BOPD</span>
        <span>المياه <b>${fmt(w.water)}</b></span>
        <span>الواتر كات <b>${w.wc === null || w.wc === undefined ? "—" : fmt(w.wc) + "%"}</b></span>
        <span>الحرارة <b>${w.temp === null || w.temp === undefined ? "—" : fmt(w.temp, 0) + "°"}</b></span>
        <span>سيكل البخار <b>${fmtInt(w.steam)}</b></span>
        <span>الحالة <b>${esc(w.status || "—")}</b></span>
      </div>
      ${tankPartitionButtons(w)}
      <p class="note tank-partition-state">${route === "basin"
        ? "على حوض — معدلاته مخصومة من إجمالي المجموعة وعدد الشغالة على التنك، ودوس «على تنك» يرجّعها."
        : counted ? "على تنك وشغال — داخل في إجمالي المجموعة وعدد الشغالة على التنك."
        : "على تنك بس واقف/عطل — معدلاته صفر ومخصوم من الإجمالي والعدد لحد ما يشتغل."}
        أي دوس محلي على جهاز اللي داس بس.</p>
    </article>`;
  }).join("");
  return `<section class="tank-partition tank-partition-${key}" aria-label="برتشن ${esc(title)}">
    <div class="well-group-head">
      <h3>برتشن ${esc(title)} — ${fmtInt(t.count)} بئر شغالة على التنك</h3>
      <span class="well-group-total">جروس ${fmt(t.bfpd)} BFPD · صافي زيت ${fmt(t.bopd)} BOPD</span>
    </div>
    <p class="note">قسم منفصل برّه قوة المحطة والتحميل، بيانات ${esc(DATA.meta.data_date_ar)}.
      العدد الظاهر هو الشغالة على التنك فعليًا وبيتغير مع التحويل والوقوف والرجوع${deductedText ? `؛ والمخصوم دلوقتي ${esc(deductedText)}` : ""}.</p>
    <div class="unified-list">${cards}</div>
    ${partitionBlock(`إجمالي ${title} — الشغالة على التنك بس`, t, key)}
  </section>`;
}
function viewTankPartition(key) {
  const title = key === "is7" ? "تنكات IS-7" : "تنكات IS-99";
  return `<h2 class="section">برتشن ${esc(title)}</h2>
  ${tankPartitionSection(key)}`;
}

function wellsTable(wells, opts = {}) {
  if (!wells.length) return `<p class="empty">لا توجد آبار للعرض.</p>`;
  const stationKey = (w) => (w.station === "CPF-3" ? "cpf3" : "cpf2");
  const rows = wells.map((w, i) => `<tr class="clickable${opts.colorStation ? " station-" + stationKey(w) : ""}${wellHighlightClass(w)}" data-well="${esc(w.name)}">
      <td>${i + 1}</td>
      <td class="well">${esc(w.name)}${stoppedLamp(w)}${workoverBadge(w)}${basinBadge(w)}${tankPartitionBadge(w)}${isTransferred(w.name) ? ' <span class="badge badge-transferred">متحول</span>' : ""}</td>
      ${opts.station ? `<td><span class="badge${opts.colorStation ? " badge-" + stationKey(w) : ""}">${esc(w.station)}</span></td>` : ""}
      <td class="num">${fmt(w.bfpd)}</td>
      <td class="num"><b>${fmt(w.bopd)}</b></td>
      <td class="num">${fmt(w.water)}</td>
      <td class="num">${w.wc === null ? "—" : fmt(w.wc) + "%"}</td>
      <td class="${cmpClass(w.comparison)}">${esc(w.comparison || "—")}</td>
    </tr>`).join("");
  return `<div class="table-wrap"><table>
    <thead><tr>
      <th>م</th><th>البئر</th>${opts.station ? "<th>المحطة</th>" : ""}
      <th class="num">الجروس BFPD</th><th class="num">صافي الزيت BOPD</th>
      <th class="num">المياه</th><th class="num">الواتر كات</th><th>المقارنة</th>
    </tr></thead><tbody>${rows}</tbody></table></div>`;
}


/* مؤشر «القوة الحالية للمحطة»: بيجاوب صراحة المحطة شغالة بكامل قوتها
   ولا بعد التحويلات، من نفس generalAccounting وحالة East/West والتنكات
   الفعالة على الجهاز ده. في الخارجي الحالة الافتراضية من الشيت، وأي
   تعديل East/West أو اختيار تنك محلي على الجهاز بس؛ المؤشر بيقول مصدر
   الحالة ومش بيغيّر الافتراضي. */
function currentPowerState() {
  const g = generalAccounting();
  const east = directionTransferState("east");
  const west = directionTransferState("west");
  const tt = tankTotals();
  const local = loadLocalTransfer();
  const localOverrides = Object.keys(local.overrides || {})
    .filter((name) => BY_NAME.has(name)).length;
  const tankChosen = tt.is140.count + tt.zs35.count;
  const deductedCount = g.before.count - g.final.count;
  const isFull = deductedCount === 0;
  const source = (localOverrides || tankChosen)
    ? "تعديلات محلية على الجهاز ده فوق الحالة الافتراضية"
    : "الحالة الافتراضية: East الـ14 كلها على 3 (الـ12 الأصلية وCSS-327 وCSS-322)، والأربعة على محطة 2، وIS-375 وIS-293 على أحواض";
  return { g, east, west, tt, isFull, deductedCount, source };
}
/* بطاقة القوة مفنطة زي الداخلي: فوق جروس المحطة وصافي زيتها في
   الساعة، وآبار محطة 2 الشغالة بعددها ومعدلاتها، وآبار محطة 3
   متقسمة West على محطة 2 وEast الـ14 تحويل على محطة 3
   (الـ12 الأصلية وCSS-327 وCSS-322)، وتحت قوة المحطة الحالية والواقفة
   المخصومة بأسمائها. الأعداد والمعدلات حية من الحالة الفعالة:
   الافتراضي ببيانات 18 ديسمبر 47 بئرًا شغالة بعد East الـ14 على 3
   وIS-375 على حوض وخصم الواقفة، وأي دوس محلي بس. */
function currentPowerBlock() {
  const s = currentPowerState();
  const g = s.g;
  const full = g.before;
  const current = g.final;
  const barrelM3 = 0.158987;
  const currentM3 = current.bopd * barrelM3;
  const retained = full.bopd ? (current.bopd / full.bopd) * 100 : 100;
  const tt = s.tt;
  const tankDeducted = (name) => tt.choices[name] === "is140" || tt.choices[name] === "zs35";
  const counted = (wells) => wells.filter((w) => wellIsRunning(w) && !isOnBasin(w));
  const stationFinal = totalsFor(uniqueWells([
    ...groupWells("station").filter((w) => !isTransferred(w.name)
      && !tankDeducted(w.name) && wellIsRunning(w) && !isOnBasin(w)),
    ...basinReturnedWells().filter(wellIsRunning),
  ]));
  const westAll = totalsFor(counted(groupWells("west")));
  const westActive = totalsFor(counted(activeWells("west")));
  const westMoved = totalsFor(counted(groupWells("west").filter((w) => isTransferred(w.name))));
  const eastActive = totalsFor(counted(activeWells("east")));
  /* آبار محطة 3 الظاهرة على محطة 2 بس: West اللي على 2 + East اللي
     رجعت CPF2. East المتحولة على CPF3 بياناتها ومعدلاتها مخفية من
     بطاقة القوة ومش داخلة القوة الحالية. */
  const cpf3Visible = totalsFor(uniqueWells([
    ...counted(activeWells("west")), ...counted(activeWells("east"))]));
  const eastHidden = eastHiddenWells();
  const visibleStoppedNames = g.stoppedNames.filter((n) => !isEastHidden(n));
  const rates = (t) => `جروس ${fmt(t.bfpd)} BFPD · صافي زيت ${fmt(t.bopd)} BOPD`;
  const row = (label, t, cls) => `<div class="power-row ${cls || ""}">
      <span class="power-row-label">${esc(label)}</span>
      <span class="power-row-rates">${esc(rates(t))}</span>
    </div>`;
  const westLabel = s.west.moved === 0
    ? `West الشغالة على محطة 2 = ${fmtInt(westActive.count)} من ${fmtInt(s.west.total)} بئر`
    : s.west.active === 0
      ? `West الشغالة تحويل على محطة 3 = ${fmtInt(westMoved.count)} من ${fmtInt(s.west.total)} بئر`
      : `West الشغالة = ${fmtInt(westAll.count)} من ${fmtInt(s.west.total)} بئر (${fmtInt(westActive.count)} على محطة 2 و${fmtInt(westMoved.count)} على محطة 3)`;
  const eastLabel = s.east.active === 0
    ? `East الـ${fmtInt(s.east.total)} متحولة على CPF3 — بياناتها مخفية ومش داخلة القوة`
    : s.east.moved === 0
      ? `East الشغالة على CPF2 = ${fmtInt(eastActive.count)} من ${fmtInt(s.east.total)} بئر`
      : `East الشغالة على CPF2 = ${fmtInt(eastActive.count)} بئر · و${fmtInt(eastHidden.length)} متحولة على CPF3 مخفية`;
  const eastRow = s.east.active === 0
    ? `<div class="power-row power-row-east is-east-hidden">
        <span class="power-row-label">${esc(eastLabel)}</span>
        <span class="power-row-rates">العدد والأسماء بس في برتشن الربط تحت</span>
      </div>`
    : row(eastLabel, eastActive, "power-row-east");
  const headline = s.isFull
    ? "المحطة شغالة بكامل قوتها"
    : "المحطة شغالة بعد التحويلات";
  const compactParts = [];
  if (s.east.moved) compactParts.push(`East ${fmtInt(s.east.moved)} على 3`);
  if (s.west.moved) compactParts.push(`West ${fmtInt(s.west.moved)} على 3`);
  if (tt.is140.count) compactParts.push(`IS-140 ${fmtInt(tt.is140.count)} مخصومة`);
  if (tt.zs35.count) compactParts.push(`ZS-35 ${fmtInt(tt.zs35.count)} مخصومة`);
  if (!compactParts.length) compactParts.push("مفيش خصم تحويلات");
  if (visibleStoppedNames.length) compactParts.push(`الواقفة الظاهرة ${fmtInt(visibleStoppedNames.length)} مخصومة من القوة`);
  compactParts.push(`كامل القوة الشغالة ${fmtInt(full.count)} بئر`);
  compactParts.push(`الحالي ${fmt(retained)}% من زيت كامل القوة`);
  return `<section class="current-power ${s.isFull ? "is-full" : "is-after"}" aria-label="القوة الحالية للمحطة">
    <div class="power-top">
      <div class="power-head">
        <span class="current-power-kicker">القوة الحالية للمحطة</span>
        <strong>${headline}</strong>
        ${s.deductedCount ? `<span class="power-deducted-badge">${fmtInt(s.deductedCount)} بئر مخصومة</span>` : ""}
      </div>
      <div class="power-count"><b>${fmtInt(current.count)}</b><span>بئر شغالة</span></div>
    </div>
    <div class="power-hourly" aria-label="جروس المحطة وصافي الزيت في الساعة">
      <div class="power-hourly-tile">
        <span>جروس المحطة في الساعة</span>
        <b>${fmt(current.bfpd_m3h, 2)} م³/ساعة</b>
        <small>${fmt(current.bfpd / 24)} برميل/ساعة</small>
      </div>
      <div class="power-hourly-tile">
        <span>صافي الزيت في الساعة</span>
        <b>${fmt(current.bopd_m3h, 2)} م³/ساعة</b>
        <small>${fmt(current.bopd / 24)} برميل/ساعة</small>
      </div>
    </div>
    <div class="power-breakdown">
      ${row(`آبار محطة 2 الشغالة = ${fmtInt(stationFinal.count)} بئر`, stationFinal, "power-row-station")}
      <div class="power-row power-row-cpf3-head">
        <span class="power-row-label">آبار محطة 3 الشغالة الظاهرة على CPF2 = ${fmtInt(cpf3Visible.count)} بئر</span>
        <span class="power-row-rates">${esc(rates(cpf3Visible))}</span>
      </div>
      ${row(westLabel, s.west.active ? westActive : westAll, "power-row-west")}
      ${eastRow}
      <div class="power-row power-row-total">
        <span class="power-row-label">قوة المحطة الشغالة = ${fmtInt(current.count)} بئر</span>
        <span class="power-row-rates">جروس ${fmt(current.bfpd)} BFPD · صافي زيت ${fmt(current.bopd)} BOPD · ${fmt(currentM3)} م³ في 24 ساعة</span>
      </div>
    </div>
    ${visibleStoppedNames.length ? `<p class="power-stopped-line">الآبار الواقفة الظاهرة المخصومة من القوة (${fmtInt(visibleStoppedNames.length)}): ${esc(visibleStoppedNames.join(" و"))} — جروسها وزيتها برّه القوة، و«تشغيل» يرجّع أي بئر منها.</p>` : ""}
    <p class="power-compact-line">${esc(compactParts.join(" · "))} · ${esc(s.source)} · أي دوس محلي على جهاز اللي داس بس.</p>
  </section>`;
}

function summaryCard(title, t, tone) {
  return partitionBlock(title, t, tone);
}

/* الرئيسية مصفاة زي الداخلي: بطاقة القوة المفنطة فوق، ثم بطاقات
   الأقسام مرة واحدة من غير برتشنات متكررة، وأعلى الآبار وأكبر
   التغيرات. التفاصيل في صفحاتها. */
function sectionCard(href, tone, title, sub, value, unit) {
  return `<a class="section-card tone-${tone}" href="${href}">
      <span class="section-card-text"><b>${esc(title)}</b><small>${esc(sub)}</small></span>
      <span class="section-card-value">${esc(value)}${unit ? ` <small>${esc(unit)}</small>` : ""}</span>
      <span class="section-card-open" aria-hidden="true">افتح ‹</span>
    </a>`;
}

/* تنظيم فولدرات زي تقسيم اللاب (2026-12-23): تنظيم عرض بس،
   من غير أي تغيير في الداتا أو الحسابات أو حالات الآبار أو
   إدخالات أي زائر المحلية. كل فولدر يفتح على برتشناته، وجنب كل
   برتشن عدده الشغال فعليًا من نفس دوال الحساب الحالية، فيتغير
   مع التحويل والوقوف والرجوع على جهاز اللي داس بس. */
function folderCard(route, tone, title, sub, value, unit) {
  return `<a class="folder-card tone-${tone}" href="#/${route}">
    <span class="folder-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg></span>
    <span class="section-card-text"><b>${esc(title)}</b><small>${esc(sub)}</small></span>
    <span class="section-card-value">${esc(value)}${unit ? ` <small>${esc(unit)}</small>` : ""}</span>
    <span class="section-card-open" aria-hidden="true">افتح الفولدر ‹</span>
  </a>`;
}
function folderLegend() {
  return `<div class="folder-legend" aria-label="دليل الألوان">
    <span><i class="legend-dot is-running"></i>أخضر شغال</span>
    <span><i class="legend-dot is-stopped"></i>أحمر واقف</span>
    <span><i class="legend-dot is-basin"></i>برتقالي على حوض</span>
    <span><i class="legend-dot is-station3"></i>دهبي محطة 3</span>
  </div>`;
}
function folderGrid() {
  const g = generalAccounting();
  const basinCount = basinOnWells().length + tankPartitionBasinWells().length;
  const field = blockProductionTotals(rawBlockWellsAll(), blocksData().date);
  return `<div class="folder-grid">
    ${folderCard("folder-station", "green", "شغل المحطة",
      "جميع الآبار وCPF2 ومحطة 3 وEast/West والتحميل وحساب الاحتياطي",
      fmtInt(g.final.count), "بئر شغالة")}
    ${folderCard("folder-tanks", "teal", "التنكات والأحواض",
      `IS-99 وIS-7 ومعدلات ومجموعات التنكات والأحواض وIS-140 وZS-35`,
      fmtInt(tankPartitionTotals("is99").count + tankPartitionTotals("is7").count), "على التنك")}
    ${folderCard("folder-field", "gold", "الحقل",
      "البلوكات ومعدلات انتاج الحقل وأفضل 30 وتوتال المتابعة",
      fmtInt(field.count), "بئر شغالة")}
  </div>${folderLegend()}`;
}
function folderHead(title, sub) {
  return `<p><a class="back" href="#/overview">← رجوع للرئيسية والفولدرات</a></p>
  <h2 class="section">📁 ${esc(title)}</h2>
  <p class="page-sub">${esc(sub)} · بيانات ${esc(DATA.meta.data_date_ar)} · أي دوس محلي على جهاز اللي داس بس.</p>
  ${folderLegend()}`;
}
function viewFolderStation() {
  const g = generalAccounting();
  const all = unifiedWells();
  const running = all.filter(wellIsRunning).length;
  const east = directionTransferState("east");
  const west = directionTransferState("west");
  const currentM3 = g.final.bopd * BARREL_M3;
  return `${folderHead("شغل المحطة", "آبار المحطة والتحويلات والتحميل وحساب الاحتياطي")}
  <div class="section-grid">
    ${sectionCard("#/all", "green", `جميع الآبار (${fmtInt(running)})`,
      `${fmtInt(running)} شغالة محسوبة ظاهرة · قوة المحطة ${fmtInt(g.final.count)} بئر`,
      fmt(g.final.bopd), "BOPD")}
    ${sectionCard("#/cpf2", "green", "آبار CPF2",
      "آبار المحطة 33 في العرض ولوح SRP وتنكات IS-99 وIS-7 والأحواض",
      fmt(totalsFor(groupWells("station")).bopd), "BOPD")}
    ${sectionCard("#/station3", "gold", `محطة 3 (${fmtInt(destinationWells("station3").length)})`,
      `East ${fmtInt(east.moved)} على CPF3 و${fmtInt(east.active)} على CPF2 · West ${fmtInt(west.active)} على CPF2 و${fmtInt(west.moved)} على CPF3`,
      fmtInt(destinationWells("station3").length), "متحولة")}
    ${sectionCard("#/all", "east", `East / West`,
      `East ${fmtInt(east.total)} · West ${fmtInt(west.total)} · التحويل والرجوع من جميع الآبار وبرتشن الربط`,
      `${fmtInt(east.active + west.active)}`, "على CPF2")}
    ${sectionCard("#/strength", "green", "قوة المحطة",
      "الجروس وصافي الزيت م³ وبرميل في الساعة و12 و24 ساعة",
      fmt(g.final.bopd * 0.006624, 2), "م³/ساعة صافي")}
    ${sectionCard("#/nonproducing", "east", `الآبار الغير منتجة (${fmtInt(nonProducingWells().length)})`,
      "NP غير منتج · مخصومة من القوة · زرار منتج يرجّعها",
      fmtInt(nonProducingWells().length), "بئر")}
    ${sectionCard("#/loading", "green", "التحميل",
      "متر مكعب في 24 ساعة بعد التحويلات · العداد والألارم والبطاقات",
      fmt(currentM3), "م³")}
    ${sectionCard("#/reserve", "teal", "حساب الاحتياطي",
      "مقاسات الاستورج وبلوف التريتينج والمأخوذ من الاحتياطي",
      fmt(cpf2Rates().net, 2), "م³/ساعة صافي")}
  </div>
  <h3 class="sub home-sub">وجهات التحويل</h3>
  ${destinationCards()}
  ${eastLinkageBlock()}`;
}
function viewFolderTanks() {
  const basinCount = basinOnWells().length + tankPartitionBasinWells().length;
  const basinTotals = totalsFor(basinOnWells());
  return `${folderHead("التنكات والأحواض", "مجموعات التنكات ومعدلاتها وآبار الأحواض ووجهات التنكات")}
  <div class="section-grid">
    ${sectionCard("#/tank-is99", "is99", `تنكات IS-99 (${fmtInt(tankPartitionTotals("is99").count)})`,
      "الشغالة على التنك فعليًا · IS-120 وIS-125 رجعوا على التنك",
      fmt(tankPartitionTotals("is99").bopd), "BOPD")}
    ${sectionCard("#/tank-is7", "is7", `تنكات IS-7 (${fmtInt(tankPartitionTotals("is7").count)})`,
      "IS-7 لوحده على تنك · برّه قوة المحطة والتحميل",
      fmt(tankPartitionTotals("is7").bopd), "BOPD")}
    ${sectionCard("#/tank-groups", "teal", `معدلات التنكات (${fmtInt(TANK_GROUPS.length)})`,
      "Group-7 وGroup-102 وGroup-zs-35 · المعدلات وBBL",
      tankGroupsTotalBbl() === null ? "3" : fmt(tankGroupsTotalBbl()),
      tankGroupsTotalBbl() === null ? "مجموعات" : "BBL")}
    ${namedTankGroupsHomeCard()}
    ${sectionCard("#/basins", "teal", `آبار على أحواض (${fmtInt(basinCount)})`,
      `${fmtInt(basinOnWells().length)} من المحطة و${fmtInt(tankPartitionBasinWells().length)} من IS-99/IS-7 على حوض ومخصومة من إجمالياتها`,
      fmt(basinTotals.bopd), "BOPD")}
    ${sectionCard("#/tank-is140", "teal", `تنكات IS-140 (${fmtInt(destinationWells("is140").length)})`,
      destinationWells("is140").length ? "آبار متحولة ظاهرة بكل بياناتها" : "فاضية — مفيش تحويل",
      fmtInt(destinationWells("is140").length), "متحولة")}
    ${sectionCard("#/tank-zs35", "teal", `تنكات ZS-35 (${fmtInt(destinationWells("zs35").length)})`,
      destinationWells("zs35").length ? "آبار متحولة ظاهرة بكل بياناتها" : "فاضية — مفيش تحويل",
      fmtInt(destinationWells("zs35").length), "متحولة")}
  </div>`;
}
function viewFolderField() {
  const field = blockProductionTotals(rawBlockWellsAll(), blocksData().date);
  const followRunning = followListWells().filter((w) => followIsRunning(w)).length;
  return `${folderHead("الحقل", "البلوكات وإنتاج الحقل وأفضل الآبار والمتابعة")}
  <div class="section-grid">
    ${blocksHomeCard()}
    ${sectionCard("#/blocks", "gold", "معدلات انتاج الحقل",
      `${fmtInt(field.count)} بئر شغالة حاليًا · جروس ${fmt(field.bfpd)} BFPD · التفاصيل والمؤشرات في البلوكات`,
      fmt(field.bopd), "BOPD")}
    ${sectionCard("#/top30", "srp", "أفضل 30",
      "قائمة واحدة كاملة على بعضها من غير تصنيف محطة 2 و3",
      "30", "بئر")}
    ${sectionCard("#/follow", "green", `توتال آبار المتابعة (${fmtInt(followRunning)})`,
      `${fmtInt(followRunning)} تعمل من ${fmtInt(followListWells().length)} بئر متابعة · مغلق ${fmtInt(followClosedWells().length)}`,
      fmt(followTotals().bopd), "BOPD")}
  </div>`;
}
/* التنظيم الجديد زي الداخلي: برتشن واحد يضم جميع الآبار الظاهرة على
   محطة 2 (53 ببيانات 18 ديسمبر بعد إخفاء الـ5 اللي على أحواض من
   البرتشن وظهورهم في برتشن الأحواض)، وجنب كل بئر تسلسل وأزرار
   التحويل والتنك والتشغيل/الإيقاف، وزرار «على حوض» لآبار محطة 2 بس.
   اللي يتحول على
   محطة 3 أو تنكات IS-140 أو ZS-35 يختفي من هنا ويبان بكل بياناته
   في صفحة وجهته، وبرتشن الوجهة يضيء طول ما عليه آبار ويطفي لو فاضي.
   آبار 3 بالدهبي وكلمة East بالبرتقالي وWest بالأزرق. كل دوس محلي. */
function destinationWells(dest) {
  /* اللي على حوض يبان في برتشن الأحواض بس، مش في صفحة وجهة تانية. */
  if (dest === "station3") return transferredWells().filter((w) => !isOnBasin(w) && !isNonProducing(w));
  const choices = loadTankChoices();
  return tankWells().filter((w) => choices[w.name] === dest && !isOnBasin(w));
}
const DESTINATIONS = [
  { key: "station3", route: "station3", title: "صفحة محطة 3", tone: "dest-station3" },
  { key: "is140", route: "tank-is140", title: "صفحة تنكات IS-140", tone: "dest-is140" },
  { key: "zs35", route: "tank-zs35", title: "صفحة تنكات ZS-35", tone: "dest-zs35" },
];
function destinationCards() {
  const on = alarmOn();
  return `<div class="destination-grid" aria-label="صفحات وجهات التحويل">
    ${DESTINATIONS.map((d) => {
      const wells = destinationWells(d.key);
      /* East المتحولة على CPF3: العدد بس هنا، من غير أي معدلات؛
         معدلات الكارت للآبار الظاهرة التانية بس لو فيه. */
      const hiddenEast = d.key === "station3"
        ? wells.filter((w) => isEastHidden(w.name)) : [];
      const visible = wells.filter((w) => !isEastHidden(w.name));
      const t = totalsFor(visible.filter((w) => wellIsRunning(w) && !isOnBasin(w)));
      const lit = wells.length > 0;
      const parts = [];
      if (hiddenEast.length) parts.push(`${fmtInt(hiddenEast.length)} بئر East متحولة على CPF3 — بياناتهم مخفية`);
      if (visible.length) parts.push(`${fmtInt(visible.length)} بئر متحولة ظاهرة · الشغالة ${fmtInt(t.count)} · زيت ${fmt(t.bopd)} BOPD · جروس ${fmt(t.bfpd)} BFPD`);
      return `<a class="destination-card ${d.tone} ${lit ? "is-lit" : "is-dim"}${lit && on ? " alarm-lit" : ""}" href="#/${d.route}">
        <span class="destination-lamp" aria-hidden="true"></span>
        <span class="destination-text"><b>${esc(d.title)}</b>
        <small>${lit ? esc(parts.join(" · ")) : "فاضية — مفيش تحويل"}</small></span>
        <span class="destination-open" aria-hidden="true">افتح ‹</span></a>`;
    }).join("")}
  </div>`;
}
function unifiedWells() {
  const seen = new Set();
  const tankChosen = new Set(tankChosenNames());
  return [...groupWells("all66"), ...basinWells()].filter((w) => {
    if (seen.has(w.name)) return false;
    seen.add(w.name);
    /* اللي على حوض مخفي من جميع الآبار وبيبان في برتشن الأحواض. */
    return !isTransferred(w.name) && !tankChosen.has(w.name) && !isOnBasin(w) && !isNonProducing(w);
  }).sort((a, b) => (b.bopd || 0) - (a.bopd || 0));
}
function wellSourceBadge(w) {
  const dir = wellDirection(w);
  if (isReturned377(w)) {
    return `<span class="badge badge-cpf2">محطة 2</span> <span class="badge badge-dir-west">West</span>`;
  }
  if (w.station === "CPF-3" || dir) {
    return `<span class="badge badge-cpf3-gold">آبار 3</span>${dir ? ` <span class="badge badge-dir-${dir}">${dir === "east" ? "East" : "West"}</span>` : ""}`;
  }
  if (BASIN_WELLS.includes(w.name)) return `<span class="badge badge-cpf2">محطة 2</span>`;
  return `<span class="badge badge-cpf2">محطة 2</span>`;
}
function wellControlButtons(w) {
  const parts = [runButtons(w)];
  if (isEastName(w.name)) {
    /* بئر East الظاهرة على CPF2: زراير الربط CPF2 أخضر منور وCPF3
       أحمر جنبها على طول، ودوس CPF3 يخفيها تاني. */
    parts.push(eastStationButtons(w.name));
  } else if (wellDirection(w) && !isTransferred(w.name)) {
    parts.push(`<button type="button" class="well-ctl-btn ctl-station3" data-transfer-well="${esc(w.name)}" data-to="1">تحويل على محطة 3</button>`);
  }
  if (TANK_WELLS.includes(w.name)) {
    parts.push(`<button type="button" class="well-ctl-btn ctl-is140" data-tank-well="${esc(w.name)}" data-tank-choice="is140">تنكات IS-140</button>`);
    parts.push(`<button type="button" class="well-ctl-btn ctl-zs35" data-tank-well="${esc(w.name)}" data-tank-choice="zs35">تنكات ZS-35</button>`);
  }
  parts.push(basinButton(w));
  parts.push(npButton(w));
  return `<div class="well-controls">${parts.join("")}</div>`;
}
function unifiedWellCard(w, i) {
  const running = wellIsRunning(w);
  const eastAlarm = isEastName(w.name) && alarmOn();
  return `<article class="unified-well${wellHighlightClass(w)}${running || isReturnedNoRates(w) ? "" : " is-stopped-choice"}${isEastName(w.name) ? " is-east-returned" : ""}${eastAlarm ? " alarm-lit" : ""}">
    <div class="unified-well-head">
      <span class="well-serial" aria-label="تسلسل ${i + 1}">${i + 1}</span>
      <button type="button" class="unified-well-name" data-well-card="${esc(w.name)}">${esc(w.name)}</button>
      ${stoppedLamp(w)}${npBadge(w)}${workoverBadge(w)}${wellTagBadge(w)}${is99Badge(w)}${is7Badge(w)}${basinBadge(w)}${tankPartitionBadge(w)}
      <span class="unified-badges">${wellSourceBadge(w)}</span>
    </div>
    <div class="unified-rates">
      <span>الجروس <b>${fmt(w.bfpd)}</b> BFPD</span>
      <span>صافي الزيت <b>${fmt(w.bopd)}</b> BOPD</span>
      <span>المياه <b>${fmt(w.water)}</b></span>
      <span>الواتر كات <b>${w.wc === null || w.wc === undefined ? "—" : fmt(w.wc) + "%"}</b></span>
      <span>الحرارة <b>${w.temp === null || w.temp === undefined ? "—" : fmt(w.temp, 0) + "°"}</b></span>
      <span>سيكل البخار <b>${fmtInt(w.steam)}</b></span>
      <span>الحالة <b>${esc(w.status || "—")}</b></span>
    </div>
    ${wellControlButtons(w)}
  </article>`;
}
function unifiedPartition() {
  const all = unifiedWells();
  const running = all.filter(wellIsRunning);
  const returned = all.filter(isReturnedNoRates);
  const stopped = all.filter((w) => !wellIsRunning(w) && !isReturnedNoRates(w));
  const filter = state.allFilter || "working";
  const shown = filter === "stopped" ? stopped : filter === "all" ? all
    : [...running, ...returned].sort((a, b) => (b.bopd || 0) - (a.bopd || 0));
  const g = generalAccounting();
  const basinOn = basinOnWells();
  const basinTotals = totalsFor(basinOn);
  const chip = (key, label, count) => `<button type="button" class="unified-chip${filter === key ? " active" : ""}"
      data-all-filter="${key}" aria-pressed="${filter === key}">${label} ${fmtInt(count)}</button>`;
  return `<section class="unified-partition" aria-label="برتشن جميع الآبار">
    <div class="unified-head">
      <div><h3>جميع الآبار</h3>
      <p>الظاهر ${fmtInt(shown.length)} · الشغالة المحسوبة ${fmtInt(running.length)}${returned.length ? ` · و${fmtInt(returned.length)} تشغيل من غير معدلات برّه القوة (IS-377)` : ""} · الواقفة ${fmtInt(stopped.length)} · قوة المحطة الشغالة ${fmtInt(g.final.count)} بئر وزيت ${fmt(g.final.bopd)} BOPD${basinOn.length ? ` · و${fmtInt(basinOn.length)} على أحواض مخفية من هنا وبرّه الحساب` : ""}</p></div>
      ${alarmSwitchHtml()}
    </div>
    <div class="unified-chips" role="group" aria-label="فلتر الآبار الشغالة والواقفة">
      ${chip("working", "الآبار الشغالة", running.length + returned.length)}
      ${chip("all", "الكل", all.length)}
      ${chip("stopped", "الواقفة", stopped.length)}
    </div>
    <p class="note">تشغيل أخضر يظهر البئر في الآبار الشغالة، وإيقاف أحمر يخفيه منها ويخصمه من القوة بجروسه وزيته على جهازك بس؛ واللي جروسه صفر في البيانات واقف ومخصوم من نفسه. هتلاقي الواقفة في «الواقفة» عشان ترجّعها بـ«تشغيل». زرار «على حوض» جنب كل آبار محطة 2 بس: الدوس يخفي البئر من هنا ويظهرها في برتشن الأحواض ويخصم عددها وجروسها وصافي زيتها من توتال المحطة، و«رجوع للمحطة» من برتشن الأحواض يرجّعها. اللي يتحول يختفي من هنا؛ وآبار East المتحولة على CPF3 بياناتها مخفية خالص وظاهر عددها وأسمائها وزراير ربطها بس في برتشن الربط.</p>
    <a class="destination-card dest-basins ${basinOn.length ? "is-lit" : "is-dim"}${basinOn.length && alarmOn() ? " alarm-lit" : ""}" href="#/basins">
      <span class="destination-lamp" aria-hidden="true"></span>
      <span class="destination-text"><b>برتشن الأحواض</b>
      <small>${basinOn.length ? `${fmtInt(basinOn.length)} بئر على حوض · جروس ${fmt(basinTotals.bfpd)} BFPD · صافي زيت ${fmt(basinTotals.bopd)} BOPD · مخصومة من توتال المحطة` : "فاضي — مفيش بئر على حوض"}</small></span>
      <span class="destination-open" aria-hidden="true">افتح ‹</span></a>
    ${shown.length ? `<div class="unified-list">${shown.map(unifiedWellCard).join("")}</div>`
      : `<p class="empty">${filter === "stopped" ? "مفيش آبار واقفة." : "لا توجد آبار للعرض."}</p>`}
  </section>`;
}
function viewDestination(dest) {
  const meta = DESTINATIONS.find((d) => d.key === dest);
  const allWells = destinationWells(dest);
  const hiddenEast = dest === "station3"
    ? allWells.filter((w) => isEastHidden(w.name)) : [];
  const wells = [...allWells.filter((w) => !isEastHidden(w.name))]
    .sort((a, b) => (b.bopd || 0) - (a.bopd || 0));
  const t = totalsFor(wells.filter((w) => wellIsRunning(w) && !isOnBasin(w)));
  const cards = wells.map((w, i) => {
    const back = dest === "station3"
      ? `<button type="button" class="return-station2-btn" data-transfer-well="${esc(w.name)}" data-to="0">↩ رجوع على محطة 2</button>`
      : `<button type="button" class="return-station2-btn" data-tank-well="${esc(w.name)}" data-tank-choice="station2">↩ رجوع على محطة 2</button>`;
    return `<article class="unified-well destination-well${wellHighlightClass(w)}">
      <div class="unified-well-head">
        <span class="well-serial">${i + 1}</span>
        <button type="button" class="unified-well-name" data-well-card="${esc(w.name)}">${esc(w.name)}</button>
        ${stoppedLamp(w)}${wellTagBadge(w)}
        <span class="unified-badges">${wellSourceBadge(w)}</span>
        ${back}
      </div>
      <div class="unified-rates">
        <span>الجروس <b>${fmt(w.bfpd)}</b> BFPD</span>
        <span>صافي الزيت <b>${fmt(w.bopd)}</b> BOPD</span>
        <span>المياه <b>${fmt(w.water)}</b></span>
        <span>الواتر كات <b>${w.wc === null || w.wc === undefined ? "—" : fmt(w.wc) + "%"}</b></span>
        <span>الحرارة <b>${w.temp === null || w.temp === undefined ? "—" : fmt(w.temp, 0) + "°"}</b></span>
        <span>سيكل البخار <b>${fmtInt(w.steam)}</b></span>
        <span>الحالة <b>${esc(w.status || "—")}</b></span>
      </div>
      <div class="well-controls">${runButtons(w)}${basinButton(w)}${npButton(w)}</div>
    </article>`;
  }).join("");
  return `<h2 class="section">${esc(meta.title)}</h2>
  ${destinationCards()}
  ${dest === "station3" ? eastLinkageBlock() : ""}
  ${wells.length ? `<p class="note">${fmtInt(wells.length)} بئر متحولة ظاهرة هنا${hiddenEast.length ? `، غير ${fmtInt(hiddenEast.length)} بئر East متحولة على CPF3 بياناتها مخفية وبرّه الإجمالي ده` : ""}، الشغالة المحسوبة ${fmtInt(t.count)} · جروس ${fmt(t.bfpd)} BFPD · صافي زيت ${fmt(t.bopd)} BOPD · مياه ${fmt(t.water)} برميل/يوم. الواقفة واللي على حوض بياناتها كاملة هنا ومخصومة من الإجمالي، ودوسة «رجوع على محطة 2» ترجع البئر دي بس. أي دوس محلي على جهاز اللي داس بس.</p>
  <div class="unified-list">${cards}</div>`
    : hiddenEast.length ? ""
    : `<p class="empty">الصفحة فاضية — مفيش بئر متحولة عليها دلوقتي. أول ما تحوّل بئر من برتشن جميع الآبار هتبان هنا بكل بياناتها وتتحسب صح.</p>`}`;
}
function viewStation3() { return viewDestination("station3"); }
function viewTankIs140() { return viewDestination("is140"); }
function viewTankZs35() { return viewDestination("zs35"); }

function viewOverview() {
  const eff = effectiveTotals();
  const t = { ...DATA.totals, ...eff };
  const g = generalAccounting();
  const moved = transferredWells().length;
  const eastState = directionTransferState("east");
  const westState = directionTransferState("west");
  const tankAcct = stationTankAccounting();
  const tt = tankAcct.tt;
  const basinTotals = totalsFor(basinOnWells());
  const basinReturned = totalsFor(basinReturnedWells());
  const currentM3 = g.final.bopd * BARREL_M3;
  const top = [...activeWells("all66")].sort((a, b) => (b.bopd || 0) - (a.bopd || 0)).slice(0, 8);
  const changes = activeWells("all66")
    .map((w) => ({ w, d: cmpDiff(w) }))
    .filter((x) => x.d !== null && x.d !== 0)
    .sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, 8);
  const dirSub = (st, name) => st.moved === 0
    ? `${name} على 2`
    : st.active === 0 ? `${name} على 3` : `${name}: ${st.active} على 2 و${st.moved} على 3`;
  const tankNames = (choice) => TANK_WELLS.filter((name) => tt.choices[name] === choice);
  const tankSub = tt.is140.count || tt.zs35.count
    ? `${tt.is140.count ? `IS-140: ${tankNames("is140").join(" و")} · ` : ""}${tt.zs35.count ? `ZS-35: ${tankNames("zs35").join(" و")} · ` : ""}على محطة 2: ${tankNames("station2").join(" و") || "صفر"}`
    : `${TANK_WELLS.join(" و")} على محطة 2 · مجموعة IS-140 فاضية`;
  return `${currentPowerBlock()}
  <h3 class="sub home-sub">وجهات التحويل</h3>
  ${destinationCards()}
  ${eastLinkageBlock()}
  ${unifiedPartition()}
  <h3 class="sub home-sub">فولدرات التطبيق</h3>
  ${folderGrid()}
  <p class="note home-note">الدوس على أي فولدر يفتح اللي جواه، وأي دوس في التطبيق محلي على جهاز اللي داس بس. بيانات ${esc(DATA.meta.data_date_ar)}.</p>
  <h3 class="sub">أعلى الآبار صافي زيت</h3>
  ${wellsTable(top, { station: true })}
  <h3 class="sub">أكبر التغيرات في صافي الزيت</h3>
  ${changes.length ? wellsTable(changes.map((x) => x.w), { station: true }) : `<p class="empty">لا تغيرات مسجلة.</p>`}`;
}

/* أزرار التحويل الأربعة تحت جدول «جميع الآبار» — الواجهة الأساسية للتحويل.
   بتستخدم نفس applyTransfer ونفس الحالة (محلي على الجهاز فوق حالة الشيت)،
   فالجدول والإجماليات والبرتشن والنظرة العامة وصفحة التحويل والسجل
   كلهم بيتحدثوا من نفس المصدر فورًا. تحويل اتجاه بيكمل الباقي لو جزء
   منه متحول بئر بئر، ورجوعه بيرجّع الكل؛ والزر اللي ملوش معنى معطّل. */
function directionTransferState(dir) {
  const wells = transferGroupWells(dir);
  const moved = wells.filter((w) => isTransferred(w.name)).length;
  return { dir, label: dir === "east" ? "East" : "West",
           total: wells.length, moved, active: wells.length - moved };
}
function transferButtonsBlock() {
  const card = (dir) => {
    const s = directionTransferState(dir);
    const stateClass = s.moved === 0 ? "is-on"
      : s.active === 0 ? "is-moved" : "is-partial";
    const badge = s.moved === 0
      ? `<span class="badge badge-onstation">على المحطة</span>`
      : s.active === 0
        ? `<span class="badge badge-transferred">متحول كله</span>`
        : `<span class="badge badge-partial">جزء متحول</span>`;
    const status = s.moved === 0
      ? `${s.active} على المحطة من ${s.total} — مفيش متحول`
      : s.active === 0
        ? `0 على المحطة من ${s.total} — ${s.moved} متحول برّه الجدول والحساب`
        : `${s.active} على المحطة من ${s.total} — ${s.moved} متحول برّه الجدول والحساب`;
    return `<div class="transfer-dir ${stateClass}" data-direction="${dir}">
      <div class="transfer-dir-head"><b>${s.label}</b>${badge}</div>
      <p class="transfer-dir-status">${status}</p>
      <div class="transfer-dir-actions">
        <button type="button" class="is-transfer" data-transfer-all="${dir}" data-to="1"
          ${s.active === 0 ? "disabled" : ""}>تحويل ${s.label} على 3</button>
        <button type="button" class="is-return" data-transfer-all="${dir}" data-to="0"
          ${s.moved === 0 ? "disabled" : ""}>رجوع ${s.label} على 2</button>
      </div>
    </div>`;
  };
  return `<section class="all-transfer" id="all-transfer" aria-label="أزرار تحويل من 2 الى 3">
    <div class="all-transfer-head">
      <h3>تحويل من 2 الى 3</h3>
      <span>دوس «تحويل» الاتجاه يختفي من الجدول والحساب، و«رجوع» يرجّعه.</span>
    </div>
    <div class="all-transfer-grid">${card("east")}${card("west")}</div>
    <p class="all-transfer-note">الأزرار دي بتغيّر على جهاز اللي داس بس (بتتحفظ في متصفحه)
      فوق الحالة الافتراضية المشتركة — مش بتكتب في الشيت ولا في البيانات ولا بتأثر على أي جهاز تاني،
      فاللي يدوس من لينك مبعوت له التغيير بيحصل على جهازه هو بس.
      التحويل بئر بئر والسجل وزر إرجاع للحالة الافتراضية في صفحة محطة 3.</p>
  </section>`;
}

/* صفحة جميع الآبار منظمة بمجموعات: محطة 2، محطة 3 East، محطة 3 West،
   كل مجموعة بعنوان وعدد وإجمالي ولون، وIS-151 بلونه الخاص. الترتيب داخل
   كل مجموعة حسب صافي الزيت تنازليًا، والأعمدة الأساسية بس عشان أسماء
   الآبار تظهر كاملة على الموبايل من غير قص أو تمرير أفقي. */
function groupedWellsTable(wells, groupKey, badgeLabel) {
  const sorted = [...wells].sort((a, b) => (b.bopd || 0) - (a.bopd || 0));
  const rows = sorted.map((w) => {
    const d = cmpDiff(w);
    const cmp = d === null ? "—" : d > 0 ? `▲ +${fmt(d)}` : d < 0 ? `▼ ${fmt(d)}` : "■ 0.0";
    return `<tr class="clickable group-${groupKey}${wellHighlightClass(w)}" data-well="${esc(w.name)}">
      <td class="well">${esc(w.name)}${stoppedLamp(w)}${npBadge(w)}${workoverBadge(w)}${wellTagBadge(w)}${tankBadge(w)}${tankPartitionBadge(w)}</td>
      <td><span class="badge badge-${groupKey}">${esc(badgeLabel)}</span></td>
      <td class="num">${fmt(w.bfpd)}</td>
      <td class="num"><b>${fmt(w.bopd)}</b></td>
      <td class="num">${w.wc === null ? "—" : fmt(w.wc) + "%"}</td>
      <td class="num ${cmpClass(w.comparison)}">${cmp}</td>
    </tr>`;
  }).join("");
  return `<div class="table-wrap grouped-wrap"><table class="grouped-table">
    <thead><tr><th>البئر</th><th>المحطة</th><th class="num">الجروس</th>
      <th class="num">الزيت</th><th class="num">الواتر كات</th><th class="num">المقارنة</th></tr></thead>
    <tbody>${rows}</tbody></table></div>`;
}
function wellGroupSection(title, wells, groupKey, badgeLabel) {
  const t = totalsFor(wells.filter((w) => !isReturnedNoRates(w)));
  return `<section class="well-group well-group-${groupKey}">
    <div class="well-group-head">
      <h3>${esc(title)}</h3>
      <span class="well-group-total">${t.count} بئر · زيت ${fmt(t.bopd)} BOPD · جروس ${fmt(t.bfpd)} BFPD</span>
    </div>
    ${groupedWellsTable(wells, groupKey, badgeLabel)}
  </section>`;
}

/* برتشن حسابات التحويل والتنكات بترتيب الخصم المعلن: حساب آبار
   محطة 2 والتنكات الأول (التوتال قبل الخصم، مجموعتا IS-140 وZS-35،
   اللي على محطة 2، والمتبقي بعد الخصم)، وبعده الحساب
   العام: كامل قوة المحطة قبل أي تحويل (جميع الآبار 68 بس؛ آبار الأحواض
   IS-414 وIS-413 وIS-22 برّه الحساب)، ناقص East/West
   المتحولة على 3، ناقص آبار التنكات المختارة اللي لسه ما اتخصمتش في
   خطوة East/West — اتحاد مجموعات فمفيش خصم مزدوج. الخصم شامل عدد
   الآبار والجروس وصافي الزيت، والرجوع على 2 أو إلغاء اختيار التنك
   بيرجع البئر للحساب. */
function transferAccountingBlock() {
  const a = stationTankAccounting();
  const tt = a.tt;
  const g = generalAccounting();
  return `<section class="transfer-accounting" aria-label="حسابات التحويل والتنكات">
    <h3>حسابات محطة 2 والتحويل والتنكات</h3>
    <h4 class="acct-subhead">أولًا: آبار محطة 2 والتنكات</h4>
    ${acctRow("1) إجمالي آبار المحطة في العرض 33 (29 محطة شامل IS-375 وCS-17 وIS-377 صفر + 4 أحواض برّه المحطة)", a.before, "acct-before")}
    ${acctRow("2) مجموعة تنكات IS-140 — تتخصم من محطة 2", tt.is140, "acct-tank140")}
    ${acctRow("مجموعة تنكات ZS-35 — تتخصم من محطة 2", tt.zs35, "acct-tank35")}
    ${acctRow("آبار على أحواض — برّه قوة المحطة وكامل القوة والتحميل", a.basinOn, "acct-basin")}
    ${acctRow("على محطة 2 — داخل توتال محطة 2", tt.station2, "acct-station2")}
    ${acctRow("3) المتبقي الشغال داخل حساب محطة 2 بعد خصم التنكات والأحواض والواقفة", a.remain, "acct-remain")}
    <h4 class="acct-subhead">ثانيًا: الحساب العام على محطة 2</h4>
    ${acctRow(`كامل قوة المحطة الشغالة قبل أي تحويل (الواقفة واللي على حوض برّه${basinReturnedWells().length ? `، و${basinReturnedWells().length} رجعت من الأحواض داخلة` : ""})`, g.before, "acct-before")}
    ${acctRow("الآبار الواقفة — مخصومة من القوة بجروسها وزيتها", g.stopped, "acct-stopped")}
    ${eastHiddenWells().length && !eastReturnedWells().length
      ? `<div class="acct-row acct-east"><span>East الـ${fmtInt(eastWells().length)} متحولة على CPF3 — بياناتها وإنتاجها مخفيين</span><b>${fmtInt(eastHiddenWells().length)} بئر</b><b>جروس —</b><b>زيت —</b></div>`
      : acctRow("إنتاج East الظاهرة على CPF2", totalsFor(eastReturnedWells().filter((w) => wellIsRunning(w) && !isOnBasin(w))), "acct-east")}
    ${acctRow("إنتاج West (مجموعة التحويل الموسعة)", g.west, "acct-west")}
    ${eastHiddenWells().length
      ? `<div class="acct-row acct-moved"><span>ناقص East/West المتحولة على 3 (East مخفية بالعدد بس)</span><b>${fmtInt(g.movedEW.count)} بئر شغالة مخصومة</b><b>جروس —</b><b>زيت —</b></div>`
      : acctRow("ناقص East/West المتحولة على 3", g.movedEW, "acct-moved")}
    ${acctRow("المتبقي بعد خصم East/West المتحولة", g.afterEW, "acct-after")}
    ${acctRow("ناقص آبار التنكات المختارة اللي لسه ما اتخصمتش", g.tankExtra, "acct-tankextra")}
    ${acctRow("المتبقي النهائي على محطة 2", g.final, "acct-remain")}
    <p class="note">${esc(DEDUCTION_ORDER_NOTE)}
      الرجوع على 2 بيرجع إنتاج المجموعة، واختيار محطة 2 بيرجع البئر لتوتال محطة 2.</p>
  </section>`;
}

function viewAll() {
  const g = generalAccounting();
  return `<h2 class="section">جميع الآبار — قوة المحطة ${fmtInt(g.final.count)} بئر</h2>
  ${destinationCards()}
  ${eastLinkageBlock()}
  ${unifiedPartition()}
  <p class="note">برتشن تنكات IS-99 وبرتشن تنكات IS-7 قسمين منفصلين برّه عدد وقوة جميع الآبار، عشان ما يحصلش تكرار.</p>
  ${tankPartitionSection("is99")}
  ${tankPartitionSection("is7")}`;
}

function subtabs(current, items, attr) {
  return `<div class="subtabs">${items.map(([key, label]) =>
    `<button type="button" data-${attr}="${key}" class="${key === current ? "active" : ""}">${esc(label)}</button>`
  ).join("")}</div>`;
}

function viewTop30() {
  /* أفضل 30 قائمة واحدة كاملة على بعضها بترتيبها، من غير تصنيف
     محطة 2 ومحطة 3، وتشمل آبار East اللي على CPF3. قاعدة إخفاء
     East في باقي البرتشنات زي ما هي: حولت يختفوا، رجعت يرجعوا. */
  const rows = [...(DATA.top30 || [])].sort((a, b) => (a.rank || 0) - (b.rank || 0));
  const total = totalsFor(rows.map((w) => ({
    bfpd: w.bfpd, bopd: w.bopd, water: w.water })));
  const body = rows.map((w) => {
    const d = (typeof w.oil_diff === "number") ? Math.round(w.oil_diff * 10) / 10 : null;
    const cmp = d === null ? "—" : d > 0 ? `▲ +${fmt(d)}` : d < 0 ? `▼ ${fmt(d)}` : "■ 0.0";
    const cls = d === null ? "" : d > 0 ? "cmp-up" : d < 0 ? "cmp-down" : "cmp-flat";
    return `<tr class="${w.local_name ? "clickable" : ""}"${w.local_name ? ` data-well="${esc(w.local_name)}"` : ""}>
      <td>${w.rank}</td>
      <td class="well">${esc(w.name)}</td>
      <td class="num">${fmt(w.bfpd)}</td>
      <td class="num"><b>${fmt(w.bopd)}</b></td>
      <td class="num ${cls}">${cmp}</td>
      <td class="num">${fmt(w.water)}</td>
      <td class="num">${w.wc === null ? "—" : fmt(w.wc) + "%"}</td>
      <td>${esc(w.status || "—")}</td>
    </tr>`;
  }).join("");
  const subs = (DATA.top30_substitutions || {}).pairs || [];
  const subsBlock = `<div class="subs-box">
    <h3 class="sub">التبديلات</h3>
    ${subs.length ? subs.map((p) => `<div class="sub-row">
      <span class="cmp-down">▼ خرج ${esc(p.out.name)}</span>
      <span class="sub-meta">مركز ${p.out.rank}، زيت ${fmt(p.out.bopd)}</span>
      <span class="sub-arrow">⬅</span>
      <span class="cmp-up">▲ دخل ${esc(p.in.name)}</span>
      <span class="sub-meta">مركز ${p.in.rank}، زيت ${fmt(p.in.bopd)}</span>
    </div>`).join("") : `<p class="note">مفيش تبديلات</p>`}
  </div>`;
  return `<h2 class="section">أفضل 30 بئر — ${rows.length} بئر</h2>
  <p class="note">قائمة أفضل 30 بئر من تطبيق Scimitar الأصلي، بيانات ${esc(DATA.meta.data_date_ar)}، مرتبة بصافي الزيت وكاملة على بعضها من غير تصنيف محطة 2 ومحطة 3. مقارنة الزيت قصاد اليوم اللي قبله: ▲ صعود، ▼ نزول، ■ تساوي.</p>
  ${subsBlock}
  <div class="table-wrap" style="margin-top:1rem"><table>
    <thead><tr><th>الترتيب</th><th>البئر</th>
      <th class="num">الجروس BFPD</th><th class="num">صافي الزيت BOPD</th>
      <th class="num">مقارنة الزيت</th>
      <th class="num">المياه</th><th class="num">الواتر كات</th><th>الحالة</th></tr></thead>
    <tbody>${body}</tbody></table></div>
  ${partitionBlock("إجمالي أفضل 30 بئر على بعضهم", total, "all")}`;
}

function viewCpf2() {
  const tab = state.cpf2Tab;
  const isTankPartition = tab === "is99" || tab === "is7";
  const wells = (tab === "station" ? stationDisplayWells()
    : isTankPartition ? tankPartitionWells(tab) : groupWells(tab)).filter((w) => isTankPartition || !isNonProducing(w));
  const shownCount = isTankPartition ? tankPartitionTotals(tab).count : wells.length;
  const notes = {
    station: "آبار المحطة 33 في العرض: 29 بئر محطة شامل IS-375 وCS-17 صفر وIS-377 (ISS-377) تشغيل على محطة 2 من غير معدلات، وIS-22 وIS-414 وIS-413 وIS-293 على أحواض بعلامة واضحة (وIS-375 على حوض كمان). اللي على حوض أو واقف أو جروسه صفر برّه قوة المحطة الحالية وكامل القوة والتحميل عددًا وجروسًا وزيتًا، وIS-377 يدخل طبيعيًا أول ما تظهر معدلاته. المختار له تنكات IS-140 أو ZS-35 بيتخصم بعدده وجروسه وزيته، والمتبقي الشغال داخل حساب المحطة بيبان تحت.",
    srp_panel: "جدول حصر لوح SRP — 11 بئرًا، قسم عرض منفصل لا يدخل حساب CPF2 مرتين.",
    is99: "برتشن تنكات IS-99 — قسم منفصل برّه قوة المحطة والتحميل، والعدد الظاهر هو الشغالة على التنك فعليًا.",
    is7: "برتشن تنكات IS-7 — IS-7 لوحده، قسم منفصل برّه قوة المحطة والتحميل، والعدد الظاهر هو الشغالة على التنك فعليًا.",
    basins: "آبار تعمل على الأحواض — قسم عرض منفصل. IS-22 وIS-414 وIS-413 وIS-375 وIS-293 على أحواض افتراضيًا بعلامة واضحة، وبرّه قوة المحطة وكامل القوة والتحميل طول ما زرار الحوض مضيء؛ ودوسة ترجّع أي بئر للمحطة.",
  };
  return `<h2 class="section">آبار CPF2</h2>
  ${subtabs(tab, [["station", "آبار المحطة 33"], ["srp_panel", "لوح SRP 11"],
                  ["is99", `تنكات IS-99 (${fmtInt(tankPartitionTotals("is99").count)})`],
                  ["is7", `تنكات IS-7 (${fmtInt(tankPartitionTotals("is7").count)})`],
                  ["basins", "الأحواض"]], "cpf2tab")}
  <h3 class="sub">${esc(GROUP_LABELS[tab])} — ${fmtInt(shownCount)} بئر${isTankPartition ? " شغالة على التنك" : ""}</h3>
  <p class="note">${esc(notes[tab])}</p>
  ${isTankPartition ? tankPartitionSection(tab) : wellsTable(wells)}
  ${tab === "station" ? partitionBlock("إجمالي آبار المحطة 33 في العرض والمعدل (شامل اللي على أحواض)",
                     totalsFor(wells), "cpf2") + tankAccountingBlock() +
      partitionBlock("المتبقي الشغال داخل حساب آبار محطة 2 بعد خصم التنكات والأحواض والواقفة",
                     stationTankAccounting().remain, "cpf2")
    : isTankPartition ? ""
    : partitionBlock(GROUP_LABELS[tab], totalsFor(wells), "cpf2")}`;
}

function viewCpf3() {
  const tab = state.cpf3Tab;
  const wells = activeWells(tab).filter((w) => !isNonProducing(w));
  const eff = effectiveTotals();
  const moved = transferredWells().length;
  return `<h2 class="section">آبار CPF-3 تعمل على CPF-2</h2>
  ${subtabs(tab, [["cpf3", `الكل ${eff.cpf3.count}`], ["east", `East ${eff.east.count}`],
                  ["west", `West ${eff.west.count}`], ["cpf3_srp", "SRP"]], "cpf3tab")}
  <h3 class="sub">${esc(GROUP_LABELS[tab])} على المحطة — ${wells.length} بئر</h3>
  ${moved ? `<p class="note">${moved} بئر متحول برّه القائمة والحساب — وEast المتحولة على CPF3 بياناتها مخفية وظاهر عددها وأسمائها وزراير ربطها بس.</p>` : ""}
  ${eastLinkageBlock()}
  ${wellsTable(wells)}
  ${partitionBlock(GROUP_LABELS[tab] + " على المحطة", eff[tab], "cpf3")}`;
}

function transferDirection(text) {
  const s = String(text || "").trim().toLowerCase();
  if (!s) return null;
  if (s.includes("east") || s.includes("است") || s.includes("شرق")) return "east";
  if (s.includes("west") || s.includes("وست") || s.includes("غرب")) return "west";
  return null;
}

function transferTable(dir) {
  const map = effectiveTransfer();
  const wells = transferGroupWells(dir);
  const rows = wells.map((w, i) => {
    const e = map.get(w.name);
    const moved = !!(e && e.transferred);
    return `<tr class="clickable group-${dir}${wellHighlightClass(w)}${moved ? " row-transferred" : ""}" data-well="${esc(w.name)}">
      <td>${i + 1}</td>
      <td class="well">${esc(w.name)}${wellTagBadge(w)}</td>
      <td class="num">${fmt(w.bfpd)}</td>
      <td class="num"><b>${fmt(w.bopd)}</b></td>
      <td>${moved ? `<span class="badge badge-transferred">متحول</span>` : `<span class="badge badge-onstation">على المحطة</span>`}</td>
      <td>${moved ? esc(fmtTime(e.at)) + (e.source === "local" ? " (من الجهاز ده)" : e.source === "correction" ? " (الحالة الافتراضية)" : " (من الشيت)") : "—"}</td>
      <td><button type="button" class="transfer-btn ${moved ? "is-return" : "is-transfer"}"
        data-transfer-well="${esc(w.name)}" data-to="${moved ? "0" : "1"}">${moved ? "رجوع" : "تحويل"}</button></td>
    </tr>`;
  }).join("");
  const countedWells = wells.filter((w) => !isReturnedNoRates(w));
  const active = totalsFor(countedWells.filter((w) => !isTransferred(w.name)));
  const movedT = totalsFor(countedWells.filter((w) => isTransferred(w.name)));
  const before = totalsFor(countedWells);
  return `<section class="well-group well-group-${dir}">
  <div class="well-group-head"><h3>آبار ${dir === "east" ? "East" : "West"}</h3>
    <span class="well-group-total">${active.count} على 2 من ${wells.length}${movedT.count ? ` · ${movedT.count} متحول على 3` : " · صفر متحول"}</span></div>
  <p class="note">قبل التحويل: ${before.count} بئر · زيت ${fmt(before.bopd)} BOPD · جروس ${fmt(before.bfpd)} BFPD.
    بعد التحويل اللي على 2: ${active.count} بئر · زيت ${fmt(active.bopd)} BOPD · جروس ${fmt(active.bfpd)} BFPD${movedT.count ? ` · المتحول على 3: ${movedT.count} بئر · زيت ${fmt(movedT.bopd)} BOPD` : ""}.</p>
  <div class="table-wrap"><table>
    <thead><tr><th>م</th><th>البئر</th><th class="num">الجروس BFPD</th>
      <th class="num">صافي الزيت BOPD</th><th>الحالة</th><th>وقت التحويل</th><th>إجراء</th></tr></thead>
    <tbody>${rows}</tbody></table></div>
  ${partitionBlock("تحويل " + (dir === "east" ? "East" : "West") + " — اللي على 2", active, dir === "east" ? "east" : "west")}
  ${movedT.count ? partitionBlock("المتحول من " + (dir === "east" ? "East" : "West") + " على 3", movedT, dir === "east" ? "east" : "west") : ""}
  </section>`;
}

function viewTransfer() {
  const dir = state.transferDir;
  const eff = effectiveTotals();
  const g = generalAccounting();
  const moved = transferredWells();
  const local = loadLocalTransfer();
  const localCount = Object.keys(local.overrides).length;
  const eastMoved = transferGroupWells("east").filter((w) => isTransferred(w.name)).length;
  const westMoved = transferGroupWells("west").filter((w) => isTransferred(w.name)).length;
  const log = transferLogAll();
  const logRows = log.map((e) => `<tr>
      <td>${esc(fmtTime(e.at))}</td>
      <td class="well">${esc(e.name || "—")}</td>
      <td>${e.direction === "east" ? "East" : e.direction === "west" ? "West" : "—"}</td>
      <td>${e.event === "transfer" ? "تحويل" : e.event === "return" ? "رجوع" : esc(e.event || "—")}</td>
      <td>${e.source === "local" ? "الجهاز ده" : e.source === "correction" ? "الحالة الافتراضية" : "الشيت"}</td>
    </tr>`).join("");
  const dirs = dir ? [dir] : ["east", "west"];
  return `<h2 class="section">تحويل من 2 الى 3</h2>
  <div class="transfer-notice">
    <b>خد بالك — حد المزامنة:</b> الأزرار اللي هنا بتغيّر <b>محليًا على الجهاز ده بس</b>
    (بتتحفظ في المتصفح) ومش بتكتب في الشيت ولا بتظهر عند حد تاني.
    الحالة الافتراضية اللي تظهر للكل جاية من شيت CPF-3 صفحة «تحويل»
    (جدول حالة التحويل المشتركة) وبتوصل للتطبيق مع التصدير والمزامنة،
    وCSS-327 وCSS-322 East ومتحولين افتراضيًا على محطة 3 بتصحيح
    المستخدم 2026-12-20 زي الداخلي حتى لو الشيت لسه ما سجلهمش.
    المتحول بيخرج من «جميع الآبار» وإجماليات المحطة لحد ما يرجع.
  </div>
  <p class="note">الحالة الحالية: ${moved.length} بئر متحول (${eastMoved} East + ${westMoved} West)
    منهم ${sheetTransferred().length} في الحالة الافتراضية المشتركة${localCount ? `، وتعديلات محلية على ${localCount} بئر على الجهاز ده` : ""}.
    المتبقي النهائي على محطة 2 بعد خصم المتحول وآبار التنكات المختارة ${g.final.count} بئر — زيت ${fmt(g.final.bopd)} BOPD، جروس ${fmt(g.final.bfpd)} BFPD.</p>
  <div class="transfer-actions">
    <button type="button" data-transfer-all="east" data-to="1" ${eastMoved === transferGroupWells("east").length ? "disabled" : ""}>تحويل East على 3</button>
    <button type="button" data-transfer-all="east" data-to="0" ${eastMoved === 0 ? "disabled" : ""}>رجوع East على 2</button>
    <button type="button" data-transfer-all="west" data-to="1" ${westMoved === transferGroupWells("west").length ? "disabled" : ""}>تحويل West على 3</button>
    <button type="button" data-transfer-all="west" data-to="0" ${westMoved === 0 ? "disabled" : ""}>رجوع West على 2</button>
    <button type="button" class="is-reset" data-transfer-reset="1" ${localCount || local.log.length ? "" : "disabled"}>إرجاع الحالة للحالة الافتراضية</button>
  </div>
  <form class="search-box" id="transfer-form">
    <input id="transfer-input" type="text" autocomplete="off"
      placeholder="اكتب: تحويل East أو تحويل وست لعرض اتجاه واحد…" value="${esc(state.transferText || "")}">
    <button type="submit">عرض</button>
  </form>
  <div class="subtabs">
    <button type="button" data-transfer="" class="${!dir ? "active" : ""}">East و West</button>
    <button type="button" data-transfer="east" class="${dir === "east" ? "active" : ""}">East بس</button>
    <button type="button" data-transfer="west" class="${dir === "west" ? "active" : ""}">West بس</button>
  </div>
  ${transferAccountingBlock()}
  ${dirs.map(transferTable).join("")}
  ${partitionBlock("المتبقي النهائي على محطة 2 بعد خصم المتحول والتنكات", g.final, "all")}
  ${moved.length ? partitionBlock("آبار متحولة برّه المحطة", eff.transferred, "cpf3") : ""}
  <h3 class="sub">سجل التحويل والرجوع</h3>
  ${log.length ? `<div class="table-wrap"><table>
      <thead><tr><th>الوقت</th><th>البئر</th><th>الاتجاه</th><th>الحدث</th><th>المصدر</th></tr></thead>
      <tbody>${logRows}</tbody></table></div>`
    : `<p class="empty">لسه مفيش تحويل ولا رجوع متسجل.</p>`}`;
}

function viewTanks() {
  const wells = tankWells();
  const tt = tankTotals();
  const acct = stationTankAccounting();
  const station = acct.before;
  const summaryCard = (title, t, cls) => `<div class="tank-summary-card ${cls}">
      <div class="tank-summary-title">${esc(title)}</div>
      <div class="tank-summary-count">${fmtInt(t.count)} بئر</div>
      <div class="kv"><span>الجروس</span><b>${fmt(t.bfpd)} BFPD</b></div>
      <div class="kv"><span>صافي الزيت</span><b>${fmt(t.bopd)} BOPD</b></div>
      <div class="kv"><span>المياه</span><b>${fmt(t.water)} برميل/يوم</b></div>
      <div class="kv"><span>الواتر كات</span><b>${t.wc === null ? "—" : fmt(t.wc) + "%"}</b></div>
    </div>`;
  const rows = wells.map((w, i) => {
    const choice = tt.choices[w.name] || null;
    const btn = (key) => `<button type="button" class="tank-choice-btn tank-${key}${choice === key ? " active" : ""}"
        data-tank-well="${esc(w.name)}" data-tank-choice="${key}"
        aria-pressed="${choice === key ? "true" : "false"}">${esc(TANKS[key])}</button>`;
    return `<tr class="clickable${wellHighlightClass(w)}" data-well="${esc(w.name)}">
      <td>${i + 1}</td>
      <td class="well">${esc(w.name)}${wellTagBadge(w)}</td>
      <td class="num">${fmt(w.bfpd)}</td>
      <td class="num"><b>${fmt(w.bopd)}</b></td>
      <td class="num">${fmt(w.water)}</td>
      <td class="num">${w.wc === null ? "—" : fmt(w.wc) + "%"}</td>
      <td class="num">${w.temp === null || w.temp === undefined ? "—" : fmt(w.temp, 0) + "°"}</td>
      <td class="num">${fmtInt(w.steam)}</td>
      <td class="tank-choice-cell">
        <div class="tank-choice" role="group" aria-label="وجهة تنك ${esc(w.name)}">
          ${btn("station2")}${btn("is140")}${btn("zs35")}
        </div>
        <div class="tank-choice-status">${choice === "station2"
          ? "الوجهة: <b>محطة 2</b> — داخل توتال محطة 2 ومش داخل في أي تنك"
          : `الوجهة: <b>${esc(TANKS[choice])}</b> — مخصوم من توتال محطة 2`}</div>
      </td>
    </tr>`;
  }).join("");
  return `<h2 class="section">تحويلات التنكات</h2>
  <div class="transfer-notice">
    <b>الخصم من محطة 2:</b> البئر اللي تختار له تنكات IS-140 أو تنكات ZS-35
    بي<b>تخصم من توتال آبار محطة 2</b> بعدده وجروسه وصافي زيته وبيظهر في
    مجموعته، والمتبقي على محطة 2 بيبان في الحساب تحت. الأربعة افتراضيًا
    على محطة 2 ومجموعة IS-140 فاضية. توتال محطة 2 قبل الخصم ${fmtInt(station.count)} بئر —
    جروس ${fmt(station.bfpd)} BFPD وزيت ${fmt(station.bopd)} BOPD — والمتبقي
    بعد خصم المختارين للتنكات ${fmtInt(acct.remain.count)} بئر —
    جروس ${fmt(acct.remain.bfpd)} BFPD وزيت ${fmt(acct.remain.bopd)} BOPD.
  </div>
  <p class="note">أربع آبار بس، وكل بئر له مفتاح صريح: محطة 2 أو تنكات
    IS-140 أو تنكات ZS-35، والافتراضي محطة 2. أي تغيير بيتحفظ
    <b>محليًا على جهاز اللي داس بس</b> (في متصفحه) — مش بيكتب في الشيت ولا في
    البيانات ولا بيظهر عند حد تاني، زي أزرار East / West. بيانات ${esc(DATA.meta.data_date_ar)}.
    دوس على اسم البئر لعرض بياناته كاملة.</p>
  <div class="tank-summary">
    ${summaryCard("على محطة 2 — داخل توتال محطة 2", tt.station2, "tank-station2")}
    ${summaryCard("تنكات IS-140 — تتخصم من محطة 2", tt.is140, "tank-is140")}
    ${summaryCard("تنكات ZS-35 — تتخصم من محطة 2", tt.zs35, "tank-zs35")}
  </div>
  ${tankAccountingBlock()}
  <div class="table-wrap tank-table-wrap"><table class="tank-table">
    <thead><tr><th>م</th><th>البئر</th>
      <th class="num">الجروس BFPD</th><th class="num">صافي الزيت BOPD</th>
      <th class="num">المياه</th><th class="num">الواتر كات</th>
      <th class="num">الحرارة °C</th><th class="num">سيكل البخار</th>
      <th>وجهة التنك</th></tr></thead>
    <tbody>${rows}</tbody></table></div>
  ${partitionBlock("المتبقي داخل حساب آبار محطة 2 بعد خصم التنكات واللي على أحواض", acct.remain, "cpf2")}`;
}

/* صفحة «توتال آبار المتابعة»: آبار المتابعة الـ41 اللي حددها المستخدم
   في قائمة واحدة تحت بعض من غير تصنيف تنكات ولا أحواض ولا أقسام،
   زائد 54 بئرًا مغلقًا حددهم المستخدم بعدهم في قسم «الآبار المغلقة»
   بحالة متوقف افتراضيًا، فالتوتال 95 من غير تكرار. IS-151 برّه صفحة
   المتابعة بس، وباقي حساباته زي ما هي.
   تأكيد المستخدم 2026-12-19: بئر 7 هو IS-7 وبئر 121 هو IS-121
   (مش CSS-7 وCSS-121؛ ودول يفضلوا آبار CPF-3 في أقسامهم زي ما هم).
   IS-7 وIS-121 آبار متابعة بس: مش داخلين آبار المحطة ولا جميع الآبار
   ولا قوة المحطة ولا التحميل، وظاهرين في صفحة المتابعة والبحث وصفحة
   البئر بس. لو data.json لسه مفيهوش البئرين (تصدير قديم)، السجلات
   الاحتياطية دي ببيانات 17 ديسمبر 2026 بتتكمل محليًا في loadData؛
   وأول ما التصدير يجيبهم بقيم متجددة، قيم data.json هي اللي تكسب. */
const FOLLOW_NAMES = ["IS-155", "CS-18", "CS-25", "CS-24", "CS-30", "CS-34",
  "CS-35", "CS-50", "CS-52", "CS-53", "IS-164", "IS-56", "IS-131", "IS-7",
  "IS-22", "IS-404", "IS-406", "IS-407", "IS-240", "IS-241", "IS-242",
  "IS-243", "IS-244", "IS-413", "IS-414", "IS-415", "ZS-45", "IS-412",
  "IS-121", "IS-120", "IS-99", "IS-293", "IS-152", "IS-369", "IS-373",
  "IS-125", "IS-102", "IS-292", "IS-401", "IS-295", "IS-375"];
const FOLLOW_ONLY_WELLS = [
  { name: "IS-7", station: "CPF2", bfpd: 1057.1, bopd: 21.1,
    water: 1036.0, wc: 98.0, status: "Producer", dfl: null,
    comparison: "—", compared_bopd: null, top30: null, rank: null,
    steam: null, temp: 47, groups: ["follow"], history: [],
    transferred: false, transfer_direction: null, transferred_at: null,
    tag: null },
  { name: "IS-121", station: "CPF2", bfpd: 11.3, bopd: 6.4,
    water: 4.9, wc: 43.6, status: "Producer", dfl: null,
    comparison: "—", compared_bopd: null, top30: null, rank: null,
    steam: null, temp: 38, groups: ["follow"], history: [],
    transferred: false, transfer_direction: null, transferred_at: null,
    tag: null },
];
function followListWells() {
  const seen = new Set();
  return FOLLOW_NAMES.map((n) => BY_NAME.get(n) || { name: n, station: "CPF2",
    bfpd: 0, bopd: 0, water: 0, wc: null, comparison: "—", status: "—",
    groups: [] }).filter((w) => {
      if (seen.has(w.name)) return false;
      seen.add(w.name);
      return true;
    });
}
/* الآبار المغلقة اللي حددها المستخدم: مش موجودة في بيانات المعدلات
   الحالية، فبتظهر في قسم «الآبار المغلقة» بمعدلات صفر وحالة متوقف
   افتراضيًا وزراير تشغيل/توقف، وداخلة في توتال المتابعة وعدد المتوقفة
   من غير تكرار. لو دوس تشغيل تظهر في قسم الراجعة للتشغيل تحت عشان
   يقدر يوقفها تاني. */
const FOLLOW_CLOSED_NAMES = ["CS-22", "CS-20", "CS-21", "CS-17", "CS-19",
  "CS-317", "CS-318", "CS-31", "CS-27", "CS-23", "CS-28", "CS-26", "CS-29",
  "CS-32", "CS-33", "CS-37", "CS-38", "CS-40", "CS-41", "CS-39", "CS-54",
  "CS-60", "CS-58", "CS-56", "CS-57", "CS-59", "CS-55", "CS-51",
  "CS-346", "CS-347", "CS-348", "CS-349", "CS-350", "CS-355", "CS-351",
  "CS-353", "CS-357", "CS-359", "IS-130", "IS-94", "IS-11", "IS-250",
  "IS-158", "IS-133", "IS-84", "IS-57", "IS-85", "IS-55",
  "ZS-43", "ZS-47", "ZS-34", "ZS-32", "ZS-33", "ZS-36"];
function followClosedExtraWells() {
  const inSections = new Set(followListWells().map((w) => w.name));
  return FOLLOW_CLOSED_NAMES.filter((n) => !inSections.has(n)).map((n) =>
    BY_NAME.get(n) || { name: n, station: "CPF2", bfpd: 0, bopd: 0, water: 0,
      wc: null, comparison: "—", status: "مغلق", groups: [] });
}
function followWells() {
  return [...followListWells(), ...followClosedExtraWells()];
}
function followTotals() {
  return totalsFor(followWells());
}
/* تشغيل/توقف آبار المتابعة في نفس الصفحة الواحدة: الحالة الافتراضية من
   بيانات البئر (Producer وشغال بمعدل = تشغيل، غير كده = توقف/مغلق)،
   وأي دوس على الأخضر أو الأحمر اختيار محلي على جهاز اللي داس بس. */
const FOLLOW_RUN_KEY = "cpf2-follow-run-local-v2";
let FOLLOW_RUN_MEM = null;
function followDefaultRunning(w) {
  if (w && FOLLOW_CLOSED_NAMES.includes(w.name)) return false;
  return !!w && w.status === "Producer" && Number(w.bfpd || 0) > 0;
}
function loadFollowRunChoices() {
  let raw = FOLLOW_RUN_MEM;
  try { raw = window.localStorage.getItem(FOLLOW_RUN_KEY) || raw; } catch (e) { /* in-memory */ }
  let saved = null;
  try { saved = raw ? JSON.parse(raw) : null; } catch (e) { saved = null; }
  return (saved && saved.choices && typeof saved.choices === "object") ? saved.choices : {};
}
function followIsRunning(w) {
  const choices = loadFollowRunChoices();
  return Object.prototype.hasOwnProperty.call(choices, w.name)
    ? !!choices[w.name] : followDefaultRunning(w);
}
function setFollowRunning(name, running) {
  if (!followWells().some((w) => w.name === name)) return;
  const choices = loadFollowRunChoices();
  choices[name] = !!running;
  FOLLOW_RUN_MEM = JSON.stringify({ choices });
  try { window.localStorage.setItem(FOLLOW_RUN_KEY, FOLLOW_RUN_MEM); } catch (e) { /* in-memory */ }
}
function followRunningWells() {
  return followWells().filter((w) => followIsRunning(w));
}
function followClosedWells() {
  return followWells().filter((w) => !followIsRunning(w));
}
function followRunButtons(w) {
  const running = followIsRunning(w);
  const btn = (value, label, cls) => `<button type="button"
      class="follow-run-btn ${cls}${running === value ? " active" : ""}"
      data-follow-well="${esc(w.name)}" data-follow-running="${value ? "1" : "0"}"
      aria-pressed="${running === value ? "true" : "false"}"
      aria-label="${label} ${esc(w.name)}">${label}</button>`;
  return `<div class="follow-run-choice" role="group" aria-label="تشغيل أو توقف ${esc(w.name)}">
    ${btn(true, "تشغيل", "follow-run-on")}${btn(false, "توقف", "follow-run-off")}</div>
    <div class="follow-run-status">${running ? "شغال" : "مغلق"} · حالة البيانات: ${esc(w.status || "—")}</div>`;
}
function followWellsTable(wells) {
  if (!wells.length) return `<p class="empty">لا توجد آبار للعرض.</p>`;
  const rows = wells.map((w, i) => {
    const running = followIsRunning(w);
    return `<tr class="clickable${wellHighlightClass(w)}${running ? "" : " follow-closed-row"}" data-well="${esc(w.name)}">
      <td>${i + 1}</td>
      <td class="well">${esc(w.name)}${stoppedLamp(w)}
        <span class="badge ${running ? "badge-running" : "badge-closed"}">${running ? "شغال" : "مغلق"}</span></td>
      <td><span class="badge">${esc(w.station)}</span></td>
      <td class="num">${fmt(w.bfpd)}</td>
      <td class="num"><b>${fmt(w.bopd)}</b></td>
      <td class="num">${fmt(w.water)}</td>
      <td class="num">${w.wc === null ? "—" : fmt(w.wc) + "%"}</td>
      <td class="${cmpClass(w.comparison)}">${esc(w.comparison || "—")}</td>
      <td class="follow-run-cell">${followRunButtons(w)}</td>
    </tr>`;
  }).join("");
  return `<div class="table-wrap"><table class="follow-table">
    <thead><tr>
      <th>م</th><th>البئر</th><th>المحطة</th>
      <th class="num">الجروس BFPD</th><th class="num">صافي الزيت BOPD</th>
      <th class="num">المياه</th><th class="num">الواتر كات</th><th>المقارنة</th>
      <th>تشغيل / توقف</th>
    </tr></thead><tbody>${rows}</tbody></table></div>`;
}
function viewFollow() {
  const list = followListWells();
  const listTotals = totalsFor(list);
  const all = followWells();
  const total = totalsFor(all);
  const runningWells = all.filter((w) => followIsRunning(w));
  const closedWells = all.filter((w) => !followIsRunning(w));
  const running = totalsFor(runningWells);
  const closed = totalsFor(closedWells);
  const listRunning = list.filter((w) => followIsRunning(w)).length;
  const listStopped = list.length - listRunning;
  const stoppedNames = list.filter((w) => !followIsRunning(w)).map((w) => w.name);
  const runningClosedExtra = followClosedExtraWells().filter((w) => followIsRunning(w));
  const closedBlock = `<h3 class="sub follow-closed-title">الآبار المغلقة — ${fmtInt(closed.count)} بئر</h3>
    ${partitionBlock("إجمالي الآبار المغلقة", closed, "closed")}
    ${closedWells.length ? followWellsTable(closedWells)
      : `<p class="empty follow-none-closed">مفيش آبار مغلقة دلوقتي — كل آبار المتابعة شغالة.</p>`}
    ${runningClosedExtra.length ? `<h3 class="sub">آبار مغلقة أصلًا رجعت تشتغل — ${fmtInt(runningClosedExtra.length)} بئر</h3>
    ${followWellsTable(runningClosedExtra)}` : ""}`;
  return `<h2 class="section">توتال آبار المتابعة</h2>
  <p class="note">آبار المتابعة الـ<b>${fmtInt(list.length)}</b> كلهم في قائمة واحدة
    تحت بعض من غير تصنيف تنكات ولا أحواض، وجنب كل بئر زرار
    <b class="follow-on-text">تشغيل أخضر</b> وزرار
    <b class="follow-off-text">توقف أحمر</b>. اللي تعمل فعليًا من الـ${fmtInt(list.length)}
    دلوقتي <b>${fmtInt(listRunning)}</b> والمتوقف منهم <b>${fmtInt(listStopped)}</b>${stoppedNames.length ? ` (${stoppedNames.map(esc).join("، ")})` : ""}،
    وبعدهم الآبار المغلقة. أي تغيير محلي على جهاز اللي داس بس.
    <b>IS-151 برّه صفحة المتابعة بس</b> وباقي حساباته زي ما هي.
    بيانات ${esc(DATA.meta.data_date_ar)}.</p>
  <div class="follow-state-summary">
    <div class="follow-state-card is-running"><span>آبار المتابعة في القائمة</span><b>${fmtInt(list.length)} بئر</b>
      <small>تعمل ${fmtInt(listRunning)} · متوقفة ${fmtInt(listStopped)}</small></div>
    <div class="follow-state-card is-closed"><span>الآبار المغلقة</span><b>${fmtInt(closed.count)} بئر</b>
      <small>جروس ${fmt(closed.bfpd)} · زيت ${fmt(closed.bopd)} BOPD</small></div>
  </div>
  ${partitionBlock("توتال آبار المتابعة", total, "cpf2")}
  ${partitionBlock("آبار المتابعة الشغالة", running, "running")}
  <h3 class="sub">آبار المتابعة — ${fmtInt(list.length)} بئر
    <span class="follow-section-state">تعمل ${fmtInt(listRunning)} · متوقفة ${fmtInt(listStopped)}</span></h3>
  ${partitionBlock("إجمالي آبار المتابعة الـ" + fmtInt(list.length), listTotals, "cpf2")}
  ${followWellsTable(list)}
  <div class="follow-under-counts" aria-live="polite">
    <span class="is-running">عدد الآبار اللي تعمل: <b>${fmtInt(listRunning)}</b></span>
    <span class="is-closed">عدد الآبار المتوقفة: <b>${fmtInt(listStopped)}</b></span>
  </div>
  <div class="follow-under-counts follow-under-total" aria-live="polite">
    <span class="is-running">عدد الآبار اللي تعمل في التوتال: <b>${fmtInt(running.count)}</b></span>
    <span class="is-closed">عدد الآبار المتوقفة في التوتال: <b>${fmtInt(closed.count)}</b></span>
  </div>
  ${closedBlock}
  ${partitionBlock("توتال آبار المتابعة — الإجمالي النهائي", total, "all")}`;
}

/* صفحة «آبار على أحواض»: نفس أسلوب وأزرار صفحة تحويلات التنكات —
   تنبيه فوق، بطاقتا إجمالي، وبطاقة لكل بئر فيها مفتاح «على حوض» أو
   «رجوع للمحطة». الافتراضي للخمسة IS-22 وIS-414 وIS-413 وIS-375
   وIS-293 على حوض ومخصومين من قوة المحطة، وأي بئر محطة 2 تانية
   تتحول على حوض من زرار «على حوض» جنبها في جميع الآبار تختفي من
   هناك وتبان هنا. الاختيار محلي على جهاز اللي داس بس. */
function viewBasins() {
  const wells = uniqueWells([...basinWells(), ...basinOnWells()]);
  const choices = loadBasinChoices();
  const onBasin = totalsFor(basinOnWells());
  const tankBasinWells = tankPartitionBasinWells();
  const tankBasin = totalsFor(tankBasinWells);
  const returned = totalsFor(basinReturnedWells());
  const g = generalAccounting();
  const summaryCard = (title, t, cls) => `<div class="tank-summary-card ${cls}">
      <div class="tank-summary-title">${esc(title)}</div>
      <div class="tank-summary-count">${fmtInt(t.count)} بئر</div>
      <div class="kv"><span>الجروس</span><b>${fmt(t.bfpd)} BFPD</b></div>
      <div class="kv"><span>صافي الزيت</span><b>${fmt(t.bopd)} BOPD</b></div>
      <div class="kv"><span>المياه</span><b>${fmt(t.water)} برميل/يوم</b></div>
      <div class="kv"><span>الواتر كات</span><b>${t.wc === null ? "—" : fmt(t.wc) + "%"}</b></div>
    </div>`;
  const cards = wells.map((w) => {
    const on = !!choices[w.name];
    const btn = (value, label, cls) => `<button type="button" class="tank-choice-btn basin-choice-btn ${cls}${on === value ? " active" : ""}"
        data-basin-well="${esc(w.name)}" data-basin-choice="${value ? "1" : "0"}"
        aria-pressed="${on === value ? "true" : "false"}">${label}</button>`;
    return `<article class="tank-summary-card basin-card${on ? " is-on-basin" : " is-returned"}">
      <div class="tank-summary-title"><bdi class="well-name-ltr">${esc(w.name)}</bdi>
        <span class="badge ${on ? "badge-basin" : "badge-onstation"}">${on ? "على حوض" : "رجع للمحطة"}</span></div>
      <div class="tank-summary-count">الحالة: ${esc(w.status || "—")} — ${on ? "على حوض ومخصوم من قوة المحطة" : "على المحطة وداخل في قوتها"}</div>
      <div class="kv"><span>الجروس</span><b>${fmt(w.bfpd)} BFPD</b></div>
      <div class="kv"><span>صافي الزيت</span><b>${fmt(w.bopd)} BOPD</b></div>
      <div class="kv"><span>المياه</span><b>${fmt(w.water)} برميل/يوم</b></div>
      <div class="kv"><span>الواتر كات</span><b>${w.wc === null || w.wc === undefined ? "—" : fmt(w.wc) + "%"}</b></div>
      <div class="kv"><span>الحرارة</span><b>${w.temp === null || w.temp === undefined ? "—" : fmt(w.temp, 0) + "°C"}</b></div>
      <div class="kv"><span>سيكل البخار</span><b>${fmtInt(w.steam)}</b></div>
      <div class="tank-choice basin-choice" role="group" aria-label="حالة ${esc(w.name)} على حوض أو المحطة">
        ${btn(true, "على حوض", "basin-on")}${btn(false, "رجوع للمحطة", "basin-return")}
      </div>
      <div class="tank-choice-status">${on
        ? "الوجهة: <b>على حوض</b> — مخصوم من قوة المحطة بعدده وجروسه وزيته"
        : "الوجهة: <b>المحطة</b> — داخل في عدد قوة المحطة وإنتاجها"}</div>
      <button type="button" class="basin-detail-btn" data-well-card="${esc(w.name)}">بيانات البئر كاملة ‹</button>
    </article>`;
  }).join("");
  return `<h2 class="section">آبار على أحواض</h2>
  <div class="transfer-notice">
    <b>الخصم من قوة المحطة:</b> البئر اللي على حوض بي<b>تخصم من قوة المحطة</b>
    بعدده وجروسه وصافي زيته، و«رجوع للمحطة» بيرجّعه للحساب فورًا.
    قوة المحطة الحالية دلوقتي ${fmtInt(g.final.count)} بئر — جروس ${fmt(g.final.bfpd)} BFPD
    وزيت ${fmt(g.final.bopd)} BOPD — وكامل القوة ${fmtInt(g.before.count)} بئر
    وزيت ${fmt(g.before.bopd)} BOPD.
  </div>
  <p class="note">خمس آبار افتراضيًا على أحواض (IS-22 وIS-414 وIS-413 وIS-375 وIS-293)،
    وزرار «على حوض» جنب كل آبار محطة 2 بس في جميع الآبار: الدوس يخفي
    البئر من جميع الآبار ويظهرها هنا ويخصم عددها وجروسها وصافي زيتها
    من توتال المحطة، و«رجوع للمحطة» يرجّعها لجميع الآبار والحسابات.
    الاختيار بيتحفظ
    <b>محليًا على جهاز اللي داس بس</b> (في متصفحه) — مش بيكتب في الشيت ولا في
    البيانات ولا بيظهر عند حد تاني، زي أزرار تحويلات التنكات. بيانات ${esc(DATA.meta.data_date_ar)}.</p>
  <div class="tank-summary basin-totals">
    ${summaryCard("على أحواض — مخصومة من قوة المحطة", onBasin, "basin-on-card")}
    ${summaryCard("رجعت للمحطة — داخلة في قوتها", returned, "basin-returned-card")}
    ${tankBasinWells.length ? summaryCard("على أحواض من تنكات IS-99 وIS-7 — مخصومة من مجموعتها", tankBasin, "basin-on-card") : ""}
  </div>
  <div class="tank-summary basin-summary">${cards}</div>
  ${tankBasinWells.length ? `<h3 class="sub">على أحواض من تنكات IS-99 وIS-7</h3>
  <p class="note">دي آبار مجموعات التنكات اللي على حوض دلوقتي: معدلاتها مخصومة من إجمالي مجموعتها وعدد الشغالة على التنك، وهي برّه قوة المحطة أصلًا. دوس «على تنك» يرجّعها لمجموعتها، والدوس محلي على جهاز اللي داس بس.</p>
  <div class="unified-list">${tankBasinWells.map((w, i) => `<article class="unified-well tank-partition-well is-deducted">
      <div class="unified-well-head">
        <span class="well-serial" aria-label="تسلسل ${i + 1}">${i + 1}</span>
        <button type="button" class="unified-well-name" data-well-card="${esc(w.name)}">${esc(w.name)}</button>
        ${stoppedLamp(w)}${tankPartitionBadge(w)}${is99Badge(w)}${is7Badge(w)}
      </div>
      <div class="unified-rates">
        <span>الجروس <b>${fmt(w.bfpd)}</b> BFPD</span>
        <span>صافي الزيت <b>${fmt(w.bopd)}</b> BOPD</span>
        <span>المياه <b>${fmt(w.water)}</b></span>
        <span>الواتر كات <b>${w.wc === null || w.wc === undefined ? "—" : fmt(w.wc) + "%"}</b></span>
        <span>الحرارة <b>${w.temp === null || w.temp === undefined ? "—" : fmt(w.temp, 0) + "°"}</b></span>
        <span>سيكل البخار <b>${fmtInt(w.steam)}</b></span>
        <span>الحالة <b>${esc(w.status || "—")}</b></span>
      </div>
      ${tankPartitionButtons(w)}
      <p class="note tank-partition-state">على حوض — معدلاته مخصومة من إجمالي مجموعة التنكات وعدد الشغالة على التنك، ودوس «على تنك» يرجّعها. أي دوس محلي على جهاز اللي داس بس.</p>
    </article>`).join("")}</div>` : ""}
  ${partitionBlock("إجمالي اللي على أحواض", onBasin, "basins")}
  ${tankBasinWells.length ? partitionBlock("إجمالي اللي على أحواض من تنكات IS-99 وIS-7", tankBasin, "basins") : ""}
  ${returned.count ? partitionBlock("إجمالي اللي رجع للمحطة من الأحواض", returned, "cpf2") : ""}`;
}

/* صفحة التحميل: إجمالي التحميل بالمتر المكعب بس (خانة العربيات اتلغت
   بطلب المستخدم 2026-12-20، ومعاها متوسط تحميل السيارة)
   (إدخال المستخدم)، وحسابين للمحطة (بكامل قوة آبارها وبعد التحويلات الحالية) بيتحسبوا لوحدهم من بيانات
   التطبيق الحالية قبل خصم أي آبار — يعني إجمالي اللي على محطة 2 قبل
   تحويل East/West وقبل خصم آبار التنكات المختارة (generalAccounting().before:
   جميع الآبار 68 بس؛ آبار الأحواض IS-414 وIS-413 وIS-22 برّه الحساب)،
   فبيتحدث تلقائيًا مع كل مزامنة بيانات ومش رقم ثابت. الإدخالات بتتحفظ
   محليًا على جهاز اللي كتب بس (localStorage) — ممنوع أي كتابة في الشيت
   أو data.json أو التأثير على أي حد تاني. */
const BARREL_M3 = 0.158987; /* متر مكعب في البرميل الواحد */
const LOADING_KEY = "cpf2-loading-local-v1";
let LOADING_MEM = null;

function loadLoadingInputs() {
  let raw = LOADING_MEM;
  try { raw = window.localStorage.getItem(LOADING_KEY) || raw; } catch (e) { /* in-memory */ }
  let saved = null;
  try { saved = raw ? JSON.parse(raw) : null; } catch (e) { saved = null; }
  const clean = (v) => (typeof v === "string" && /^[0-9]*\.?[0-9]*$/.test(v) ? v : "");
  /* قيمة متر محفوظة بتفضل زي ما هي (حتى لو فاضية بعد المسح)، وأي
     trucks قديمة في التخزين بتتجاهل. خانة عربيات التحميل الفعلية
     اتشالت من التطبيق ده بطلب المستخدم 2026-12-21 (هتبقى في تطبيق
     معدلات إنتاج الحقل بس)، فإجمالي التحميل بالمتر فاضي افتراضيًا
     والمستخدم يكتبه بنفسه، والعينة فاضية افتراضيًا. ترحيل محلي مرة
     واحدة: القيمة الافتراضية القديمة المحفوظة على الجهاز بتتمسح
     (العينة وأي قيمة تانية بتفضل)، وبعدها لو المستخدم كتب نفس
     الرقم بنفسه بيتحفظ عادي. الإدخالات محلية على جهاز اللي كتب بس. */
  const inputs = saved && typeof saved === "object"
    ? { loaded_m3: clean(saved.loaded_m3),
        sample_before_loading: clean(saved.sample_before_loading) }
    : { loaded_m3: "", sample_before_loading: "" };
  if (saved && typeof saved === "object" && saved.cars_removed !== 1
      && inputs.loaded_m3 === "670" /* القيمة الافتراضية القديمة بس */) {
    inputs.loaded_m3 = "";
    saveLoadingInputs(inputs);
  }
  return inputs;
}
function saveLoadingInputs(inputs) {
  LOADING_MEM = JSON.stringify({ ...inputs, cars_removed: 1 });
  try { window.localStorage.setItem(LOADING_KEY, LOADING_MEM); } catch (e) { /* in-memory */ }
}
/* حساب التحميل من توتال الإنتاجية (BOPD) وإجمالي التحميل بالمتر:
   المتبقي بالمتر وبالبرميل. */
function loadingCalc(stationTotals, loadedM3) {
  const productionBopd = stationTotals.bopd;
  const production_m3 = productionBopd * BARREL_M3;
  const loaded = loadedM3 === null || loadedM3 === undefined || Number.isNaN(loadedM3) ? null : loadedM3;
  const rawRemainM3 = loaded === null ? null : production_m3 - loaded;
  /* التساوي على مستوى الرقم المعروض لعُشر متر: فرق أقل من 0.05 م³
     يعتبر صفرًا، فلا يظهر متبقي سالب صغير ولا تنبيه زيادة. */
  const remain_m3 = rawRemainM3 !== null && Math.abs(rawRemainM3) < 0.05 ? 0 : rawRemainM3;
  return {
    production_count: stationTotals.count,
    production_bopd: productionBopd,
    production_bfpd: stationTotals.bfpd,
    production_m3,
    production_m3h: production_m3 / 24,
    production_m3_2h: production_m3 / 12,
    loaded_m3: loaded,
    loaded_bbl: loaded === null ? null : loaded / BARREL_M3,
    remain_m3,
    remain_bbl: remain_m3 === null ? null : remain_m3 / BARREL_M3,
  };
}
/* برتشن حساب تحميل واحد بعنوان صريح: عدد الآبار والجروس وصافي الزيت
   والمتر في 24 ساعة وساعة وساعتين والمتبقي بعد التحميل بالمتر والبرميل.
   المتبقي السالب بيبان كعجز بالسالب ومش بيتصفّر. */
function loadingScenarioHtml(title, calc, cls) {
  const tile = (label, value, unit) => `<div class="load-tile">
      <span>${esc(label)}</span><b>${esc(value)}</b><small>${esc(unit)}</small></div>`;
  const over = calc.remain_m3 !== null && calc.remain_m3 < 0;
  const remainCls = calc.remain_m3 === null ? ""
    : over ? "is-over" : calc.remain_m3 === 0 ? "is-equal" : "is-under";
  return `<section class="load-scenario ${cls}" aria-label="${esc(title)}">
    <div class="load-scenario-head">
      <h3>${esc(title)}</h3>
      <span>${fmtInt(calc.production_count)} بئر</span>
    </div>
    <div class="load-tiles">
      ${tile("الجروس", fmt(calc.production_bfpd), "BFPD")}
      ${tile("صافي الزيت", fmt(calc.production_bopd), "BOPD")}
      ${tile("متر مكعب في 24 ساعة", fmt(calc.production_m3), "م³ / 24 ساعة")}
      ${tile("متر مكعب في ساعة", fmt(calc.production_m3h, 2), "م³ *1 ساعة")}
      ${tile("متر مكعب في ساعتين", fmt(calc.production_m3_2h, 2), "م³ *2 ساعة")}
    </div>
    <div class="load-remain ${remainCls}">
      <span>المتبقي بعد التحميل</span>
      <b>${calc.remain_m3 === null ? "—" : fmt(calc.remain_m3)} <small>متر مكعب${calc.remain_bbl === null ? "" : ` · ${fmtInt(calc.remain_bbl)} برميل`}</small></b>
    </div>
    ${over ? `<p class="note loading-over-note">عجز: إجمالي التحميل أكبر من صافي زيت المحطة في الحساب ده، فالمتبقي طالع بالسالب.</p>` : ""}
  </section>`;
}
/* الحسابين مع بعض: تنبيهات التحميل فوق، وبعدها «المحطة بكامل قوة
   آبارها» من غير خصم أي تحويل، و«المحطة بعد التحويلات الحالية» بعد خصم
   East/West المتحولة على 3 وآبار التنكات المختارة باتحاد المجموعات
   فمفيش خصم مزدوج (generalAccounting). */
/* مؤشر حالة التحميل قدام قوة المحطة الحالية وكامل قوتها، بالألوان
   اللي حددها المستخدم: التحميل أعلى من القوة = تنبيه أحمر، القوة
   أعلى من التحميل = أخضر، متساويين = أصفر. الفرق بيبان دايمًا
   بالمتر والبرميل. التساوي على مستوى الرقم المعروض لعُشر متر
   (فرق أقل من 0.05 م³). لو القوة الحالية هي نفسها كامل القوة
   يظهر مؤشر واحد بدل تكرار نفس الحالة مرتين. */
function loadingStatusHtml(label, powerM3, loaded, extraCls) {
  const diff = loaded - powerM3; /* موجب: التحميل أعلى، سالب: القوة أعلى */
  const absM3 = fmt(Math.abs(diff));
  const absBbl = fmtInt(Math.abs(diff) / BARREL_M3);
  const base = `إجمالي التحميل ${fmt(loaded)} م³، و${label} ${fmt(powerM3)} م³/24 ساعة`;
  if (Math.abs(diff) < 0.05) {
    return `<div class="loading-alert loading-alert-equal ${extraCls}" role="status" aria-live="polite">
      <strong>التحميل مساوي ل${label} والمتبقي صفر</strong>
      <span>${base} — الفرق صفر م³ (صفر برميل).</span>
    </div>`;
  }
  if (diff > 0) {
    return `<div class="loading-alert loading-alert-over ${extraCls}" role="alert" aria-live="polite">
      <strong>تنبيه: التحميل أعلى من ${label}</strong>
      <span>${base} — الزيادة ${absM3} م³ (${absBbl} برميل).</span>
    </div>`;
  }
  return `<div class="loading-alert loading-alert-under ${extraCls}" role="status" aria-live="polite">
    <strong>${label} أعلى من التحميل</strong>
    <span>${base} — المتبقي ${absM3} م³ (${absBbl} برميل).</span>
  </div>`;
}
function loadingAlertsHtml(fullCalc, afterCalc) {
  const loaded = afterCalc.loaded_m3;
  const samePower = Math.abs(fullCalc.production_m3 - afterCalc.production_m3) < 0.05;
  let body;
  if (loaded === null || loaded === undefined) {
    body = `<div class="loading-alert loading-alert-waiting" role="status">
      <strong>اكتب إجمالي التحميل عشان التنبيه يظهر</strong>
      <span>${samePower
        ? `قوة المحطة الحالية وهي نفسها كامل قوتها ${fmt(afterCalc.production_m3)} م³/24 ساعة.`
        : `القوة الحالية ${fmt(afterCalc.production_m3)} م³/24 ساعة، وكامل قوة المحطة ${fmt(fullCalc.production_m3)} م³/24 ساعة.`}</span>
    </div>`;
  } else if (samePower) {
    body = loadingStatusHtml("قوة المحطة الحالية (وهي نفسها كامل قوة المحطة)",
      afterCalc.production_m3, loaded, "");
  } else {
    body = loadingStatusHtml("قوة المحطة الحالية", afterCalc.production_m3, loaded, "")
      + loadingStatusHtml("كامل قوة المحطة", fullCalc.production_m3, loaded, "loading-alert-full");
  }
  return `<section class="loading-alerts" aria-label="تنبيهات التحميل">
    <div class="loading-alerts-head">
      <h3>تنبيهات التحميل</h3>
      <span><i class="alert-dot dot-over"></i>أحمر: التحميل أعلى
        <i class="alert-dot dot-under"></i>أخضر: القوة أعلى
        <i class="alert-dot dot-equal"></i>أصفر: متساويين</span>
    </div>
    ${body}
  </section>`;
}

/* عداد التحميل الكبير زي الداخلي (طلب المستخدم 2026-12-21): قوس وإبرة
   لإجمالي التحميل بالمتر ونسبته من قوة المحطة الحالية، والألارم على
   المؤشر نفسه — أخضر لو القوة أعلى، أصفر لو متساويين، أحمر لو
   التحميل أعلى (التساوي بفرق أقل من 0.05 م³ زي تنبيهات التحميل).
   تحت العداد 3 بطاقات: قوة المحطة الحالية، العينة قبل التحميل،
   والمخزون المتبقى (قوة المحطة الحالية بصافي الزيت بالمتر في
   24 ساعة ناقص إجمالي التحميل المكتوب، وتحته بالبراميل، ولو
   التحميل أعلى يظهر بالسالب وأحمر) — الكارت التالت كان كامل قوة
   المحطة واتبدل بالمخزون المتبقى بطلب المستخدم 2026-12-21 عشان
   ما يحصلش لخبطة، والكارت الأوسط بقى العينة عشان رقم المتبقي
   ما يتكررش مرتين. كامل القوة فضل في كارت العربيات وحسابات
   وتنبيهات الصفحة زي ما هو. العداد من صفر لحد قوة المحطة
   الحالية، ولو التحميل عدّاها الإبرة تقف عند آخر العداد والنسبة
   تبان فوق 100٪. الإدخال فاضي = صفر على العداد والمخزون المتبقى
   هو القوة كلها. */
function loadingGaugeHtml(fullCalc, afterCalc, inputs) {
  const sample = String((inputs || {}).sample_before_loading || "").trim();
  const power = afterCalc.production_m3;
  const loaded = afterCalc.loaded_m3 === null || afterCalc.loaded_m3 === undefined
    ? 0 : afterCalc.loaded_m3;
  const hasInput = afterCalc.loaded_m3 !== null && afterCalc.loaded_m3 !== undefined;
  const diff = loaded - power;
  const state = !hasInput ? "waiting"
    : Math.abs(diff) < 0.05 ? "equal" : diff > 0 ? "over" : "under";
  const color = state === "over" ? "#b42318"
    : state === "equal" ? "#d9a406" : "#1e9e6a";
  const pct = power > 0 ? (loaded / power) * 100 : 0;
  const frac = Math.max(0, Math.min(1, power > 0 ? loaded / power : 0));
  /* قوس 240 درجة فاتح من تحت: بيبدأ من الشمال تحت ويلف مع عقارب
     الساعة لليمين تحت، والإبرة على نفس الاتجاه. */
  const R = 118, C = 2 * Math.PI * R, ARC = C * (240 / 360);
  const ang = (150 + 240 * frac) * Math.PI / 180;
  const nx = 160 + 92 * Math.cos(ang), ny = 150 + 92 * Math.sin(ang);
  const remain = power - loaded;
  const status = state === "waiting" ? "اكتب إجمالي التحميل عشان المؤشر يتحرك"
    : state === "equal" ? "التحميل مساوي لقوة المحطة الحالية والمتبقي صفر"
    : state === "over" ? `تنبيه: التحميل أعلى من قوة المحطة الحالية ب${fmt(diff)} م³`
    : `قوة المحطة الحالية أعلى من التحميل، المتبقي ${fmt(remain)} م³`;
  const card = (label, value, sub, cls) => `<div class="gauge-card ${cls}">
      <span>${esc(label)}</span><b>${esc(value)}</b><small>${esc(sub)}</small></div>`;
  return `<section class="loading-gauge is-${state}" aria-label="عداد التحميل">
    <div class="gauge-wrap">
      <svg class="gauge-svg" viewBox="0 0 320 250" role="img"
        aria-label="إجمالي التحميل ${fmt(loaded)} متر مكعب، ${fmt(pct)}٪ من قوة المحطة الحالية">
        <circle class="gauge-track" cx="160" cy="150" r="${R}"
          stroke-dasharray="${ARC.toFixed(1)} ${C.toFixed(1)}"
          transform="rotate(150 160 150)"></circle>
        <circle class="gauge-arc" cx="160" cy="150" r="${R}" stroke="${color}"
          stroke-dasharray="${(ARC * frac).toFixed(1)} ${C.toFixed(1)}"
          transform="rotate(150 160 150)"></circle>
        <line class="gauge-needle" x1="160" y1="150" x2="${nx.toFixed(1)}" y2="${ny.toFixed(1)}"
          stroke="${color}"></line>
        <circle class="gauge-hub" cx="160" cy="150" r="9" fill="${color}"></circle>
        <text class="gauge-tick" x="52" y="238">0</text>
        <text class="gauge-tick" x="268" y="238">${fmt(power)}</text>
      </svg>
      <div class="gauge-center">
        <span>إجمالي التحميل</span>
        <b>${fmt(loaded)}</b>
        <small>متر مكعب م³</small>
        <strong style="color:${color}">${hasInput ? `${fmt(pct)}٪ من قوة المحطة الحالية` : "—٪ من قوة المحطة الحالية"}</strong>
      </div>
    </div>
    <p class="gauge-status" role="status" aria-live="polite">${esc(status)}</p>
    <div class="gauge-cards">
      ${card("قوة المحطة الحالية", `${fmt(power)} م³`, `صافي ${fmt(afterCalc.production_bopd)} BOPD في 24 ساعة`, "gauge-card-current")}
      ${card("العينة قبل التحميل", sample ? `${sample}٪` : "—", sample ? "النسبة المكتوبة تحت" : "لسه ما اتكتبتش", "gauge-card-sample")}
      ${card("المخزون المتبقى", `${fmt(remain)} م³`, `${fmtInt(remain / BARREL_M3)} برميل`, "gauge-card-remain")}
    </div>
  </section>`;
}

/* خانة العينة قبل التحميل بس، بالنسبة المئوية وفاضية افتراضيًا؛
   المستخدم يحط النسبة بنفسه (مثالها 2٪) وبتتحفظ محليًا على جهازه. */
function sampleHtml(inputs) {
  const sample = String((inputs || {}).sample_before_loading || "").trim();
  return `<section class="treating-tank" aria-label="العينة قبل التحميل">
    <div class="load-scenario-head">
      <h3>العينة قبل التحميل</h3>
      <span>${sample ? esc(sample) + "٪" : "—"}</span>
    </div>
    <p class="tank-meta">${sample
      ? `العينة قبل التحميل: <b>${esc(sample)}٪</b>`
      : "اكتب نسبة العينة قبل التحميل بنفسك، مثال: 2٪."}</p>
  </section>`;
}

/* كارت «قوة المحطة كام عربية؟» في برتشن التحميل
   (طلب المستخدم 2026-12-20 و2026-12-21، زي الداخلي): عربية 60 متر
   وعربية 55 متر بعدد العربيات الكاملة والمتبقي، والحساب
   من صافي الزيت بالمتر في 24 ساعة بس مش الجروس، فبيتغير لوحده مع
   تغير معدلات صافي الزيت والتحويلات والتشغيل والإيقاف. عرض وحساب
   بس — خانة كتابة العربيات ما رجعتش، والإدخال فضل بالمتر. */
function trucksRowHtml(label, calc, cls) {
  const m3 = calc.production_m3;
  const part = (size) => {
    const full = Math.floor(m3 / size);
    const rest = m3 - full * size;
    return `عربية ${size} متر: ${fmtInt(full)} كاملة${rest < 0.05 ? " بالظبط" : ` و${fmt(rest)} م³ في اللي بعدها`}`;
  };
  return `<div class="trucks-row ${cls}">
    <div class="trucks-row-head">
      <span>${esc(label)} — ${fmtInt(calc.production_count)} بئر، صافي ${fmt(calc.production_bopd)} BOPD = ${fmt(m3)} م³/24 ساعة</span>
      <b>${fmt(m3 / 60)} لـ${fmt(m3 / 55)} عربية في اليوم</b>
    </div>
    <p>${part(60)} · ${part(55)}</p>
  </div>`;
}
function trucksBoxHtml(fullCalc, afterCalc) {
  return `<section class="trucks-box" aria-label="قوة المحطة كام عربية من صافي الزيت">
    <div class="load-scenario-head">
      <h3>قوة المحطة كام عربية؟</h3>
      <span>من صافي الزيت — عربية 60 متر وعربية 55 متر</span>
    </div>
    ${trucksRowHtml("الوضع الحالي", afterCalc, "trucks-current")}
    ${trucksRowHtml("بكامل قوتها", fullCalc, "trucks-full")}
    <p class="tank-meta">الحساب من صافي الزيت في 24 ساعة، وبيتغير مع تغير معدلات صافي الزيت والتحويلات والتشغيل والإيقاف.</p>
  </section>`;
}

function loadingResultsHtml(fullCalc, afterCalc, inputs) {
  return `${loadingAlertsHtml(fullCalc, afterCalc)}
  ${loadingScenarioHtml("المحطة بكامل قوتها", fullCalc, "loading-full")}
  ${loadingScenarioHtml("المحطة بعد التحويلات", afterCalc, "loading-after")}
  ${sampleHtml(inputs || {})}`;
}

function loadingCalcs(loadedM3) {
  const g = generalAccounting();
  return {
    full: loadingCalc(g.before, loadedM3),
    after: loadingCalc(g.final, loadedM3),
    accounting: g,
  };
}
/* خانة البراميل جنب خانة المتر: بتتحسب تلقائيًا ×6.2898 وتتحدث
   فورًا مع أي تعديل، وخانة العينة بالنسبة المئوية فاضية افتراضيًا.
   كلها إدخالات محلية على جهاز اللي كتب بس (localStorage). */
const M3_TO_BARRELS = 6.2898;
function loadingBarrels(m3) {
  const v = parseFloat(m3);
  return m3 === "" || m3 === null || m3 === undefined || Number.isNaN(v) || v < 0
    ? null : v * M3_TO_BARRELS;
}
function loadingBarrelsText(m3) {
  const bbl = loadingBarrels(m3);
  return bbl === null ? "—" : fmt(bbl);
}
function viewLoading() {
  const inputs = loadLoadingInputs();
  const calcs = loadingCalcs(
    inputs.loaded_m3 === "" ? null : parseFloat(inputs.loaded_m3));
  const before = calcs.accounting.before;
  const movedCount = calcs.accounting.movedEW.count;
  const tankCount = calcs.accounting.tankExtra.count;
  return `<h2 class="section">صفحة التحميل</h2>
  <p class="page-sub">إجمالي التحميل بالمتر والمتبقي</p>
  <div id="loading-gauge">${loadingGaugeHtml(calcs.full, calcs.after, inputs)}</div>
  ${trucksBoxHtml(calcs.full, calcs.after)}
  <form class="loading-form" id="loading-form">
    <label class="loading-field">
      <span>إجمالي التحميل بالمتر</span>
      <input id="loading-m3" type="number" inputmode="decimal" min="0" step="any"
        placeholder="اكتب المتر" value="${esc(inputs.loaded_m3)}" autocomplete="off">
      <small>متر مكعب م³ — فاضية افتراضيًا وقابلة للتعديل</small>
    </label>
    <label class="loading-field loading-barrels-field">
      <span>إجمالي التحميل بالبراميل</span>
      <output id="loading-barrels" class="loading-barrels-output" aria-live="polite">${esc(loadingBarrelsText(inputs.loaded_m3))}</output>
      <small>برميل — بيتحسب لوحده ×6.2898</small>
    </label>
    <label class="loading-field">
      <span>العينة قبل التحميل</span>
      <input id="sample-before-loading" type="number" inputmode="decimal" min="0" step="any"
        placeholder="مثال: 2٪" value="${esc(inputs.sample_before_loading)}" autocomplete="off">
      <small>بالنسبة المئوية ٪ — فاضية افتراضيًا</small>
    </label>
    <button type="button" class="loading-clear" id="loading-clear">مسح الإدخال</button>
  </form>
  <div id="loading-results">${loadingResultsHtml(calcs.full, calcs.after, inputs)}</div>
  ${currentPowerBlock()}
  <p class="note">إجمالي التحميل بالمتر فاضي افتراضيًا واكتبه بنفسك وقابل للتعديل، وخانة البراميل جنبه بتتحسب ×6.2898 فورًا، وخانة العينة بالنسبة المئوية فاضية افتراضيًا.
    والحسابين بيتحسبوا لوحدهم من بيانات ${esc(DATA.meta.data_date_ar)} وبيتحدثوا
    مع كل تحديث بيانات وحالة تحويل: الأول <b>المحطة بكامل قوة آبارها</b>
    (${fmtInt(before.count)} بئر شغالة: الواقفة واللي على حوض مخصومة من كامل القوة والتحميل${basinReturnedWells().length ? `، و${fmtInt(basinReturnedWells().length)} رجعت من الأحواض للمحطة داخلة` : ""}، من غير خصم أي تحويل)، والتاني <b>المحطة بعد
    التحويلات الحالية</b> بعد خصم East/West المتحولة على 3 وآبار التنكات
    المختارة (IS-140 أو ZS-35) والواقفة واللي على حوض، من غير خصم مزدوج.
    الحالة الحالية على الجهاز ده: ${movedCount ? `${fmtInt(movedCount)} بئر East/West متحول على 3` : "صفر East/West متحول على 3"}${tankCount ? ` و${fmtInt(tankCount)} بئر تنكات مختار مخصوم` : " وصفر آبار تنكات مختارة"} —
    بتتظبط من برتشن جميع الآبار وصفحات <a href="#/station3">محطة 3</a> و<a href="#/tank-is140">تنكات IS-140</a> و<a href="#/tank-zs35">تنكات ZS-35</a> و<a href="#/basins">آبار على أحواض</a>
    فوق الحالة الافتراضية المشتركة. الإدخالات بتتحفظ <b>محليًا على جهاز اللي كتب بس</b>
    — مش بتتكتب في الشيت ولا في البيانات ولا بتظهر عند حد تاني.</p>
  <p class="note">المتبقي في كل حساب = صافي زيت المحطة بالمتر في الحساب ده ناقص إجمالي التحميل بالمتر.
    التحويل: المتر المكعب ×6.2898 = برميل، والبرميل = ${BARREL_M3} م³.</p>`;
}

/* برتشن «حساب الاحتياطي» منفصل (طلب المستخدم 2026-12-22، زي التطبيق
   الداخلي hsb-lhtyty): مقاسات الاستورج قبل/بعد التحميل وبعد الرفع،
   وجروس المحطة وصافي الزيت الداخل جاهزين من قوة المحطة الحالية في
   data.json المنشور (generalAccounting().final بعد خصم الواقف والأحواض
   والمتحول على CPF3؛ East على محطة 2 من 2026-12-30) وبيتغيروا مع كل تحديث/نشر بيانات، وساعات الرفع
   وبلف زيت التريتينج قبل وبعد. الخانتان قابلتان للتعديل اليدوي، وزرار
   «حدّث من CPF2» يرجعهم لقيم المحطة الحالية. إدخالات أي زائر محلية
   على جهازه بس (localStorage) — ممنوع الكتابة في الشيت أو data.json
   أو حالة أي شخص آخر. صفحة التحميل بعدادها وبطاقاتها زي ما هي،
   من غير خانات تنكات فيها؛ الحساب ده في برتشنه المنفصل بس. */
const RESERVE_KEY = "cpf2-reserve-local-v1";
let RESERVE_MEM = null;
const RESERVE_FIELDS = ["storage_before", "storage_after_loading",
  "storage_after_raise", "gross_m3h", "net_m3h", "hours",
  "valve_before", "valve_after"];
function cpf2Rates() {
  const t = generalAccounting().final;
  const round2 = (v) => Math.round(v * 100) / 100;
  return { count: t.count, bfpd: t.bfpd, bopd: t.bopd,
           gross: round2(t.bfpd * 0.006624), net: round2(t.bopd * 0.006624) };
}
function reserveExample() {
  const r = cpf2Rates();
  return { storage_before: "375", storage_after_loading: "150",
    storage_after_raise: "400", gross_m3h: r.gross.toFixed(2),
    net_m3h: r.net.toFixed(2), hours: "3", valve_before: "100",
    valve_after: "250", rates_manual: false };
}
function loadReserveInputs() {
  let raw = RESERVE_MEM;
  try { raw = window.localStorage.getItem(RESERVE_KEY) || raw; } catch (e) { /* in-memory */ }
  let saved = null;
  try { saved = raw ? JSON.parse(raw) : null; } catch (e) { saved = null; }
  if (!saved || typeof saved !== "object") return reserveExample();
  const clean = (v) => (typeof v === "string" && /^[0-9]*\.?[0-9]*$/.test(v) ? v : "");
  const inputs = { rates_manual: !!saved.rates_manual };
  for (const f of RESERVE_FIELDS) inputs[f] = clean(saved[f]);
  /* الجروس والصافي مربوطين بـCPF2: طول ما المستخدم ما عدّلهمش يدويًا،
     بيتحدثوا لوحدهم من قوة المحطة الحالية مع كل بيانات جديدة. */
  if (!inputs.rates_manual) {
    const r = cpf2Rates();
    inputs.gross_m3h = r.gross.toFixed(2);
    inputs.net_m3h = r.net.toFixed(2);
  }
  return inputs;
}
function saveReserveInputs(inputs) {
  RESERVE_MEM = JSON.stringify(inputs);
  try { window.localStorage.setItem(RESERVE_KEY, RESERVE_MEM); } catch (e) { /* in-memory */ }
}
function reserveCalc(inputs) {
  const num = (v) => {
    const n = parseFloat(v);
    return v === "" || v === null || v === undefined || Number.isNaN(n) || n < 0 ? null : n;
  };
  const before = num(inputs.storage_before);
  const afterLoading = num(inputs.storage_after_loading);
  const afterRaise = num(inputs.storage_after_raise);
  const gross = num(inputs.gross_m3h);
  const net = num(inputs.net_m3h);
  const hours = num(inputs.hours);
  const valveBefore = num(inputs.valve_before);
  const valveAfter = num(inputs.valve_after);
  const loaded = before === null || afterLoading === null ? null : before - afterLoading;
  const raise = afterRaise === null || afterLoading === null ? null : afterRaise - afterLoading;
  const grossProduction = gross === null || hours === null ? null : gross * hours;
  const taken = raise === null || grossProduction === null ? null : raise - grossProduction;
  const valveDiff = valveBefore === null || valveAfter === null ? null : valveAfter - valveBefore;
  const valveReturnHours = valveDiff === null || !net || valveDiff <= 0 ? null : valveDiff / net;
  const compensateHours = taken === null || !net || taken <= 0.05 ? null : taken / net;
  return { loaded, raise, grossProduction, taken, valveDiff,
           valveReturnHours, compensateHours };
}
function reserveDurationText(hours) {
  if (hours === null || hours === undefined || Number.isNaN(hours)) return "—";
  const totalMinutes = Math.round(hours * 60);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${fmtInt(h)} ساعة و${fmtInt(m)} دقيقة`;
}
function reserveClockText(hours) {
  if (hours === null || hours === undefined || Number.isNaN(hours)) return "—";
  const totalMinutes = Math.round(hours * 60);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${h}:${String(m).padStart(2, "0")}`;
}
function reserveResultsHtml(inputs) {
  const c = reserveCalc(inputs);
  const tile = (label, value, unit) => `<div class="load-tile">
      <span>${esc(label)}</span><b>${esc(value)}</b><small>${esc(unit)}</small></div>`;
  const taken = c.taken;
  const state = taken === null ? "waiting"
    : Math.abs(taken) < 0.05 ? "equal" : taken > 0 ? "over" : "under";
  const headline = state === "waiting" ? "اكتب المقاسات والمعدلات عشان الحساب يظهر"
    : state === "equal" ? "الاحتياطي ثابت"
    : state === "over" ? "أخدنا من الاحتياطي" : "فائض فوق الاحتياطي";
  const bigValue = taken === null ? "—" : fmt(Math.abs(taken) < 0.05 ? 0 : Math.abs(taken));
  return `<section class="reserve-result is-${state}" aria-label="نتيجة حساب الاحتياطي">
    <span>${esc(headline)}</span>
    <b>${esc(bigValue)} <small>متر مكعب م³</small></b>
    <p>${state === "waiting"
      ? "الحساب بيظهر فورًا أول ما الخانات تكمل."
      : state === "equal"
        ? "رفع الاستورج قد إنتاج الجروس في ساعات الرفع بالظبط."
        : state === "over"
          ? "رفع الاستورج أكبر من إنتاج الجروس في ساعات الرفع، والفرق من الاحتياطي."
          : "إنتاج الجروس في ساعات الرفع أكبر من رفع الاستورج، والفرق فائض فوق الاحتياطي."}</p>
  </section>
  <section class="load-scenario reserve-detail" aria-label="تفنيط حساب الاحتياطي">
    <div class="load-scenario-head"><h3>تفنيط الحساب</h3>
      <span>بيانات ${esc(DATA.meta.data_date_ar)}</span></div>
    <div class="load-tiles">
      ${tile("كمية التحميل", c.loaded === null ? "—" : fmt(c.loaded), "مقاس قبل − مقاس بعد التحميل")}
      ${tile("رفع الاستورج", c.raise === null ? "—" : fmt(c.raise), "مقاس بعد الرفع − مقاس بعد التحميل")}
      ${tile("إنتاج الجروس", c.grossProduction === null ? "—" : fmt(c.grossProduction), "الجروس × ساعات الرفع")}
      ${tile("تغير بلف التريتينج", c.valveDiff === null ? "—" : (c.valveDiff > 0 ? "+" : "") + fmt(c.valveDiff, 0), "البلف بعد − البلف قبل")}
      ${tile("زمن رجوع فرق البلوف", reserveClockText(c.valveReturnHours), c.valveReturnHours === null ? "ساعة:دقيقة على صافي الزيت" : "ساعة:دقيقة — " + reserveDurationText(c.valveReturnHours) + " على صافي الزيت")}
      ${tile("زمن تعويض المأخوذ", reserveClockText(c.compensateHours), c.compensateHours === null ? "مفيش مأخوذ من الاحتياطي" : "ساعة:دقيقة — " + reserveDurationText(c.compensateHours) + " على صافي الزيت")}
    </div>
  </section>`;
}
function viewReserve() {
  const inputs = loadReserveInputs();
  const r = cpf2Rates();
  const field = (id, label, unit) => `<label class="loading-field">
      <span>${esc(label)}</span>
      <input id="reserve-${id}" data-reserve-field="${id}" type="number"
        inputmode="decimal" min="0" step="any" autocomplete="off"
        value="${esc(inputs[id])}">
      <small>${esc(unit)}</small>
    </label>`;
  return `<h2 class="section">حساب الاحتياطي</h2>
  <p class="page-sub">مقاسات الاستورج وبلوف التريتينج والمأخوذ من الاحتياطي</p>
  <p class="note">الجروس وصافي الزيت جايين جاهزين من قوة محطة CPF2 الحالية
    (${fmtInt(r.count)} بئر شغالة: جروس ${fmt(r.bfpd)} BFPD وصافي زيت ${fmt(r.bopd)} BOPD)،
    بيانات ${esc(DATA.meta.data_date_ar)}، وبيتغيروا لوحدهم مع كل تحديث بيانات.
    الخانتين قابلتين للتعديل اليدوي، وزرار «حدّث من CPF2» يرجعهم لقيم المحطة الحالية.
    ${inputs.rates_manual ? "<b>المعدلات الحالية معدّلة يدويًا على الجهاز ده.</b>" : ""}</p>
  <form class="reserve-form" id="reserve-form">
    ${field("storage_before", "مقاس الاستورج قبل التحميل", "متر مكعب م³")}
    ${field("storage_after_loading", "مقاس الاستورج بعد التحميل", "متر مكعب م³")}
    ${field("storage_after_raise", "مقاس الاستورج بعد الرفع", "متر مكعب م³")}
    ${field("hours", "عدد ساعات الرفع / الرمي", "ساعة")}
    ${field("gross_m3h", "الجروس في الساعة بالمتر المكعب", `م³/ساعة — من CPF2: ${fmt(r.gross, 2)} · بيانات ${DATA.meta.data_date_ar}`)}
    ${field("net_m3h", "صافي الزيت في الساعة بالمتر المكعب", `م³/ساعة — من CPF2: ${fmt(r.net, 2)} · بيانات ${DATA.meta.data_date_ar}`)}
    ${field("valve_before", "بلف زيت التريتينج قبل", "مستوى البلف")}
    ${field("valve_after", "بلف زيت التريتينج بعد", "مستوى البلف")}
    <div class="reserve-actions">
      <button type="button" class="reserve-btn reserve-btn-cpf2" id="reserve-cpf2">حدّث من CPF2</button>
      <button type="button" class="reserve-btn" id="reserve-example">رجوع للمثال</button>
      <button type="button" class="reserve-btn reserve-btn-clear" id="reserve-clear">مسح / تصفير</button>
    </div>
  </form>
  <div id="reserve-results">${reserveResultsHtml(inputs)}</div>
  <p class="note">الحساب: التحميل = مقاس قبل − مقاس بعد التحميل، ورفع الاستورج =
    مقاس بعد الرفع − مقاس بعد التحميل، وإنتاج الجروس = الجروس × ساعات الرفع،
    والمأخوذ من الاحتياطي = رفع الاستورج − إنتاج الجروس. زمن رجوع فرق بلوف
    التريتينج وزمن تعويض المأخوذ على صافي الزيت الداخل للمحطة،
    والأزمنة معروضة بصيغة ساعة:دقيقة.
    إدخالاتك محلية على جهازك بس — مش بتتكتب في الشيت ولا في البيانات
    ولا بتظهر عند حد تاني.</p>`;
}

/* صفحة مجموعات التنكات: نفس جدول تقرير المحطة وصيغته بالظبط:
   BBL = (معدل M3 × 24 × 6.2898 × Factor) ÷ عدد الساعات.
   الإدخالات محلية على جهاز المستخدم بس (localStorage). */
const TANK_GROUPS = [
  { id: "group-7", name: "Group-7" },
  { id: "group-102", name: "Group-102" },
  { id: "group-zs-35", name: "Group-zs-35" },
];
const TANK_GROUPS_KEY = "cpf2-tank-groups-local-v1";
let TANK_GROUPS_MEM = null;

function loadTankGroupInputs() {
  let raw = TANK_GROUPS_MEM;
  try { raw = window.localStorage.getItem(TANK_GROUPS_KEY) || raw; } catch (e) { /* in-memory */ }
  let saved = null;
  try { saved = raw ? JSON.parse(raw) : null; } catch (e) { saved = null; }
  const clean = (v) => (typeof v === "string" && /^[0-9]*\.?[0-9]*$/.test(v) ? v : "");
  const out = {};
  TANK_GROUPS.forEach((g) => {
    const row = saved && typeof saved === "object" ? saved[g.id] : null;
    out[g.id] = row && typeof row === "object"
      ? { m3: clean(row.m3), hours: clean(row.hours),
          factor: row.factor === undefined ? "1" : clean(row.factor) }
      : { m3: "", hours: "", factor: "1" };
  });
  return out;
}
function saveTankGroupInputs(inputs) {
  TANK_GROUPS_MEM = JSON.stringify(inputs);
  try { window.localStorage.setItem(TANK_GROUPS_KEY, TANK_GROUPS_MEM); } catch (e) { /* in-memory */ }
}
function tankGroupBbl(row) {
  const m3 = parseFloat(row.m3);
  const hours = parseFloat(row.hours);
  const factor = parseFloat(row.factor);
  if (row.m3 === "" || row.hours === "" || row.factor === ""
      || Number.isNaN(m3) || Number.isNaN(hours) || Number.isNaN(factor)
      || m3 < 0 || hours <= 0 || factor < 0) return null;
  return (m3 * 24 * 6.2898 * factor) / hours;
}
function tankGroupsTotalBbl(inputs) {
  const rows = inputs || loadTankGroupInputs();
  const values = TANK_GROUPS.map((g) => tankGroupBbl(rows[g.id]))
    .filter((v) => v !== null);
  return values.length ? values.reduce((sum, v) => sum + v, 0) : null;
}
function tankGroupResultHtml(row) {
  const bbl = tankGroupBbl(row);
  return bbl === null ? "—" : fmt(bbl);
}
function viewTankGroups() {
  const inputs = loadTankGroupInputs();
  const total = tankGroupsTotalBbl(inputs);
  const rows = TANK_GROUPS.map((g) => {
    const row = inputs[g.id];
    const input = (field, label, placeholder) => `<input
      class="tank-group-input" type="number" inputmode="decimal" min="0" step="any"
      data-tank-group="${g.id}" data-tank-field="${field}"
      aria-label="${esc(g.name)} ${esc(label)}" placeholder="${esc(placeholder)}"
      value="${esc(row[field])}" autocomplete="off">`;
    return `<tr>
      <td class="well tank-group-name">${esc(g.name)}</td>
      <td>${input("m3", "معدل M3", "M3")}</td>
      <td>${input("hours", "عدد الساعات", "ساعة")}</td>
      <td>${input("factor", "Factor", "1")}</td>
      <td class="tank-group-bbl" id="tank-group-bbl-${g.id}">${tankGroupResultHtml(row)}</td>
    </tr>`;
  }).join("");
  return `<h2 class="section">معدلات التنكات (${fmtInt(TANK_GROUPS.length)})</h2>
  <p class="page-sub">معدلات Group-7 وGroup-102 وGroup-zs-35 — دي غير ${esc(tankGroupsLabel())}</p>
  <form id="tank-groups-form">
    <div class="table-wrap tank-groups-wrap">
      <table class="tank-groups-table">
        <thead><tr>
          <th>البئر / المجموعة</th>
          <th class="num">معدل M3</th>
          <th class="num">عدد الساعات</th>
          <th class="num">Factor</th>
          <th class="num">BBL</th>
        </tr></thead>
        <tbody>${rows}</tbody>
        <tfoot><tr>
          <td colspan="4">إجمالي BBL</td>
          <td class="tank-group-bbl" id="tank-groups-total">${total === null ? "—" : fmt(total)}</td>
        </tr></tfoot>
      </table>
    </div>
    <button type="button" class="loading-clear tank-groups-clear" id="tank-groups-clear">مسح المعدلات</button>
  </form>
  <p class="note">اكتب معدل M3 وعدد الساعات، وFactor بيبدأ بـ1 وتقدر تغيّره.
    BBL بيتحسب لوحده بنفس صيغة تقرير المحطة:
    <b dir="ltr">BBL = (M3 × 24 × 6.2898 × Factor) ÷ hours</b>.
    الإدخالات بتتحفظ <b>محليًا على جهاز اللي كتب بس</b> — مش بتتكتب في الشيت
    ولا في البيانات ولا بتظهر عند حد تاني.</p>`;
}


/* برتشن البلوكات + مجموعات التنكات المسماة زي الداخلي، أقسام عرض
   منفصلة برّه قوة المحطة والتحميل. بياناتهم في data.json من Scimitar
   قراءة فقط وبتتحدث مع التصدير/المزامنة. أي إدخال معدل في مجموعات
   التنكات محلي على جهاز اللي كتب بس (localStorage). */
const BLOCK_ORDER = ["A","B","C","D","E","F","G","I","J","K","L","M","ZSB1","ZSB2"];
function blocksData() {
  return DATA.blocks || { date: DATA.meta.data_date, date_ar: DATA.meta.data_date_ar,
    sourceTotal: 0, headerRows: 0, wells: [] };
}
function rawBlockWellsAll() { return blocksData().wells || []; }
/* آبار East المتحولة على CPF3 بياناتها مخفية من البلوكات هنا كمان،
   فمش ظاهرة في قوائم البلوكات ولا بحثها ولا إجمالياتها؛ أول ما ترجع
   CPF2 من زراير الربط تظهر في بلوكها تاني. عدد البلوكات نفسه من
   البيانات الفعلية كلها وبيتكتب جنب الاسم في كل مكان. */
function blockWellsAll() {
  return rawBlockWellsAll().filter((w) => !isEastHidden(w.name));
}
function blocksCount() {
  return new Set(rawBlockWellsAll().map((w) => w.block).filter(Boolean)).size;
}
function blocksLabel() { return `برتشن البلوكات (${fmtInt(blocksCount())})`; }
function tankGroupsCount() { return (tankGroupsData().groups || []).length; }
function tankGroupsLabel() {
  return `مجموعات التنكات (${fmtInt(tankGroupsCount())})`;
}
function blockStatusKey(w) { return String(w.status || "").toLowerCase(); }
function blockStatusLabel(w) {
  const k = blockStatusKey(w);
  return k === "producer" ? "شغالة" : k === "steaming" ? "حقن بخار"
    : k === "soaking" ? "نقع" : k === "venting" ? "تنفيس"
    : k === "troubleshooting" ? "أعطال" : (w.status || "—");
}
/* IS-377 (ISS-377) في البلوكات: رجع تشغيل على محطة 2 من غير
   معدلات، فمفيش ختم إيقاف يدوي. حالته الأصلية في البيانات
   (Troubleshooting بصفر ببيانات 28 ديسمبر) باينة، وهو برّه الشغالة
   حاليًا وإجماليات البلوك والحقل طول ما جروسه صفر، ويدخل طبيعيًا
   أول ما تظهر معدلاته Producer أكبر من صفر. */
function blockCategory(w) {
  if (w.recordDate !== blocksData().date) return "old";
  return blockStatusKey(w) === "producer" && Number(w.bfpd || 0) > 0
    ? "current" : "today";
}
function blockTotals(wells) {
  const current = wells.filter((w) => blockCategory(w) === "current");
  const sum = (key) => current.reduce((a, w) => a + (Number(w[key]) || 0), 0);
  const bfpd = sum("bfpd"), bopd = sum("bopd");
  return { count: wells.length, current: current.length,
    today: wells.filter((w) => blockCategory(w) === "today").length,
    old: wells.filter((w) => blockCategory(w) === "old").length,
    bfpd, bopd, water: bfpd - bopd,
    wc: bfpd > 0 ? (bfpd - bopd) / bfpd * 100 : null };
}
/* مؤشرات صعود ونزول البلوكات: مقارنة أحدث بيانات باللي قبلها،
   والمقارنة السابقة محفوظة في data.json تحت blocks.previous عشان
   تتجدد مع كل نشر بيانات جديد. الحساب على إنتاج البلوك كله بنفس
   تعريف الشغالة حاليًا: Producer وآخر سجلها بتاريخ البيانات،
   والواقفة والسجل القديم برّه الإنتاج في اليومين، وIS-377 الراجع
   تشغيل من غير معدلات برّه إنتاج اليوم الحالي طول ما جروسه صفر،
   وسجل اليوم اللي قبله يفضل محسوب في المقارنة زي ما هو. */
function previousBlocksData() {
  const prev = blocksData().previous;
  return prev && Array.isArray(prev.wells) && prev.wells.length ? prev : null;
}
function blockProductionTotals(wells, date) {
  const current = (wells || []).filter((w) =>
    String(w.status || "").toLowerCase() === "producer" && w.recordDate === date
    && Number(w.bfpd || 0) > 0);
  const round1 = (v) => Math.round(v * 10) / 10;
  return { count: current.length,
    bfpd: round1(current.reduce((a, w) => a + (Number(w.bfpd) || 0), 0)),
    bopd: round1(current.reduce((a, w) => a + (Number(w.bopd) || 0), 0)) };
}
function blockComparison(block) {
  const cur = blocksData(), prev = previousBlocksData();
  if (!prev) return null;
  const pick = (wells) => block ? wells.filter((w) => w.block === block) : wells;
  const before = blockProductionTotals(pick(prev.wells), prev.date);
  const after = blockProductionTotals(pick(cur.wells || []), cur.date);
  const round1 = (v) => Math.round(v * 10) / 10;
  return { before, after,
    bfpdDiff: round1(after.bfpd - before.bfpd),
    bopdDiff: round1(after.bopd - before.bopd),
    beforeDateAr: prev.date_ar || prev.date,
    afterDateAr: cur.date_ar || cur.date };
}
function blockDiffIndicator(diff, unit) {
  const rounded = Math.round(Number(diff || 0) * 10) / 10;
  if (rounded > 0) return `<span class="block-diff cmp-up">▲ +${fmt(rounded)} ${esc(unit)}</span>`;
  if (rounded < 0) return `<span class="block-diff cmp-down">▼ ${fmt(rounded)} ${esc(unit)}</span>`;
  return `<span class="block-diff cmp-flat">■ 0.0 ${esc(unit)}</span>`;
}
function blockComparisonLine(block) {
  const cmp = blockComparison(block);
  if (!cmp) return "";
  return `<span class="block-comparison">
    <span>مقارنة ${esc(cmp.afterDateAr)} قصاد ${esc(cmp.beforeDateAr)}:</span>
    <span>الجروس ${fmt(cmp.before.bfpd)} ← ${fmt(cmp.after.bfpd)} BFPD ${blockDiffIndicator(cmp.bfpdDiff, "برميل/يوم")}</span>
    <span>صافي الزيت ${fmt(cmp.before.bopd)} ← ${fmt(cmp.after.bopd)} BOPD ${blockDiffIndicator(cmp.bopdDiff, "برميل/يوم")}</span>
  </span>`;
}
function blockComparisonTile(block, title) {
  const cmp = blockComparison(block);
  if (!cmp) return "";
  return `<div class="blocks-summary block-comparison-summary">
    <div class="blocks-tile is-comparison"><span>${esc(title)} — مقارنة ${esc(cmp.afterDateAr)} قصاد ${esc(cmp.beforeDateAr)}</span>
      <b>الجروس ${fmt(cmp.before.bfpd)} ← ${fmt(cmp.after.bfpd)} BFPD ${blockDiffIndicator(cmp.bfpdDiff, "برميل/يوم")}</b>
      <small>صافي الزيت ${fmt(cmp.before.bopd)} ← ${fmt(cmp.after.bopd)} BOPD ${blockDiffIndicator(cmp.bopdDiff, "برميل/يوم")}
      · الشغالة حاليًا ${fmtInt(cmp.before.count)} ← ${fmtInt(cmp.after.count)} بئر</small></div>
  </div>`;
}
function blocksHomeCard() {
  const wells = blockWellsAll(), t = blockTotals(wells);
  return sectionCard("#/blocks", "gold", blocksLabel(),
    `${fmtInt(blocksCount())} بلوك · ${fmtInt(t.count)} بئر ظاهر · شغالة حاليًا ${fmtInt(t.current)} · سجل قديم ${fmtInt(t.old)}${eastHiddenWells().length ? ` · و${fmtInt(eastHiddenWells().length)} East على CPF3 مخفية` : ""}`,
    fmt(t.bopd), "BOPD");
}
function blockFilterCounts(wells) {
  const by = (fn) => wells.filter(fn).length;
  return { all: wells.length,
    current: by((w) => blockCategory(w) === "current"),
    today: by((w) => blockCategory(w) === "today"),
    old: by((w) => blockCategory(w) === "old"),
    steaming: by((w) => blockStatusKey(w) === "steaming"),
    soaking: by((w) => blockStatusKey(w) === "soaking"),
    venting: by((w) => blockStatusKey(w) === "venting"),
    troubleshooting: by((w) => blockStatusKey(w) === "troubleshooting") };
}
function filteredBlockWells(wells) {
  const q = normalizeName(state.blocksQ), raw = String(state.blocksQ || "").trim();
  const f = state.blocksFilter || "all";
  let out = wells.filter((w) => {
    if (f === "current" || f === "today" || f === "old") {
      if (blockCategory(w) !== f) return false;
    } else if (f !== "all" && blockStatusKey(w) !== f) return false;
    if (!q && !raw) return true;
    return normalizeName(w.name).includes(q)
      || (w.name === "ISS-377" && "IS377".includes(q))
      || normalizeName(w.block) === q
      || blockStatusLabel(w).includes(raw)
      || (isReturnedNoRates(w) && RETURNED_377_LABEL.includes(raw));
  });
  const num = (w, k) => Number(w[k]) || 0;
  out = [...out].sort((a, b) =>
    state.blocksSort === "bfpd" ? num(b, "bfpd") - num(a, "bfpd")
    : state.blocksSort === "name" ? a.name.localeCompare(b.name, "en", { numeric: true })
    : state.blocksSort === "recordDate"
      ? String(b.recordDate).localeCompare(String(a.recordDate)) || num(b, "bopd") - num(a, "bopd")
      : num(b, "bopd") - num(a, "bopd"));
  return out;
}
function blocksControls(wells) {
  const c = blockFilterCounts(wells), f = state.blocksFilter || "all";
  const chip = (key, label) => `<button type="button" class="unified-chip${f === key ? " active" : ""}"
    data-blocks-filter="${key}" aria-pressed="${f === key}">${label} ${fmtInt(c[key])}</button>`;
  const opt = (key, label) => `<option value="${key}"${state.blocksSort === key ? " selected" : ""}>${label}</option>`;
  return `<form class="search-box blocks-search" id="blocks-search-form">
      <input id="blocks-search-input" type="search" autocomplete="off"
        placeholder="ابحث باسم البئر أو البلوك أو الحالة…" value="${esc(state.blocksQ)}">
      <button type="submit">بحث</button></form>
    <div class="unified-chips" role="group" aria-label="فلتر حالة آبار البلوكات">
      ${chip("all", "الكل")}${chip("current", "شغالة حاليًا")}${chip("today", "مش شغالة اليوم")}
      ${chip("old", "سجل قديم")}${chip("steaming", "حقن بخار")}${chip("soaking", "نقع")}
      ${chip("venting", "تنفيس")}${chip("troubleshooting", "أعطال")}</div>
    <label class="blocks-sort">ترتيب حسب
      <select id="blocks-sort">${opt("bopd", "صافي الزيت")}${opt("bfpd", "الجروس")}
      ${opt("name", "اسم البئر")}${opt("recordDate", "آخر سجل")}</select></label>`;
}
function blockWellCard(w, i) {
  const cat = blockCategory(w);
  const water = w.bwpd !== null && w.bwpd !== undefined ? w.bwpd
    : (w.bfpd !== null && w.bopd !== null && w.bfpd !== undefined && w.bopd !== undefined
       ? w.bfpd - w.bopd : null);
  const catBadge = cat === "current"
    ? `<span class="badge badge-running">شغالة حاليًا</span>`
    : cat === "old" ? `<span class="badge badge-block-old">سجل قديم</span>`
    : `<span class="badge badge-block-today">مش شغالة اليوم</span>`;
  return `<article class="unified-well block-well is-${cat}">
    <div class="unified-well-head">
      <span class="well-serial" aria-label="تسلسل ${i + 1}">${i + 1}</span>
      <span class="unified-well-name">${esc(w.name)}</span>${isReturnedNoRates(w) ? returned377Badge(w) : ""}
      ${catBadge}
      <span class="unified-badges"><span class="badge badge-block">بلوك ${esc(w.block)}</span>
      <span class="badge badge-block-status status-${esc(blockStatusKey(w))}">${esc(blockStatusLabel(w))}</span></span>
    </div>
    <div class="unified-rates">
      <span>الجروس <b>${fmt(w.bfpd)}</b> BFPD</span>
      <span>صافي الزيت <b>${fmt(w.bopd)}</b> BOPD</span>
      <span>المياه <b>${fmt(water)}</b></span>
      <span>الواتر كات <b>${w.wc === null || w.wc === undefined ? "—" : fmt(w.wc) + "%"}</b></span>
      <span>الحرارة <b>${w.temp === null || w.temp === undefined ? "—" : fmt(w.temp, 0) + "°"}</b></span>
      <span>سيكل البخار <b>${fmtInt(w.steam)}</b></span>
      <span>ضغط رأس البئر WHP <b>${w.whp === null || w.whp === undefined || w.whp === "" ? "—" : esc(w.whp)} PSI</b></span>
      <span>ضغط الحقن InjP <b>${w.injP === null || w.injP === undefined ? "—" : fmtInt(w.injP)} PSI</b></span>
      <span>آخر سجل <b>${esc(w.recordDate || "—")}</b></span>
    </div>
    ${isReturnedNoRates(w) ? `<p class="note block-old-note">${esc(RETURNED_377_NOTE)} حالته الأصلية في بيانات البلوكات ${esc(w.status || "—")} بمعدلات صفر.</p>` : ""}
    ${cat === "old" ? `<p class="note block-old-note">سجل قديم — آخر حالة ${esc(blockStatusLabel(w))} بتاريخ ${esc(w.recordDate)}، ومعدلاته برّه الإنتاج الحالي.</p>` : ""}
    ${blockStatusKey(w) === "troubleshooting" ? `<p class="note">سبب العطل مش مسجل في Scimitar؛ المسجل حالة أعطال بس.</p>` : ""}
  </article>`;
}
function blockSummaryTiles(t, totalLabel) {
  return `<div class="blocks-summary">
    <div class="blocks-tile is-current"><span>شغالة حاليًا</span><b>${fmtInt(t.current)} بئر</b>
      <small>جروس ${fmt(t.bfpd)} BFPD · صافي زيت ${fmt(t.bopd)} BOPD · مياه ${fmt(t.water)} · واتر كات ${t.wc === null ? "—" : fmt(t.wc) + "%"}</small></div>
    <div class="blocks-tile is-today"><span>مش شغالة في بيانات اليوم</span><b>${fmtInt(t.today)} بئر</b>
      <small>حقن ونقع وتنفيس وأعطال بتاريخ البيانات</small></div>
    <div class="blocks-tile is-old"><span>سجل قديم</span><b>${fmtInt(t.old)} بئر</b>
      <small>آخر سجلها أقدم من تاريخ البيانات ومعدلاتها برّه الإنتاج الحالي</small></div>
    <div class="blocks-tile"><span>${esc(totalLabel)}</span><b>${fmtInt(t.count)} بئر</b>
      <small>بيانات ${esc(blocksData().date_ar || blocksData().date)}</small></div>
  </div>`;
}
function viewBlocks() {
  const wells = blockWellsAll(), t = blockTotals(wells), bd = blocksData();
  const searching = !!(state.blocksQ || (state.blocksFilter && state.blocksFilter !== "all"));
  const shown = filteredBlockWells(wells);
  const cards = BLOCK_ORDER.filter((b) => wells.some((w) => w.block === b)).map((b) => {
    const arr = wells.filter((w) => w.block === b), bt = blockTotals(arr);
    return `<a class="block-card" href="#/block/${encodeURIComponent(b)}">
      <span class="block-card-head"><b>بلوك ${esc(b)}</b><span>افتح ‹</span></span>
      <span class="block-card-counts">${fmtInt(bt.count)} بئر · شغالة حاليًا ${fmtInt(bt.current)} · مش شغالة اليوم ${fmtInt(bt.today)} · سجل قديم ${fmtInt(bt.old)}</span>
      <span class="block-card-rates">جروس حالي ${fmt(bt.bfpd)} BFPD · صافي زيت ${fmt(bt.bopd)} BOPD</span>
      ${blockComparisonLine(b)}</a>`;
  }).join("");
  const hiddenEast = eastHiddenWells();
  return `<h2 class="section">${esc(blocksLabel())}</h2>
  <p class="note">كل بلوك من الـ${fmtInt(blocksCount())} في صفحة لوحده بآباره وبياناتهم وإجماليه. الشغالة حاليًا بس اللي Producer بمعدلات أكبر من صفر وآخر سجلها بتاريخ البيانات (${esc(bd.date_ar || bd.date)})؛ وIS-377 (ISS-377) ظاهر في بلوك F تشغيل على محطة 2 من غير معدلات وبرّه الشغالة وإجماليات البلوك والحقل طول ما جروسه صفر، ومقارنة اليوم اللي قبله تفضل زي ما هي؛ اللي آخر سجلها أقدم «سجل قديم» بآخر حالة وتاريخ ومعدلاتها برّه الإنتاج الحالي. التطبيق الأصلي كاتب ${fmtInt(bd.sourceTotal)} لأنه حاسب ${fmtInt(bd.headerRows)} صف عنوان ضمن العدد، فالآبار الحقيقية ${fmtInt(rawBlockWellsAll().length)}${hiddenEast.length ? `، والظاهر هنا ${fmtInt(wells.length)} لأن ${fmtInt(hiddenEast.length)} بئر East متحولة على CPF3 بياناتها مخفية من البلوكات وبرّه إجمالياتها الظاهرة: ${hiddenEast.map((w) => esc(w.name)).join("، ")}` : ""}. مؤشرات المقارنة محسوبة على إنتاج كل بلوك وإجمالي الحقل كله في اليومين بنفس تعريف الشغالة حاليًا.</p>
  ${hiddenEast.length ? eastLinkageBlock() : ""}
  ${blockComparisonTile(null, "إجمالي الحقل")}
  ${blockSummaryTiles(t, "كل آبار البلوكات")}
  ${blocksControls(wells)}
  ${searching ? `<h3 class="sub">نتيجة البحث والفلتر — ${fmtInt(shown.length)} بئر</h3>
      ${shown.length ? `<div class="unified-list">${shown.map(blockWellCard).join("")}</div>`
        : `<p class="empty">مفيش آبار ظاهرة مطابقة للبحث أو الفلتر.${hiddenEast.some((w) => normalizeName(w.name).includes(normalizeName(state.blocksQ))) ? " البئر اللي بتدور عليها East متحولة على CPF3 وبياناتها مخفية — زراير ربطها فوق." : ""}</p>`}`
    : `<h3 class="sub">البلوكات (${fmtInt(blocksCount())})</h3><div class="block-grid">${cards}</div>`}`;
}
function viewBlock(block) {
  const wells = blockWellsAll().filter((w) => w.block === block);
  if (!wells.length) return `<p class="empty">البلوك ده مش موجود في البيانات.</p>
    <p><a class="back" href="#/blocks">← رجوع ل${esc(blocksLabel())}</a></p>`;
  const t = blockTotals(wells);
  const searching = !!(state.blocksQ || (state.blocksFilter && state.blocksFilter !== "all"));
  const shown = filteredBlockWells(wells);
  let body;
  if (searching) {
    body = shown.length ? `<div class="unified-list">${shown.map(blockWellCard).join("")}</div>`
      : `<p class="empty">مفيش آبار مطابقة للبحث أو الفلتر في البلوك ده.</p>`;
  } else {
    let offset = 0;
    const group = (title, cat) => {
      const arr = filteredBlockWells(wells.filter((w) => blockCategory(w) === cat));
      if (!arr.length) return "";
      const html = `<h3 class="sub">${title} — ${fmtInt(arr.length)} بئر</h3>
        <div class="unified-list">${arr.map((w, i) => blockWellCard(w, offset + i)).join("")}</div>`;
      offset += arr.length; return html;
    };
    body = group("الشغالة حاليًا", "current")
      + group("اللي مش شغالة في بيانات اليوم", "today")
      + group("السجل القديم", "old");
  }
  const hiddenInBlock = rawBlockWellsAll().filter((w) => w.block === block && isEastHidden(w.name));
  return `<p><a class="back" href="#/blocks">← ${esc(blocksLabel())}</a></p>
  <h2 class="section">بلوك ${esc(block)}</h2>
  <p class="note">إجمالي البلوك محسوب من الشغالة حاليًا الظاهرة بس. ضغط رأس البئر WHP وضغط الحقن InjP ظاهرين في كارت كل بئر بكل الحالات، والشرطة معناها مش مسجل.${hiddenInBlock.length ? ` ${fmtInt(hiddenInBlock.length)} بئر East من البلوك ده متحولة على CPF3 وبياناتها مخفية وبرّه الإجمالي: ${hiddenInBlock.map((w) => esc(w.name)).join("، ")}.` : ""}</p>
  ${hiddenInBlock.length ? eastLinkageBlock({ onlyNames: hiddenInBlock.map((w) => w.name) }) : ""}
  ${blockComparisonTile(block, `بلوك ${block}`)}
  ${blockSummaryTiles(t, "كل آبار البلوك")}
  ${blocksControls(wells)}
  ${body}`;
}

const NAMED_TANK_GROUPS_KEY = "cpf2-named-tank-groups-local-v1";
function tankGroupsData() {
  return DATA.tankGroups || { date: DATA.meta.data_date, date_ar: DATA.meta.data_date_ar, groups: [], wells: [] };
}
function namedTankGroupWells(group) {
  const byName = new Map((tankGroupsData().wells || []).map((w) => [w.name, w]));
  const names = [...(group.wells || [])];
  /* IS-125 تاسع آبار IS-99 بطلب المستخدم 2026-12-22، ورجع على التنك 2026-12-29. */
  if (group.id === "IS-99" && !names.includes("IS-125")) names.push("IS-125");
  return names.map((n) => byName.get(n) || BY_NAME.get(n)).filter(Boolean)
    .filter((w) => !isEastHidden(w.name));
}
function namedTankGroupTotals(group) {
  /* إجمالي IS-99 وIS-7 للشغالة على التنك فعليًا بس: اللي على حوض
     والواقف/العطل مخصومين من
     الإجمالي والعدد، ويرجعوا وقت الرجوع على التنك والتشغيل. */
  const wells = namedTankGroupWells(group).filter((w) =>
    (group.id !== "IS-99" && group.id !== "IS-7") ||
    (tankPartitionRoute(w) === "tank" && Number(w.bfpd || 0) > 0));
  const sum = (k) => wells.reduce((a, w) => a + (Number(w[k]) || 0), 0);
  const bfpd = sum("bfpd"), bopd = sum("bopd");
  return { count: wells.length, bfpd, bopd, water: bfpd - bopd,
    wc: bfpd > 0 ? (bfpd - bopd) / bfpd * 100 : null };
}
function loadNamedTankInputs() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(NAMED_TANK_GROUPS_KEY) || "{}") || {}; }
  catch (e) { saved = {}; }
  const out = {};
  for (const g of tankGroupsData().groups || []) {
    const s = saved[g.id] || {};
    out[g.id] = { m3: s.m3 ?? "", hours: s.hours ?? "", factor: s.factor ?? "1" };
  }
  return out;
}
function saveNamedTankInputs(inputs) {
  try { localStorage.setItem(NAMED_TANK_GROUPS_KEY, JSON.stringify(inputs)); } catch (e) {}
}
function namedTankBbl(row) {
  const m3 = parseFloat(row.m3), hours = parseFloat(row.hours), factor = parseFloat(row.factor);
  if ([m3, hours, factor].some((v) => Number.isNaN(v)) || hours <= 0) return null;
  return m3 * 24 * 6.2898 * factor / hours;
}
function namedTankTotalBbl(inputs) {
  const vals = Object.values(inputs || loadNamedTankInputs()).map(namedTankBbl).filter((v) => v !== null);
  return vals.length ? vals.reduce((a, v) => a + v, 0) : null;
}
function namedTankGroupsHomeCard() {
  const groups = tankGroupsData().groups || [];
  const total = namedTankTotalBbl();
  return sectionCard("#/named-tank-groups", "teal", tankGroupsLabel(),
    `${fmtInt(groups.length)} مجموعة · كل مجموعة صفحة لوحدها بالمعدل وآبارها`,
    total === null ? fmtInt(groups.length) : fmt(total),
    total === null ? "مجموعات" : "BBL");
}
function viewNamedTankGroups() {
  const groups = tankGroupsData().groups || [], inputs = loadNamedTankInputs();
  const total = namedTankTotalBbl(inputs);
  const cards = groups.map((g) => {
    const t = namedTankGroupTotals(g), bbl = namedTankBbl(inputs[g.id]);
    return `<a class="block-card tank-group-card" href="#/tank-group/${encodeURIComponent(g.id)}">
      <span class="block-card-head"><b>${esc(g.name)}</b><span>افتح ‹</span></span>
      <span class="block-card-counts">${g.wells.length ? `${fmtInt(t.count)} بئر · جروس ${fmt(t.bfpd)} BFPD · صافي زيت ${fmt(t.bopd)} BOPD` : "صفحة حساب المعدل بس"}</span>
      <span class="block-card-rates">${esc(g.note || "")}${bbl === null ? "" : ` · BBL ${fmt(bbl)}`}</span></a>`;
  }).join("");
  return `<h2 class="section">${esc(tankGroupsLabel())}</h2>
  <p class="note">الـ${fmtInt(tankGroupsCount())} مجموعة، كل مجموعة في صفحة لوحدها: معدل M3 وعدد الساعات وFactor بيبدأ بـ1، وBBL بيتحسب بصيغة معدل M3 × 24 × 6.2898 × Factor ÷ عدد الساعات. إدخالاتك محلية على جهازك بس ومش بتظهر عند حد تاني. بيانات الآبار ${esc(tankGroupsData().date_ar || tankGroupsData().date)} من Scimitar قراءة فقط. دي غير «معدلات التنكات (${fmtInt(TANK_GROUPS.length)})» Group-7 وGroup-102 وGroup-zs-35.</p>
  <div class="blocks-summary"><div class="blocks-tile is-current"><span>إجمالي BBL لكل المجموعات</span>
    <b id="named-tank-total">${total === null ? "—" : fmt(total)} BBL</b>
    <small>بيتحسب من إدخالاتك المحلية على الجهاز ده بس</small></div></div>
  <div class="block-grid">${cards}</div>
  <button type="button" class="loading-clear" id="named-tank-clear-all">مسح كل إدخالات المجموعات</button>`;
}
function viewNamedTankGroup(id) {
  const group = (tankGroupsData().groups || []).find((g) => g.id === id);
  if (!group) return `<p class="empty">المجموعة دي مش موجودة.</p>
    <p><a class="back" href="#/named-tank-groups">← رجوع ل${esc(tankGroupsLabel())}</a></p>`;
  const wells = namedTankGroupWells(group), t = namedTankGroupTotals(group);
  const row = loadNamedTankInputs()[group.id], bbl = namedTankBbl(row);
  const field = (key, label, step) => `<label class="named-tank-field"><span>${label}</span>
    <input class="named-tank-input" data-named-tank-field="${key}" type="number" inputmode="decimal"
      min="0" step="${step}" value="${esc(row[key])}"></label>`;
  const wellCards = wells.map((w, i) => `<article class="unified-well">
    <div class="unified-well-head"><span class="well-serial">${i + 1}</span>
      <span class="unified-well-name">${esc(w.name)}</span>
      ${Number(w.bfpd || 0) === 0 && (group.id === "IS-99" || group.id === "IS-7") ? `<span class="stopped-lamp${alarmOn() ? " is-lit" : " is-off"}" role="status"><i aria-hidden="true"></i>${w.name === "IS-102" ? "واقف / عطل" : "واقف"}</span>` : ""}${tankPartitionBadge(w)}
      <span class="unified-badges"><span class="badge badge-block">${esc(group.name)}</span></span></div>
    <div class="unified-rates">
      <span>الجروس <b>${fmt(w.bfpd)}</b> BFPD</span>
      <span>صافي الزيت <b>${fmt(w.bopd)}</b> BOPD</span>
      <span>المياه <b>${fmt(w.water)}</b></span>
      <span>الواتر كات <b>${w.wc === null || w.wc === undefined ? "—" : fmt(w.wc) + "%"}</b></span>
      <span>الحرارة <b>${w.temp === null || w.temp === undefined ? "—" : fmt(w.temp, 0) + "°"}</b></span>
      <span>سيكل البخار <b>${fmtInt(w.steam)}</b></span>
    </div>${tankPartitionButtons(w)}</article>`).join("");
  return `<p><a class="back" href="#/named-tank-groups">← ${esc(tankGroupsLabel())}</a></p>
  <h2 class="section">${esc(group.name)}</h2>
  <p class="note">${esc(group.note || "")} بيانات ${esc(tankGroupsData().date_ar || tankGroupsData().date)}.</p>
  <form id="named-tank-form" data-named-tank-group="${esc(group.id)}">
    <div class="named-tank-fields">
      ${field("m3", "معدل M3", "0.01")}${field("hours", "عدد الساعات", "0.01")}${field("factor", "Factor", "0.01")}
      <div class="named-tank-result"><span>BBL</span><b id="named-tank-bbl">${bbl === null ? "—" : fmt(bbl)}</b></div>
    </div>
    <button type="button" class="loading-clear" id="named-tank-clear">مسح إدخالات المجموعة</button>
  </form>
  <p class="note">الإدخالات بتتحفظ محليًا على جهاز اللي كتب بس — مش بتتكتب في الشيت ولا في البيانات ولا بتظهر عند حد تاني.</p>
  ${wells.length ? `<h3 class="sub">آبار المجموعة — ${fmtInt(t.count)} بئر</h3>
    <p class="note">إجمالي الآبار: جروس ${fmt(t.bfpd)} BFPD · صافي زيت ${fmt(t.bopd)} BOPD · مياه ${fmt(t.water)} برميل/يوم · واتر كات ${t.wc === null ? "—" : fmt(t.wc) + "%"}.</p>
    <div class="unified-list">${wellCards}</div>`
    : `<p class="empty">قائمة آبار المجموعة لسه ما اتبعتتش، فالصفحة دي لحساب المعدل بس ومش مخترعين آبارها.</p>`}`;
}

function normalizeName(s) {
  return String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function searchWells(q) {
  const needle = normalizeName(q);
  const raw = String(q || "").trim();
  if (!needle && !raw) return [];
  return DATA.wells.filter((w) => {
    if (w.tag && raw && w.tag.includes(raw)) return true;
    if (!needle) return false;
    const name = normalizeName(w.name);
    const digits = name.replace(/^[A-Z]+/, "");
    /* IS-377 هو ISS-377 المسجل، فيتلاقى بالبادئتين. */
    const alias = w.name === "ISS-377" ? "IS377" : null;
    return name.includes(needle) || digits === needle || digits.startsWith(needle)
      || (alias && (alias.includes(needle) || needle === alias));
  });
}

function viewSearch() {
  const q = state.searchQ;
  const matched = searchWells(q);
  /* East المتحولة على CPF3: البحث يبين الرسالة والعدد والأسماء
     وزراير الربط بس، من غير أي بيانات، لا من آبار المحطة ولا من
     البلوكات ولا من مجموعات التنكات. */
  const hiddenEast = matched.filter((w) => isEastHidden(w.name));
  const results = matched.filter((w) => !isEastHidden(w.name));
  const needle = normalizeName(q);
  const blockResults = needle ? blockWellsAll().filter((w) =>
    normalizeName(w.name).includes(needle)
    || (w.name === "ISS-377" && "IS377".includes(needle))) : [];
  const tankResults = needle ? (tankGroupsData().groups || []).flatMap((g) =>
    namedTankGroupWells(g).filter((w) => normalizeName(w.name).includes(needle))
      .map((w) => ({ group: g, well: w }))) : [];
  return `<h2 class="section">بحث عن بئر</h2>
  <form class="search-box" id="search-form">
    <input id="search-input" type="search" autocomplete="off"
      placeholder="اسم البئر أو رقمه… مثال: IS-415 أو 415" value="${esc(q)}">
    <button type="submit">بحث</button>
  </form>
  ${q ? ((results.length || blockResults.length || tankResults.length || hiddenEast.length)
      ? `${hiddenEast.length ? eastLinkageBlock({ onlyNames: hiddenEast.map((w) => w.name) }) : ""}
         ${results.length ? `<p class="note">لقينا ${results.length} بئر ظاهر في آبار المحطة وCPF-3. دوس على البئر لعرض بياناته كاملة.</p>
         ${wellsTable(results, { station: true })}` : ""}
         ${blockResults.length ? `<h3 class="sub">من ${esc(blocksLabel())} — ${fmtInt(blockResults.length)} بئر</h3>
           <div class="unified-list">${blockResults.map(blockWellCard).join("")}</div>` : ""}
         ${tankResults.length ? `<h3 class="sub">من ${esc(tankGroupsLabel())} — ${fmtInt(tankResults.length)} بئر</h3>
           <div class="block-grid">${tankResults.map(({ group, well }) =>
             `<a class="block-card" href="#/tank-group/${encodeURIComponent(group.id)}">
               <span class="block-card-head"><b>${esc(well.name)}</b><span>افتح ‹</span></span>
               <span class="block-card-counts">${esc(group.name)} · جروس ${fmt(well.bfpd)} BFPD · صافي زيت ${fmt(well.bopd)} BOPD</span></a>`).join("")}</div>` : ""}`
      : `<p class="empty">مفيش بئر بالاسم أو الرقم ده.</p>`)
    : `<p class="empty">اكتب اسم البئر أو رقمه وهتظهر بياناته.</p>`}`;
}

function historyChart(history) {
  const pts = history.filter((h) => h.bopd !== null && h.bopd !== undefined);
  if (pts.length < 2) return "";
  const W = 720, H = 220, P = 34;
  const max = Math.max(...pts.map((h) => Math.max(h.bfpd || 0, h.bopd || 0)), 1) * 1.1;
  const x = (i) => P + (W - 2 * P) * (i / (pts.length - 1));
  const y = (v) => H - P - (H - 2 * P) * (v / max);
  const line = (key) => pts.map((h, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(h[key] || 0).toFixed(1)}`).join(" ");
  return `<div class="chart">
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="رسم تطور الإنتاج">
      <line x1="${P}" y1="${H - P}" x2="${W - P}" y2="${H - P}" stroke="#d7e3e6"/>
      <line x1="${P}" y1="${P}" x2="${P}" y2="${H - P}" stroke="#d7e3e6"/>
      <path d="${line("bfpd")}" fill="none" stroke="#0e7c86" stroke-width="2.5"/>
      <path d="${line("bopd")}" fill="none" stroke="#d9a441" stroke-width="2.5"/>
      <text x="${P}" y="${H - 10}" font-size="12" fill="#5b7480">${esc(pts[0].date)}</text>
      <text x="${W - P}" y="${H - 10}" font-size="12" fill="#5b7480" text-anchor="end">${esc(pts[pts.length - 1].date)}</text>
      <text x="${P + 4}" y="${P - 10}" font-size="12" fill="#5b7480">${fmt(max / 1.1, 0)}</text>
    </svg>
    <div class="legend">
      <span><i style="background:#0e7c86"></i>الجروس BFPD</span>
      <span><i style="background:#d9a441"></i>صافي الزيت BOPD</span>
    </div>
  </div>`;
}

function viewWell(name) {
  const w = BY_NAME.get(name);
  if (!w) return `<p class="empty">البئر ده مش موجود في البيانات.</p>
                 <p><a class="back" href="#/search">← رجوع للبحث</a></p>`;
  if (isEastHidden(w.name)) {
    return `<p><a class="back" href="#/search">← بحث</a></p>
    <h2 class="section">${esc(w.name)} — East متحولة على CPF3</h2>
    <p class="note">البئر دي متحولة على CPF3، فبياناتها مخفية خالص من تطبيق
      آبار CPF2 هنا وظاهر اسمها وزراير ربطها بس. دوس CPF2 يرجّعها على
      جهازك بكل بياناتها والألارم ويدخلها الحسابات المحلية.</p>
    ${eastLinkageBlock({ onlyNames: [w.name] })}`;
  }
  const groups = w.groups.map((g) => GROUP_LABELS[g] || g).join("، ");
  const card = (label, value, unit) => `<div class="card">
      <div class="label">${esc(label)}</div>
      <div class="value">${esc(value)}</div>
      <div class="unit">${esc(unit)}</div></div>`;
  const hist = [...(w.history || [])].slice(-14).reverse();
  const histRows = hist.map((h) => `<tr>
      <td class="num">${esc(h.date)}</td><td class="num">${fmt(h.bfpd)}</td>
      <td class="num"><b>${fmt(h.bopd)}</b></td>
      <td class="num">${h.wc === null || h.wc === undefined ? "—" : fmt(h.wc) + "%"}</td></tr>`).join("");
  return `<p><a class="back" href="#/search">← بحث</a></p>
  ${isEastName(w.name) ? eastLinkageBlock({ onlyNames: [w.name] }) : ""}
  <div class="well-hero${isEastName(w.name) && alarmOn() ? " alarm-lit" : ""}">
    <div class="well-head">
      <h2>${esc(w.name)}${stoppedLamp(w)}${workoverBadge(w)}</h2>
      ${w.tag ? `<span class="badge badge-well-tag">${esc(w.tag)}</span>` : ""}
      <span class="badge light">${esc(w.station)}</span>${wellSourceBadge(w)}${is99Badge(w)}${is7Badge(w)}${tankPartitionBadge(w)}
      <span class="badge light">${esc(w.status || "—")}</span>
      ${isTransferred(w.name) ? '<span class="badge badge-transferred">متحول برّه المحطة</span>' : ""}
    </div>
    <p>بيانات ${esc(DATA.meta.data_date_ar)} — ${esc(groups)}</p>
    ${isReturnedNoRates(w) ? `<p class="note">${esc(w.returned_note || RETURNED_377_NOTE)}</p>` : ""}
    <div class="well-controls">${runButtons(w)}${npButton(w)}</div>
    <div class="hero-big">${fmt(w.bopd)} <span>BOPD صافي زيت</span></div>
  </div>
  <div class="detail-grid">
    ${card("الجروس", fmt(w.bfpd), "BFPD")}
    ${card("صافي الزيت", fmt(w.bopd), "BOPD")}
    ${card("المياه", fmt(w.water), "برميل/يوم")}
    ${card("الواتر كات", w.wc === null ? "—" : fmt(w.wc) + "%", "")}
    ${card("الحرارة", w.temp === null ? "—" : fmt(w.temp, 0) + "°", "°C")}
    ${card("سيكل البخار", fmtInt(w.steam), "برميل")}
  </div>
  <div class="totals">
    <div class="kv"><span>المقارنة بصافي الزيت</span>
      <b class="${cmpClass(w.comparison)}">${esc(w.comparison || "—")}</b></div>
    <div class="kv"><span>المعدل المقارن بيه</span><b>${fmt(w.compared_bopd)} BOPD</b></div>
    <div class="kv"><span>DFL</span><b>${fmt(w.dfl, 0)}</b></div>
    <div class="kv"><span>في أفضل 30؟</span><b>${esc(w.top30 || "—")}${w.rank ? ` — ترتيب ${w.rank}` : ""}</b></div>
    <div class="kv"><span>حالة التحويل</span><b>${isTransferred(w.name)
      ? "متحول — من " + esc(fmtTime((effectiveTransfer().get(w.name) || {}).at))
      : "على المحطة"}</b></div>
    <div class="kv"><span>صافي الزيت بالمتر المكعب *1 ساعة</span>
      <b>${w.bopd === null ? "—" : fmt(w.bopd * 0.006624, 2)} م³/ساعة</b></div>
  </div>
  <h3 class="sub">تطور الإنتاج</h3>
  ${historyChart(w.history || []) ||
    `<p class="note">لسه يوم واحد متسجل للبئر ده، والرسم هيظهر أول ما يتسجل يوم تاني مع التحديث الجاي.</p>`}
  ${hist.length ? `<div class="table-wrap" style="margin-top:.8rem"><table>
      <thead><tr><th class="num">التاريخ</th><th class="num">الجروس BFPD</th>
      <th class="num">صافي الزيت BOPD</th><th class="num">الواتر كات</th></tr></thead>
      <tbody>${histRows}</tbody></table></div>` : ""}`;
}

const ROUTES = { overview: viewOverview, "folder-station": viewFolderStation,
                 "folder-tanks": viewFolderTanks, "folder-field": viewFolderField,
                 all: viewAll, top30: viewTop30, cpf2: viewCpf2,
                 station3: viewStation3, "tank-is140": viewTankIs140,
                 "tank-zs35": viewTankZs35,
                 cpf3: viewStation3, transfer: viewAll, tanks: viewAll,
                 basins: viewBasins, follow: viewFollow,
                 strength: viewStrength, nonproducing: viewNonProducing,
                 loading: viewLoading, reserve: viewReserve, "tank-groups": viewTankGroups,
                 "tank-is99": () => viewTankPartition("is99"),
                 "tank-is7": () => viewTankPartition("is7"),
                 blocks: viewBlocks, "named-tank-groups": viewNamedTankGroups,
                 search: viewSearch };

function render() {
  if (!DATA) return;
  const hash = location.hash.replace(/^#\/?/, "") || "overview";
  const [route, arg] = hash.split("/");
  document.querySelectorAll("#tabs a, #bottom-nav a, .more-grid a[data-route]").forEach((a) =>
    a.classList.toggle("active", a.dataset.route === route));
  const moreBtn = document.getElementById("more-btn");
  if (moreBtn) moreBtn.classList.toggle("active",
    ["folder-station", "folder-tanks", "folder-field", "top30", "cpf2", "station3", "tank-is140", "tank-zs35", "tank-is99", "tank-is7", "basins", "loading", "reserve", "strength", "nonproducing", "tank-groups", "blocks", "block", "named-tank-groups", "tank-group", "follow"].includes(route));
  const backBtn = document.getElementById("back-btn");
  if (backBtn) backBtn.hidden = route === "overview";
  closeMore();
  $app.innerHTML = route === "well"
    ? viewWell(decodeURIComponent(arg || ""))
    : route === "block" ? viewBlock(decodeURIComponent(arg || ""))
    : route === "tank-group" ? viewNamedTankGroup(decodeURIComponent(arg || ""))
    : (ROUTES[route] || viewOverview)();
  bind();
  window.scrollTo({ top: 0 });
}

function bind() {
  $app.querySelectorAll("tr[data-well]").forEach((tr) =>
    tr.addEventListener("click", () => {
      location.hash = "#/well/" + encodeURIComponent(tr.dataset.well);
    }));
  $app.querySelectorAll("[data-well-card]").forEach((card) => {
    const open = () => {
      location.hash = "#/well/" + encodeURIComponent(card.dataset.wellCard);
    };
    card.addEventListener("click", open);
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); }
    });
  });
  $app.querySelectorAll("[data-goto-tab]").forEach((a) =>
    a.addEventListener("click", () => {
      const [page, tab] = a.dataset.gotoTab.split(":");
      if (page === "cpf2") state.cpf2Tab = tab;
      if (page === "cpf3") state.cpf3Tab = tab;
    }));
  $app.querySelectorAll("[data-cpf2tab]").forEach((b) =>
    b.addEventListener("click", () => { state.cpf2Tab = b.dataset.cpf2tab; render(); }));
  $app.querySelectorAll("[data-cpf3tab]").forEach((b) =>
    b.addEventListener("click", () => { state.cpf3Tab = b.dataset.cpf3tab; render(); }));
  $app.querySelectorAll("[data-transfer]").forEach((b) =>
    b.addEventListener("click", () => {
      state.transferDir = b.dataset.transfer || null;
      state.transferText = b.dataset.transfer
        ? "تحويل " + (b.dataset.transfer === "east" ? "East" : "West") : "";
      render();
    }));
  $app.querySelectorAll("[data-transfer-all]").forEach((b) =>
    b.addEventListener("click", () => {
      const fromAll = !!b.closest("#all-transfer");
      applyTransfer(transferGroupWells(b.dataset.transferAll).map((w) => w.name), b.dataset.to === "1");
      render();
      /* من أزرار «جميع الآبار» خليك عند الأزرار عشان ترجّع على طول من
         غير ما تنزل الجدول كله تاني؛ الحالة والإجماليات قدامك تحتها. */
      if (fromAll) {
        const block = document.getElementById("all-transfer");
        if (block) block.scrollIntoView({ block: "start" });
      }
    }));
  $app.querySelectorAll("[data-transfer-well]").forEach((b) =>
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      applyTransfer([b.dataset.transferWell], b.dataset.to === "1");
      render();
    }));
  $app.querySelectorAll("[data-transfer-reset]").forEach((b) =>
    b.addEventListener("click", () => { clearLocalTransfer(); render(); }));
  /* زراير ربط East: CPF2 يرجّع وCPF3 يحوّل، للمجموعة ولكل بئر.
     الدوس محلي على جهاز اللي داس بس (applyTransfer بيكتب في
     localStorage فوق الحالة الافتراضية) — مفيش أي كتابة في الشيت
     أو data.json أو حالة أي حد تاني. */
  $app.querySelectorAll("[data-east-well]").forEach((b) =>
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      const y = window.scrollY;
      applyTransfer([b.dataset.eastWell], b.dataset.eastStation === "CPF3");
      render();
      window.scrollTo({ top: y });
    }));
  $app.querySelectorAll("[data-east-group]").forEach((b) =>
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      const y = window.scrollY;
      applyTransfer(eastWells().map((w) => w.name), b.dataset.eastGroup === "CPF3");
      render();
      window.scrollTo({ top: y });
    }));
  $app.querySelectorAll("[data-tank-well]").forEach((b) =>
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      setTankChoice(b.dataset.tankWell, b.dataset.tankChoice || null);
      render();
    }));
  $app.querySelectorAll("[data-basin-well]").forEach((b) =>
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      setBasinChoice(b.dataset.basinWell, b.dataset.basinChoice === "1");
      render();
    }));
  /* زراير برتشني تنكات IS-99 وIS-7 بس: على تنك / على حوض، والدوس
     محلي على جهاز اللي داس بس وبيخصم أو يرجّع معدلات البئر وعدده
     من إجمالي مجموعته. */
  $app.querySelectorAll("[data-tank-partition-well]").forEach((b) =>
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      const y = window.scrollY;
      setTankPartitionChoice(b.dataset.tankPartitionWell,
        b.dataset.tankPartitionChoice);
      render();
      window.scrollTo({ top: y });
    }));
  $app.querySelectorAll("[data-run-well]").forEach((b) =>
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      const y = window.scrollY;
      setWellRunning(b.dataset.runWell, b.dataset.running === "1");
      render();
      window.scrollTo({ top: y });
    }));
  $app.querySelectorAll("[data-np-well]").forEach((b) =>
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      const y = window.scrollY;
      setNonProducing(b.dataset.npWell, b.dataset.npChoice === "1");
      render();
      window.scrollTo({ top: y });
    }));
  $app.querySelectorAll("[data-strength-tab]").forEach((b) =>
    b.addEventListener("click", () => {
      state.strengthTab = b.dataset.strengthTab;
      render();
    }));
  $app.querySelectorAll("[data-alarm]").forEach((b) =>
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      const y = window.scrollY;
      setAlarm(b.dataset.alarm === "1");
      render();
      window.scrollTo({ top: y });
    }));
  $app.querySelectorAll("[data-all-filter]").forEach((b) =>
    b.addEventListener("click", () => {
      const y = window.scrollY;
      state.allFilter = b.dataset.allFilter;
      render();
      window.scrollTo({ top: y });
    }));
  $app.querySelectorAll("[data-follow-well]").forEach((b) =>
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      const y = window.scrollY;
      setFollowRunning(b.dataset.followWell, b.dataset.followRunning === "1");
      render();
      window.scrollTo({ top: y });
    }));
  const tf = document.getElementById("transfer-form");
  if (tf) tf.addEventListener("submit", (e) => {
    e.preventDefault();
    state.transferText = document.getElementById("transfer-input").value;
    state.transferDir = transferDirection(state.transferText);
    render();
  });
  const lf = document.getElementById("loading-form");
  if (lf) {
    const m3Input = document.getElementById("loading-m3");
    const barrelsOutput = document.getElementById("loading-barrels");
    const sampleBeforeLoadingInput = document.getElementById("sample-before-loading");
    const results = document.getElementById("loading-results");
    const gauge = document.getElementById("loading-gauge");
    const update = () => {
      const inputs = { loaded_m3: m3Input.value.trim(),
        sample_before_loading: sampleBeforeLoadingInput.value.trim() };
      saveLoadingInputs(inputs);
      if (barrelsOutput) barrelsOutput.textContent = loadingBarrelsText(inputs.loaded_m3);
      const num = (v) => {
        const n = parseFloat(v);
        return v === "" || Number.isNaN(n) || n < 0 ? null : n;
      };
      const calcs = loadingCalcs(num(inputs.loaded_m3));
      if (gauge) gauge.innerHTML = loadingGaugeHtml(calcs.full, calcs.after, inputs);
      results.innerHTML = loadingResultsHtml(calcs.full, calcs.after, inputs);
    };
    lf.addEventListener("submit", (e) => e.preventDefault());
    m3Input.addEventListener("input", update);
    sampleBeforeLoadingInput.addEventListener("input", update);
    document.getElementById("loading-clear").addEventListener("click", () => {
      m3Input.value = "";
      sampleBeforeLoadingInput.value = "";
      update();
      m3Input.focus();
    });
  }
  const rf = document.getElementById("reserve-form");
  if (rf) {
    const fields = [...rf.querySelectorAll("[data-reserve-field]")];
    const results = document.getElementById("reserve-results");
    const collect = (ratesManual) => {
      const inputs = { rates_manual: !!ratesManual };
      fields.forEach((f) => { inputs[f.dataset.reserveField] = f.value.trim(); });
      return inputs;
    };
    const update = (ratesManual) => {
      const inputs = collect(ratesManual);
      saveReserveInputs(inputs);
      if (results) results.innerHTML = reserveResultsHtml(inputs);
    };
    rf.addEventListener("submit", (e) => e.preventDefault());
    fields.forEach((f) => f.addEventListener("input", () => {
      const manual = loadReserveInputs().rates_manual
        || f.dataset.reserveField === "gross_m3h"
        || f.dataset.reserveField === "net_m3h";
      update(manual);
    }));
    document.getElementById("reserve-cpf2").addEventListener("click", () => {
      const r = cpf2Rates();
      document.getElementById("reserve-gross_m3h").value = r.gross.toFixed(2);
      document.getElementById("reserve-net_m3h").value = r.net.toFixed(2);
      update(false);
    });
    document.getElementById("reserve-example").addEventListener("click", () => {
      const ex = reserveExample();
      fields.forEach((f) => { f.value = ex[f.dataset.reserveField]; });
      update(false);
    });
    document.getElementById("reserve-clear").addEventListener("click", () => {
      fields.forEach((f) => { f.value = ""; });
      update(true);
      fields[0].focus();
    });
  }
  const tgf = document.getElementById("tank-groups-form");
  if (tgf) {
    const fields = [...tgf.querySelectorAll(".tank-group-input")];
    const update = () => {
      const inputs = loadTankGroupInputs();
      fields.forEach((field) => {
        inputs[field.dataset.tankGroup][field.dataset.tankField] = field.value.trim();
      });
      saveTankGroupInputs(inputs);
      TANK_GROUPS.forEach((g) => {
        document.getElementById("tank-group-bbl-" + g.id).textContent =
          tankGroupResultHtml(inputs[g.id]);
      });
      const total = tankGroupsTotalBbl(inputs);
      document.getElementById("tank-groups-total").textContent =
        total === null ? "—" : fmt(total);
    };
    tgf.addEventListener("submit", (e) => e.preventDefault());
    fields.forEach((field) => field.addEventListener("input", update));
    document.getElementById("tank-groups-clear").addEventListener("click", () => {
      fields.forEach((field) => {
        field.value = field.dataset.tankField === "factor" ? "1" : "";
      });
      update();
      fields[0].focus();
    });
  }
  const bf = document.getElementById("blocks-search-form");
  if (bf) {
    const input = document.getElementById("blocks-search-input");
    bf.addEventListener("submit", (e) => { e.preventDefault(); state.blocksQ = input.value; render(); });
    input.addEventListener("input", () => {
      state.blocksQ = input.value;
      const keep = input.value;
      render();
      const again = document.getElementById("blocks-search-input");
      if (again) { again.focus(); again.value = keep; again.setSelectionRange(keep.length, keep.length); }
    });
  }
  $app.querySelectorAll("[data-blocks-filter]").forEach((b) =>
    b.addEventListener("click", () => { state.blocksFilter = b.dataset.blocksFilter; render(); }));
  const bs = document.getElementById("blocks-sort");
  if (bs) bs.addEventListener("change", () => { state.blocksSort = bs.value; render(); });
  const ntf = document.getElementById("named-tank-form");
  if (ntf) {
    const gid = ntf.dataset.namedTankGroup;
    const fields = [...ntf.querySelectorAll(".named-tank-input")];
    const update = () => {
      const inputs = loadNamedTankInputs();
      fields.forEach((f) => { inputs[gid][f.dataset.namedTankField] = f.value.trim(); });
      saveNamedTankInputs(inputs);
      const bbl = namedTankBbl(inputs[gid]);
      document.getElementById("named-tank-bbl").textContent = bbl === null ? "—" : fmt(bbl);
    };
    ntf.addEventListener("submit", (e) => e.preventDefault());
    fields.forEach((f) => f.addEventListener("input", update));
    document.getElementById("named-tank-clear").addEventListener("click", () => {
      fields.forEach((f) => { f.value = f.dataset.namedTankField === "factor" ? "1" : ""; });
      update(); fields[0].focus();
    });
  }
  const ntClearAll = document.getElementById("named-tank-clear-all");
  if (ntClearAll) ntClearAll.addEventListener("click", () => {
    const inputs = loadNamedTankInputs();
    Object.keys(inputs).forEach((id) => { inputs[id] = { m3: "", hours: "", factor: "1" }; });
    saveNamedTankInputs(inputs); render();
  });
  const sf = document.getElementById("search-form");
  if (sf) {
    const input = document.getElementById("search-input");
    sf.addEventListener("submit", (e) => {
      e.preventDefault();
      state.searchQ = input.value;
      render();
      const again = document.getElementById("search-input");
      if (again) { again.focus(); again.setSelectionRange(again.value.length, again.value.length); }
    });
    input.addEventListener("input", () => {
      state.searchQ = input.value;
      const keep = input.value;
      render();
      const again = document.getElementById("search-input");
      if (again) { again.focus(); again.value = keep; again.setSelectionRange(keep.length, keep.length); }
    });
  }
}

async function loadData() {
  const res = await fetch("data.json?v=" + Date.now(), { cache: "no-store" });
  if (!res.ok) throw new Error("data.json " + res.status);
  DATA = await res.json();
  applyDirectionCorrections();
  applyCs17();
  applyReturned377();
  /* آبار المتابعة بس (IS-7 وIS-121): لو التصدير الحالي لسه مفيهوش
     البئرين، كمّلهم بالسجلات الاحتياطية عشان يظهروا في صفحة المتابعة
     والبحث وصفحة البئر. مجموعتهم "follow" بس ومش موجودين في أي قائمة
     مجموعات في data.json، فمش داخلين آبار المحطة ولا جميع الآبار ولا
     قوة المحطة ولا التحميل. لو data.json فيه البئر، قيمه تكسب ومفيش
     تكرار. */
  const present = new Set(DATA.wells.map((w) => w.name));
  for (const w of FOLLOW_ONLY_WELLS) {
    if (!present.has(w.name)) DATA.wells.push({ ...w, groups: [...w.groups] });
  }
  BY_NAME = new Map(DATA.wells.map((w) => [w.name, w]));
  document.getElementById("data-date").textContent = "📅 تاريخ البيانات: " + DATA.meta.data_date_ar;
  /* عدد مجموعات التنكات وعدد البلوكات جنب أساميهم في التنقل وقائمة
     المزيد، من البيانات الفعلية وبيتحدث مع كل تحميل بيانات. */
  const navLabels = { blocks: blocksLabel(), "named-tank-groups": tankGroupsLabel(),
    "tank-groups": `معدلات التنكات (${fmtInt(TANK_GROUPS.length)})` };
  document.querySelectorAll("[data-route]").forEach((a) => {
    const label = navLabels[a.dataset.route];
    if (!label) return;
    const span = a.querySelector("span");
    if (span) span.textContent = label; else a.textContent = label;
  });
  document.getElementById("source-note").textContent = DATA.meta.source_note + " — آخر بيانات " + DATA.meta.data_date_ar + ".";
  document.getElementById("counting-note").textContent = DATA.meta.counting_note +
    " وآبار التنكات المختارة (IS-140 أو ZS-35) بتتخصم من توتال محطة 2 بعددها وجروسها وزيتها، والأربعة افتراضيًا على محطة 2 ومجموعة IS-140 فاضية." +
    ` ربط East: الـ${fmtInt(eastWells().length)} افتراضيًا على محطة 2 من 2026-12-30 وظاهرة بكل بياناتها وداخلة القوة، مع زراير CPF2 وCPF3 للمجموعة ولكل بئر؛ دوس CPF3 يحوّلهم محليًا فتتخفى بياناتهم ويتخصموا من الحسابات المحلية، ودوس CPF2 يرجّعهم.` +
    ` ${tankGroupsLabel()} و${blocksLabel()} العدد جنب الاسم من البيانات الفعلية.` +
    " أي دوس في التطبيق محلي على جهاز اللي داس بس ومش بيكتب في الشيت ولا في data.json ولا عند حد تاني، والافتراضي المنشور يفضل East على محطة 2 والألارم مطفي.";
}

/* تنقل مبسط: رجوع واضح + قائمة «المزيد» لباقي الأقسام.
   الرجوع بيرجع للصفحة اللي قبلها جوه التطبيق، ولو فتحت على صفحة
   داخلية على طول بيرجعك للرئيسية. */
let navDepth = 0;
window.addEventListener("hashchange", () => { navDepth += 1; });
function closeMore() {
  const sheet = document.getElementById("more-sheet");
  const btn = document.getElementById("more-btn");
  if (sheet) sheet.hidden = true;
  if (btn) btn.setAttribute("aria-expanded", "false");
}
(function bindNav() {
  const backBtn = document.getElementById("back-btn");
  if (backBtn) backBtn.addEventListener("click", () => {
    if (navDepth > 0) { navDepth -= 2; history.back(); }
    else location.hash = "#/overview";
  });
  const moreBtn = document.getElementById("more-btn");
  const sheet = document.getElementById("more-sheet");
  if (moreBtn && sheet) {
    moreBtn.addEventListener("click", () => {
      const open = sheet.hidden;
      sheet.hidden = !open;
      moreBtn.setAttribute("aria-expanded", String(open));
    });
    document.getElementById("more-close").addEventListener("click", closeMore);
    document.getElementById("more-backdrop").addEventListener("click", closeMore);
    sheet.querySelectorAll("a").forEach((a) => a.addEventListener("click", closeMore));
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeMore(); });
  }
})();

document.getElementById("refresh").addEventListener("click", async () => {
  try { await loadData(); render(); } catch (e) { /* keep current data */ }
});
window.addEventListener("hashchange", render);

loadData().then(render).catch((e) => {
  $app.innerHTML = `<div class="error">معرفناش نحمّل البيانات (${esc(e.message)}).
    اتأكد من النت ودوّس تحديث.</div>`;
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}
