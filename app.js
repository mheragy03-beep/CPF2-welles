"use strict";
/* تطبيق آبار CPF2 و CPF-3 — static site, reads data.json (relative, cache-busted). */

const GROUP_LABELS = {
  station: "آبار المحطة CPF2",
  srp_panel: "لوح SRP",
  is99: "مجموعة تنكات IS-99",
  basins: "آبار تعمل على الأحواض",
  cpf3: "آبار CPF-3",
  cpf3_srp: "آبار SRP من CPF-3",
  east: "آبار East",
  west: "آبار West",
  all66: "جميع الآبار",
};

const ICON_GRID = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="8" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/></svg>';
const ICON_DROP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3c3.5 4.2 6 7.6 6 11a6 6 0 1 1-12 0c0-3.4 2.5-6.8 6-11z"/></svg>';
const ICON_LAYERS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/></svg>';
const ICON_SWAP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h13"/><path d="M14 3l4 4-4 4"/><path d="M20 17H7"/><path d="M10 13l-4 4 4 4"/></svg>';
const ICON_SEARCH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.8-3.8"/></svg>';

let DATA = null;
let BY_NAME = new Map();
const state = { cpf2Tab: "station", cpf3Tab: "cpf3", transferDir: null, searchQ: "" };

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

function totalsBlock(t, extra = "") {
  if (!t) return "";
  return `<div class="totals">
    <div class="kv"><span>عدد الآبار</span><b>${fmtInt(t.count)} بئر</b></div>
    <div class="kv"><span>إجمالي الجروس</span><b>${fmt(t.bfpd)} BFPD</b></div>
    <div class="kv"><span>صافي الزيت</span><b>${fmt(t.bopd)} BOPD</b></div>
    <div class="kv"><span>إجمالي المياه</span><b>${fmt(t.water)} برميل/يوم</b></div>
    <div class="kv"><span>الواتر كات</span><b>${fmt(t.wc)}%</b></div>
    <div class="kv"><span>الجروس بالمتر المكعب *1 ساعة</span><b>${fmt(t.bfpd_m3h, 2)} م³/ساعة</b></div>
    <div class="kv"><span>صافي الزيت بالمتر المكعب *1 ساعة</span><b>${fmt(t.bopd_m3h, 2)} م³/ساعة</b></div>
    ${extra}
  </div>`;
}

