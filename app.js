const STORAGE_KEY = "arkon_portal_records_v1";
const SESSION_KEY = "arkon_portal_session_v1";

const SERVICES = [
  { id: "quotation", title: "Quotation Registration", ar: "تسجيل عرض السعر", desc: "Register new commercial quotations before client submission.", formUrl: "https://forms.zohopublic.com/replace-quotation" },
  { id: "contract-req", title: "Request Contract", ar: "طلب عقد", desc: "Initiate contract drafting after award or PO confirmation.", formUrl: "https://forms.zohopublic.com/replace-contract-request" },
  { id: "signed-contract", title: "Submission of the Signed Final Contract", ar: "تقديم العقد النهائي الموقّع", desc: "Archive executed agreements and activate milestone tracking.", formUrl: "https://forms.zohopublic.com/replace-signed-contract" },
  { id: "variation", title: "Variation Order", ar: "أمر التغيير", desc: "Log scope, fee, or timeline amendments against an active contract.", formUrl: "https://forms.zohopublic.com/replace-variation-order" },
  { id: "payment", title: "Customer Payment Reporting", ar: "إبلاغ عن دفعة عميل", desc: "Report incoming client transfers or Mutaliba collections.", formUrl: "https://forms.zohopublic.com/replace-payment-report" }
];

const DEMO_USERS = [
  { email: "team@arkon-sa.com", password: "pass123", name: "ARKON Team Member", role: "Employee" },
  { email: "admin@arkon-sa.com", password: "admin123", name: "Master Contracts Admin", role: "Master Admin" }
];

const LOCKING_STATUSES = new Set(["Active", "Approved", "Completed"]);
const STATUS_FILTERS = ["All", "Active", "Approved", "Completed", "Rejected", "Withdrawn"];

let selectedRole = "Employee";
let session = loadSession();
let records = loadRecords();
let activeService = null;
let verifiedRef = "";
let historyFilter = "All";
let adminFilter = "All";

function loadSession() {
  try { return JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null"); } catch { return null; }
}

function loadRecords() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (Array.isArray(raw)) return raw;
  } catch {}
  const seed = [
    { id: "REQ-1001", submitter: "team@arkon-sa.com", serviceId: "quotation", serviceTitle: "Quotation Registration", ref: "QT-JED-882", submittedAt: "2026-12-20", status: "Approved", remarks: "Verified with commercial log" }
  ];
  localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
  return seed;
}

function saveRecords() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
}

function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => { el.hidden = true; }, 2800);
}

function syncViewGate() {
  const authView = document.getElementById("authView");
  const portalShell = document.getElementById("portalShell");
  if (!session) {
    document.body.classList.add("auth-mode");
    authView.hidden = false;
    portalShell.hidden = true;
    return;
  }
  document.body.classList.remove("auth-mode");
  authView.hidden = true;
  portalShell.hidden = false;
  document.getElementById("currentUserName").textContent = session.name;
  document.getElementById("currentUserRole").textContent = session.role;
  const adminBtn = document.getElementById("adminNavBtn");
  adminBtn.hidden = session.role !== "Master Admin";
  renderServices();
  renderHistory();
  renderAdmin();
}

function switchTab(tab) {
  if (tab === "admin" && session?.role !== "Master Admin") tab = "services";
  document.querySelectorAll(".nav-pill").forEach((b) => b.classList.toggle("is-active", b.dataset.tab === tab));
  document.querySelectorAll(".tab-panel").forEach((p) => p.classList.toggle("is-active", p.id === `tab-${tab}`));
}

function renderServices() {
  const grid = document.getElementById("serviceGrid");
  grid.innerHTML = SERVICES.map((s) => `
    <button type="button" class="service-card" data-id="${s.id}">
      <div>
        <div class="service-ar">${s.ar}</div>
        <h3>${s.title}</h3>
        <p>${s.desc}</p>
      </div>
      <span class="btn btn-secondary btn-sm">Select Service</span>
    </button>
  `).join("");

  grid.querySelectorAll(".service-card").forEach((card) => {
    card.addEventListener("click", () => openServiceDrawer(card.dataset.id));
  });
}

