// ---- Data layer: stands in for GET /analytics/summary ----
const api = {
  async getAnalytics() {
    return {
      rooms: [["Rm 101",72],["Rm 102",65],["Rm 201",58],["Lab A (computer)",88],["Lab B (computer)",91],["Science lab",44],["Rm 301",37],["AVR",22]],
      faculty: [["Reyes",18,21],["Santos",21,21],["Cruz",15,24],["Lim",12,18],["Garcia",24,24],["Tan",9,18],["Ramos",19,21],["Diaz",14,21]],
      slotsPerDay: [["Mon",46],["Tue",52],["Wed",49],["Thu",44],["Fri",38],["Sat",14]],
      checkins: { onTime: 168, late: 21, missed: 9 },
      forecast: { terms: ["1st Sem 24–25","2nd Sem 24–25","1st Sem 25–26","2nd Sem 25–26","1st Sem 26–27","2nd Sem 26–27"],
                  actual: [20,22,23,25,26,null], projected: [null,null,null,null,26,28] },
      unresolvedConflicts: 3
    };
  }
};

// ---- Component wrapper: mounts Chart.js, isolates failures ----
const tok = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
function mount(id, config) {
  const canvas = document.getElementById(id), panel = canvas.closest(".panel");
  try {
    if (!window.Chart) throw new Error("Chart.js not loaded");
    const old = Chart.getChart(canvas); if (old) old.destroy();
    new Chart(canvas, config);
    panel.classList.remove("failed");
  } catch (e) { console.error(id, e); panel.classList.add("failed"); }
}

// ---- Adapters: CSS data -> Chart.js config ----
function base(extra = {}) {
  return { options: Object.assign({ responsive: true, maintainAspectRatio: false, animation: false,
    scales: {}, plugins: { legend: { display: false } } }, extra) };
}
function axes(horizontal) {
  const grid = { color: tok("--line") }, ticks = { color: tok("--muted") };
  return horizontal
    ? { x: { grid, ticks, beginAtZero: true }, y: { grid: { display: false }, ticks: { color: tok("--ink") } } }
    : { y: { grid, ticks, beginAtZero: true }, x: { grid: { display: false }, ticks: { color: tok("--ink") } } };
}
const adapters = {
  rooms(d) {
    const c = base({ indexAxis: "y", scales: axes(true) });
    c.options.scales.x.max = 100;
    c.options.scales.x.ticks.callback = v => v + "%";
    return { type: "bar", options: c.options, data: { labels: d.rooms.map(r => r[0]),
      datasets: [{ data: d.rooms.map(r => r[1]),
        backgroundColor: d.rooms.map(r => r[1] > 85 ? tok("--warn-bar") : r[1] < 40 ? tok("--idle") : tok("--brand")),
        borderRadius: 4 }] } };
  },
  load(d) {
    const c = base({ indexAxis: "y", scales: axes(true) });
    c.options.plugins.legend = { display: true, labels: { color: tok("--ink") } };
    return { type: "bar", options: c.options, data: { labels: d.faculty.map(f => f[0]),
      datasets: [
        { label: "Assigned units", data: d.faculty.map(f => f[1]),
          backgroundColor: d.faculty.map(f => f[1] >= f[2] ? tok("--warn-bar") : tok("--brand")), borderRadius: 4 },
        { label: "Weekly maximum", data: d.faculty.map(f => f[2]),
          backgroundColor: "transparent", borderColor: tok("--idle"), borderWidth: 1, borderRadius: 4 }] } };
  },
  days(d) {
    return { type: "bar", options: base({ scales: axes(false) }).options, data: { labels: d.slotsPerDay.map(s => s[0]),
      datasets: [{ data: d.slotsPerDay.map(s => s[1]), backgroundColor: tok("--info"), borderRadius: 4 }] } };
  },
  qr(d) {
    const c = base();
    c.options.cutout = "62%";
    c.options.plugins.legend = { display: true, position: "bottom", labels: { color: tok("--ink") } };
    return { type: "doughnut", options: c.options, data: { labels: ["On time","Late","Missed"],
      datasets: [{ data: [d.checkins.onTime, d.checkins.late, d.checkins.missed],
        backgroundColor: [tok("--brand"), tok("--warn-bar"), tok("--bad")], borderColor: tok("--surface"), borderWidth: 2 }] } };
  },
  forecast(d) {
    const f = d.forecast, c = base({ scales: axes(false) });
    c.options.scales.y.beginAtZero = false;
    c.options.plugins.legend = { display: true, labels: { color: tok("--ink") } };
    return { type: "line", options: c.options, data: { labels: f.terms, datasets: [
      { label: "Rooms used", data: f.actual, borderColor: tok("--brand"), backgroundColor: tok("--brand"), tension: .25 },
      { label: "Forecast", data: f.projected, borderColor: tok("--warn-bar"), backgroundColor: tok("--warn-bar"), borderDash: [6, 4], tension: .25 }] } };
  }
};

// ---- Page ----
let DATA = null;
const avg = a => a.reduce((s, x) => s + x, 0) / a.length;
function renderKpis(d) {
  const util = Math.round(avg(d.rooms.map(r => r[1])));
  const atLimit = d.faculty.filter(f => f[1] >= f[2]).length;
  const ci = d.checkins, rate = Math.round(100 * ci.onTime / (ci.onTime + ci.late + ci.missed));
  const items = [[util + "%", "Average room utilization", ""], [atLimit + " of " + d.faculty.length, "Teachers at their unit limit", ""],
    [String(d.unresolvedConflicts), "Unresolved conflicts", d.unresolvedConflicts ? "bad" : ""], [rate + "%", "Classes checked in on time", ""]];
  document.getElementById("kpis").innerHTML = items.map(i => `<div class="kpi"><b class="${i[2]}">${i[0]}</b><span>${i[1]}</span></div>`).join("");
}
function renderCharts(d) {
  mount("c-rooms", adapters.rooms(d)); mount("c-load", adapters.load(d)); mount("c-days", adapters.days(d));
  mount("c-qr", adapters.qr(d)); mount("c-fc", adapters.forecast(d));
}
api.getAnalytics().then(d => { DATA = d; renderKpis(d); renderCharts(d); });
window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => DATA && renderCharts(DATA));