function wellsTable(wells, opts = {}) {
  if (!wells.length) return `<p class="empty">لا توجد آبار للعرض.</p>`;
  const rows = wells.map((w, i) => `<tr class="clickable" data-well="${esc(w.name)}">
      <td>${i + 1}</td>
      <td class="well">${esc(w.name)}</td>
      ${opts.station ? `<td><span class="badge">${esc(w.station)}</span></td>` : ""}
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

function summaryCard(title, t, gold) {
  return `<div class="card${gold ? " gold" : ""}">
    <h3>${esc(title)} — ${fmtInt(t.count)} بئر</h3>
    <div class="big">${fmt(t.bopd)} <span class="unit">BOPD صافي زيت</span></div>
    <div class="kv"><span>الجروس</span><b>${fmt(t.bfpd)} BFPD</b></div>
    <div class="kv"><span>المياه</span><b>${fmt(t.water)} برميل/يوم</b></div>
    <div class="kv"><span>الواتر كات</span><b>${fmt(t.wc)}%</b></div>
    <div class="kv"><span>صافي الزيت م³/ساعة</span><b>${fmt(t.bopd_m3h, 2)}</b></div>
  </div>`;
}

function viewOverview() {
  const t = DATA.totals;
  const top = [...groupWells("all66")].sort((a, b) => (b.bopd || 0) - (a.bopd || 0)).slice(0, 8);
  const changes = groupWells("all66")
    .map((w) => ({ w, d: cmpDiff(w) }))
    .filter((x) => x.d !== null && x.d !== 0)
    .sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, 8);
  const menu = [
    ["#/all", ICON_GRID, "جميع الآبار", "66 بئر — 26 محطة CPF2 + 40 CPF-3"],
    ["#/cpf2", ICON_DROP, "آبار CPF2", "المحطة 26، لوح SRP، تنكات IS-99، الأحواض"],
    ["#/cpf3", ICON_LAYERS, "آبار CPF-3", "40 بئر تعمل على CPF-2 — East و West و SRP"],
    ["#/transfer", ICON_SWAP, "تحويل East / West", "اكتب تحويل است أو تحويل وست"],
    ["#/search", ICON_SEARCH, "بحث عن بئر", "بالاسم أو الرقم — كل بيانات البئر"],
  ].map(([href, icon, title, sub]) => `<a class="menu-card" href="${href}">
      <span class="menu-icon">${icon}</span>
      <span class="menu-text"><b>${title}</b><small>${sub}</small></span>
      <span class="menu-chev">‹</span></a>`).join("");
  return `<div class="hero">
    <div class="hero-label">صافي زيت جميع الآبار — بيانات ${esc(DATA.meta.data_date_ar)}</div>
    <div class="hero-big">${fmt(t.all66.bopd)} <span>BOPD</span></div>
    <div class="hero-sub">الجروس ${fmt(t.all66.bfpd)} BFPD · الواتر كات ${fmt(t.all66.wc)}%</div>
  </div>
  <div class="menu">${menu}</div>
  <h3 class="sub">ملخص الإنتاج</h3>
  <div class="cards">
    ${summaryCard("آبار المحطة CPF2 الشغالة", t.station, true)}
    ${summaryCard("آبار CPF-3 تعمل على CPF-2", t.cpf3)}
    ${summaryCard("جميع الآبار", t.all66, true)}
    ${summaryCard("آبار East", t.east)}
    ${summaryCard("آبار West", t.west)}
  </div>
  <p class="note">${esc(DATA.meta.counting_note)}</p>
  <h3 class="sub">أعلى الآبار صافي زيت</h3>
  ${wellsTable(top, { station: true })}
  <h3 class="sub">أكبر التغيرات في صافي الزيت</h3>
  ${changes.length ? wellsTable(changes.map((x) => x.w), { station: true }) : `<p class="empty">لا تغيرات مسجلة.</p>`}`;
}

function viewAll() {
  const wells = groupWells("all66");
  return `<h2 class="section">جميع الآبار — ${wells.length} بئر</h2>
  <p class="note">26 بئر محطة CPF2 الشغالة + 40 بئر CPF-3. دوس على أي بئر لعرض بياناته.</p>
  ${wellsTable(wells, { station: true })}
  ${totalsBlock(DATA.totals.all66)}`;
}

function subtabs(current, items, attr) {
  return `<div class="subtabs">${items.map(([key, label]) =>
    `<button type="button" data-${attr}="${key}" class="${key === current ? "active" : ""}">${esc(label)}</button>`
  ).join("")}</div>`;
}

function viewCpf2() {
  const tab = state.cpf2Tab;
  const wells = groupWells(tab);
  const notes = {
    station: "الـ26 بئر الشغالة على المحطة، وهي حساب CPF2.",
    srp_panel: "جدول حصر لوح SRP — 11 بئرًا، قسم عرض منفصل لا يدخل حساب CPF2 مرتين.",
    is99: "مجموعة تنكات IS-99 — قسم عرض منفصل برّه حساب CPF2.",
    basins: "آبار تعمل على الأحواض — قسم عرض منفصل برّه حساب CPF2.",
  };
  return `<h2 class="section">آبار CPF2</h2>
  ${subtabs(tab, [["station", "آبار المحطة 26"], ["srp_panel", "لوح SRP 11"],
                  ["is99", "تنكات IS-99"], ["basins", "الأحواض"]], "cpf2tab")}
  <h3 class="sub">${esc(GROUP_LABELS[tab])} — ${wells.length} بئر</h3>
  <p class="note">${esc(notes[tab])}</p>
  ${wellsTable(wells)}
  ${totalsBlock(DATA.totals[tab])}`;
}

function viewCpf3() {
  const tab = state.cpf3Tab;
  const wells = groupWells(tab);
  return `<h2 class="section">آبار CPF-3 تعمل على CPF-2</h2>
  ${subtabs(tab, [["cpf3", "الكل 40"], ["east", "East 12"], ["west", "West 28"],
                  ["cpf3_srp", "SRP"]], "cpf3tab")}
  <h3 class="sub">${esc(GROUP_LABELS[tab])} — ${wells.length} بئر</h3>
  ${wellsTable(wells)}
  ${totalsBlock(DATA.totals[tab])}`;
}

function transferDirection(text) {
  const s = String(text || "").trim().toLowerCase();
  if (!s) return null;
  if (s.includes("east") || s.includes("است") || s.includes("شرق")) return "east";
  if (s.includes("west") || s.includes("وست") || s.includes("غرب")) return "west";
  return null;
}

function viewTransfer() {
  const dir = state.transferDir;
  const body = dir
    ? `<h3 class="sub">تحويل ${dir === "east" ? "East" : "West"} — ${groupWells(dir).length} بئر</h3>
       ${wellsTable(groupWells(dir))}
       ${totalsBlock(DATA.totals[dir])}`
    : `<p class="empty">اكتب «تحويل East» أو «تحويل است» لعرض آبار East،
       و«تحويل West» أو «تحويل وست» لعرض آبار West.</p>`;
  return `<h2 class="section">تحويل East / West</h2>
  <form class="search-box" id="transfer-form">
    <input id="transfer-input" type="text" autocomplete="off"
      placeholder="اكتب: تحويل East أو تحويل وست…" value="${esc(state.transferText || "")}">
    <button type="submit">عرض</button>
  </form>
  <div class="subtabs">
    <button type="button" data-transfer="east" class="${dir === "east" ? "active" : ""}">تحويل East</button>
    <button type="button" data-transfer="west" class="${dir === "west" ? "active" : ""}">تحويل West</button>
  </div>
  ${body}`;
}

function normalizeName(s) {
  return String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function searchWells(q) {
  const needle = normalizeName(q);
  if (!needle) return [];
  return DATA.wells.filter((w) => {
    const name = normalizeName(w.name);
    const digits = name.replace(/^[A-Z]+/, "");
    return name.includes(needle) || digits === needle || digits.startsWith(needle);
  });
}

function viewSearch() {
  const q = state.searchQ;
  const results = searchWells(q);
  return `<h2 class="section">بحث عن بئر</h2>
  <form class="search-box" id="search-form">
    <input id="search-input" type="search" autocomplete="off"
      placeholder="اسم البئر أو رقمه… مثال: IS-415 أو 415" value="${esc(q)}">
    <button type="submit">بحث</button>
  </form>
  ${q ? (results.length
      ? `<p class="note">لقينا ${results.length} بئر. دوس على البئر لعرض بياناته كاملة.</p>
         ${wellsTable(results, { station: true })}`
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
  <div class="well-hero">
    <div class="well-head">
      <h2>${esc(w.name)}</h2>
      <span class="badge light">${esc(w.station)}</span>
      <span class="badge light">${esc(w.status || "—")}</span>
    </div>
    <p>بيانات ${esc(DATA.meta.data_date_ar)} — ${esc(groups)}</p>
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

const ROUTES = { overview: viewOverview, all: viewAll, cpf2: viewCpf2,
                 cpf3: viewCpf3, transfer: viewTransfer, search: viewSearch };

function render() {
  if (!DATA) return;
  const hash = location.hash.replace(/^#\/?/, "") || "overview";
  const [route, arg] = hash.split("/");
  document.querySelectorAll("#tabs a").forEach((a) =>
    a.classList.toggle("active", a.dataset.route === route));
  $app.innerHTML = route === "well"
    ? viewWell(decodeURIComponent(arg || ""))
    : (ROUTES[route] || viewOverview)();
  bind();
  window.scrollTo({ top: 0 });
}

function bind() {
  $app.querySelectorAll("tr[data-well]").forEach((tr) =>
    tr.addEventListener("click", () => {
      location.hash = "#/well/" + encodeURIComponent(tr.dataset.well);
    }));
  $app.querySelectorAll("[data-cpf2tab]").forEach((b) =>
    b.addEventListener("click", () => { state.cpf2Tab = b.dataset.cpf2tab; render(); }));
  $app.querySelectorAll("[data-cpf3tab]").forEach((b) =>
    b.addEventListener("click", () => { state.cpf3Tab = b.dataset.cpf3tab; render(); }));
  $app.querySelectorAll("[data-transfer]").forEach((b) =>
    b.addEventListener("click", () => {
      state.transferDir = b.dataset.transfer;
      state.transferText = "تحويل " + (b.dataset.transfer === "east" ? "East" : "West");
      render();
    }));
  const tf = document.getElementById("transfer-form");
  if (tf) tf.addEventListener("submit", (e) => {
    e.preventDefault();
    state.transferText = document.getElementById("transfer-input").value;
    state.transferDir = transferDirection(state.transferText);
    render();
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
  BY_NAME = new Map(DATA.wells.map((w) => [w.name, w]));
  document.getElementById("data-date").textContent = "بيانات " + DATA.meta.data_date_ar;
  document.getElementById("source-note").textContent = DATA.meta.source_note + " — آخر بيانات " + DATA.meta.data_date_ar + ".";
  document.getElementById("counting-note").textContent = DATA.meta.counting_note;
}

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