function openServiceDrawer(serviceId) {
  activeService = SERVICES.find((s) => s.id === serviceId);
  verifiedRef = "";
  document.getElementById("serviceFormDrawer").hidden = false;
  document.getElementById("activeServiceAr").textContent = activeService.ar;
  document.getElementById("activeServiceTitle").textContent = activeService.title;
  document.getElementById("refNumberInput").value = "";
  document.getElementById("refStatusBox").hidden = true;
  document.getElementById("formActionBar").hidden = true;
  document.getElementById("serviceFormDrawer").scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function verifyReference() {
  if (!activeService) return;
  const ref = document.getElementById("refNumberInput").value.trim().toUpperCase();
  const box = document.getElementById("refStatusBox");
  const bar = document.getElementById("formActionBar");
  bar.hidden = true;
  verifiedRef = "";

  if (!ref) {
    box.className = "ref-status ref-status--err";
    box.textContent = "Please enter a Reference Number before unlocking the form.";
    box.hidden = false;
    return;
  }

  const conflict = records.find(
    (r) => r.serviceId === activeService.id && r.ref.toUpperCase() === ref && LOCKING_STATUSES.has(r.status)
  );

  if (conflict) {
    box.className = "ref-status ref-status--err";
    box.textContent = `Locked: ${ref} already has a ${conflict.status} record (${conflict.id}). Withdraw it in My Application History to resubmit.`;
    box.hidden = false;
    return;
  }

  verifiedRef = ref;
  box.className = "ref-status ref-status--ok";
  box.textContent = `Reference ${ref} is available. Open Zoho Forms or log your submission.`;
  box.hidden = false;
  document.getElementById("zohoFormLink").href = `${activeService.formUrl}?ref=${encodeURIComponent(ref)}`;
  bar.hidden = false;
}

function logSubmission() {
  if (!activeService || !verifiedRef) return;
  const entry = {
    id: `REQ-${Math.floor(1000 + Math.random() * 9000)}`,
    submitter: session.email,
    serviceId: activeService.id,
    serviceTitle: activeService.title,
    ref: verifiedRef,
    submittedAt: new Date().toISOString().slice(0, 10),
    status: "Active",
    remarks: "Pending Master Admin review"
  };
  records.unshift(entry);
  saveRecords();
  renderHistory();
  renderAdmin();
  verifyReference();
  showToast(`Logged ${entry.id} (${entry.ref})`);
}

function withdrawRecord(id) {
  const rec = records.find((r) => r.id === id);
  if (!rec) return;
  rec.status = "Withdrawn";
  rec.remarks = "Withdrawn by user";
  saveRecords();
  renderHistory();
  renderAdmin();
  if (activeService && document.getElementById("refNumberInput").value.trim()) verifyReference();
  showToast(`${id} withdrawn — reference unlocked for resubmission.`);
}

function updateAdminStatus(id, status, remarks) {
  const rec = records.find((r) => r.id === id);
  if (!rec) return;
  rec.status = status;
  rec.remarks = remarks;
  saveRecords();
  renderHistory();
  renderAdmin();
  showToast(`${id} marked as ${status}`);
}

function renderFilterBar(containerId, current, onPick) {
  const el = document.getElementById(containerId);
  el.innerHTML = STATUS_FILTERS.map((f) =>
    `<button type="button" class="pill-btn ${f === current ? "is-active" : ""}" data-filter="${f}">${f}</button>`
  ).join("");
  el.querySelectorAll(".pill-btn").forEach((b) => b.addEventListener("click", () => onPick(b.dataset.filter)));
}

function renderHistory() {
  renderFilterBar("historyFilters", historyFilter, (f) => { historyFilter = f; renderHistory(); });
  const q = document.getElementById("historySearch").value.trim().toLowerCase();
  const mine = records.filter((r) => session.role === "Master Admin" || r.submitter === session.email);
  const rows = mine.filter((r) =>
    (historyFilter === "All" || r.status === historyFilter) &&
    (!q || `${r.id} ${r.ref} ${r.serviceTitle}`.toLowerCase().includes(q))
  );

  const body = document.getElementById("historyBody");
  if (!rows.length) {
    body.innerHTML = `<tr><td colspan="7">No applications match your filter.</td></tr>`;
    return;
  }

  body.innerHTML = rows.map((r) => `
    <tr>
      <td><strong>${r.id}</strong></td>
      <td>${r.serviceTitle}</td>
      <td><code>${r.ref}</code></td>
      <td>${r.submittedAt}</td>
      <td><span class="badge badge-${r.status}">${r.status}</span></td>
      <td>${r.remarks || "—"}</td>
      <td>${LOCKING_STATUSES.has(r.status) ? `<button type="button" class="btn btn-danger btn-sm" data-withdraw="${r.id}">Withdraw</button>` : "—"}</td>
    </tr>
  `).join("");

  body.querySelectorAll("[data-withdraw]").forEach((btn) =>
    btn.addEventListener("click", () => withdrawRecord(btn.dataset.withdraw))
  );
}

function renderAdmin() {
  if (session?.role !== "Master Admin") return;
  renderFilterBar("adminFilters", adminFilter, (f) => { adminFilter = f; renderAdmin(); });
  const q = document.getElementById("adminSearch").value.trim().toLowerCase();
  const rows = records.filter((r) =>
    (adminFilter === "All" || r.status === adminFilter) &&
    (!q || `${r.id} ${r.submitter} ${r.ref} ${r.serviceTitle}`.toLowerCase().includes(q))
  );

  const body = document.getElementById("adminBody");
  if (!rows.length) {
    body.innerHTML = `<tr><td colspan="7">No tasks match your filter.</td></tr>`;
    return;
  }

  body.innerHTML = rows.map((r) => `
    <tr data-row="${r.id}">
      <td><strong>${r.id}</strong></td>
      <td>${r.submitter}</td>
      <td>${r.serviceTitle}</td>
      <td><code>${r.ref}</code></td>
      <td><span class="badge badge-${r.status}">${r.status}</span></td>
      <td><input type="text" class="remark-input" value="${r.remarks || ""}" /></td>
      <td>
        <select class="status-select">
          ${["Active", "Approved", "Completed", "Rejected", "Withdrawn"].map((st) =>
            `<option value="${st}" ${st === r.status ? "selected" : ""}>${st}</option>`
          ).join("")}
        </select>
        <button type="button" class="btn btn-primary btn-sm save-row">Save</button>
      </td>
    </tr>
  `).join("");

  body.querySelectorAll(".save-row").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tr = btn.closest("tr");
      const id = tr.dataset.row;
      const status = tr.querySelector(".status-select").value;
      const remarks = tr.querySelector(".remark-input").value.trim();
      updateAdminStatus(id, status, remarks);
    });
  });
}

document.querySelectorAll(".role-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    selectedRole = btn.dataset.role;
    document.querySelectorAll(".role-btn").forEach((b) => b.classList.toggle("is-active", b === btn));
    document.getElementById("loginSubmit").textContent = `Sign In as ${selectedRole}`;
    if (selectedRole === "Master Admin") {
      document.getElementById("emailInput").value = "admin@arkon-sa.com";
      document.getElementById("passwordInput").value = "admin123";
    } else {
      document.getElementById("emailInput").value = "team@arkon-sa.com";
      document.getElementById("passwordInput").value = "pass123";
    }
  });
});

document.getElementById("loginForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const email = document.getElementById("emailInput").value.trim().toLowerCase();
  const pass = document.getElementById("passwordInput").value;
  const err = document.getElementById("authError");
  const match = DEMO_USERS.find((u) => u.email === email && u.password === pass && u.role === selectedRole);
  if (!match) {
    err.textContent = `Invalid ${selectedRole} credentials for this demo gate.`;
    err.hidden = false;
    return;
  }
  err.hidden = true;
  session = { email: match.email, name: match.name, role: match.role };
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  syncViewGate();
  switchTab("services");
});

document.getElementById("signOutBtn").addEventListener("click", () => {
  session = null;
  sessionStorage.removeItem(SESSION_KEY);
  syncViewGate();
});

document.querySelectorAll(".nav-pill").forEach((btn) => btn.addEventListener("click", () => switchTab(btn.dataset.tab)));
document.getElementById("closeDrawerBtn").addEventListener("click", () => { document.getElementById("serviceFormDrawer").hidden = true; });
document.getElementById("verifyRefBtn").addEventListener("click", verifyReference);
document.getElementById("logDemoBtn").addEventListener("click", logSubmission);
document.getElementById("historySearch").addEventListener("input", renderHistory);
document.getElementById("adminSearch").addEventListener("input", renderAdmin);

syncViewGate();
