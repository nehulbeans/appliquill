const STATUS_OPTIONS = [
  "Applied",
  "Interview Pending",
  "In Progress",
  "Withdrawn",
  "Rejected After Interview",
  "Rejected",
  "Offer Received",
  "No Response"
];

const JOB_TYPE_OPTIONS = ["Internship", "Full time", "Fellowship", "Contract"];
const WORK_MODE_OPTIONS = ["Fully Remote", "Hybrid", "On-site", "Remote Friendly"];

let applications = [];
let editingId = "";

document.addEventListener("DOMContentLoaded", async () => {
  fillFilters();
  await loadApplications();

  document.getElementById("search").addEventListener("input", renderTable);
  document.getElementById("statusFilter").addEventListener("change", renderTable);
  document.getElementById("jobTypeFilter").addEventListener("change", renderTable);
  document.getElementById("sync").addEventListener("click", syncNotion);
  document.getElementById("export").addEventListener("click", exportBackup);
  document.getElementById("cancelEdit").addEventListener("click", closeEditor);
  document.getElementById("saveEdit").addEventListener("click", saveEditor);
  document.getElementById("settings").addEventListener("click", () => {
    chrome.runtime.openOptionsPage();
  });
});

function fillFilters() {
  const statusFilter = document.getElementById("statusFilter");
  const jobTypeFilter = document.getElementById("jobTypeFilter");
  const editStatus = document.getElementById("editStatus");
  const editJobType = document.getElementById("editJobType");
  const editWorkMode = document.getElementById("editWorkMode");

  STATUS_OPTIONS.forEach(
    (o) => (statusFilter.innerHTML += `<option value="${o}">${o}</option>`)
  );
  JOB_TYPE_OPTIONS.forEach(
    (o) => (jobTypeFilter.innerHTML += `<option value="${o}">${o}</option>`)
  );
  STATUS_OPTIONS.forEach(
    (o) => (editStatus.innerHTML += `<option value="${o}">${o}</option>`)
  );
  JOB_TYPE_OPTIONS.forEach(
    (o) => (editJobType.innerHTML += `<option value="${o}">${o}</option>`)
  );
  WORK_MODE_OPTIONS.forEach(
    (o) => (editWorkMode.innerHTML += `<option value="${o}">${o}</option>`)
  );
}

async function loadApplications() {
  const response = await chrome.runtime.sendMessage({ type: "SYNC_NOW" });

  if (response?.ok) {
    const storage = await chrome.storage.local.get(["applications"]);
    applications = storage.applications || [];
  } else {
    const storage = await chrome.storage.local.get(["applications"]);
    applications = storage.applications || [];
    alert(response?.error || "Could not sync with Notion.");
  }

  renderStats();
  renderTable();
}

function renderStats() {
  const total = applications.length;
  const interviews = applications.filter((a) => /interview/i.test(a.status || "")).length;
  const offers = applications.filter((a) => /offer/i.test(a.status || "")).length;
  const rejected = applications.filter((a) => /reject/i.test(a.status || "")).length;

  document.getElementById("stats").innerHTML = `
    <div class="stat"><div class="stat-value">${total}</div><div class="stat-label">Total applications</div></div>
    <div class="stat"><div class="stat-value">${interviews}</div><div class="stat-label">Interview stage</div></div>
    <div class="stat"><div class="stat-value">${offers}</div><div class="stat-label">Offers</div></div>
    <div class="stat"><div class="stat-value">${rejected}</div><div class="stat-label">Rejected</div></div>
  `;
}

function renderTable() {
  const query = document.getElementById("search").value.toLowerCase();
  const statusFilter = document.getElementById("statusFilter").value;
  const jobTypeFilter = document.getElementById("jobTypeFilter").value;

  const filtered = applications.filter((a) => {
    const searchable = [a.role, a.company, a.notes, a.location, a.contact]
      .join(" ")
      .toLowerCase();
    return (
      (!query || searchable.includes(query)) &&
      (!statusFilter || a.status === statusFilter) &&
      (!jobTypeFilter || a.jobType === jobTypeFilter)
    );
  });

  const body = document.getElementById("tableBody");
  const empty = document.getElementById("empty");

  if (filtered.length === 0) {
    body.innerHTML = "";
    empty.style.display = "block";
    return;
  }

  empty.style.display = "none";

  body.innerHTML = filtered
    .map(
      (a) => `
      <tr data-id="${escapeHtml(a.id)}">
        <td>
          <strong>${escapeHtml(a.role || "Untitled")}</strong>
          ${a.star ? `<svg class="icon-sm" viewBox="0 0 24 24" fill="#d4b53a" stroke="#a8891a" stroke-width="1.5" stroke-linejoin="round" style="vertical-align:-2px;margin-left:4px;"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>` : ""}
        </td>
        <td>${escapeHtml(a.company || "")}</td>
        <td>${statusBadge(a.status)}</td>
        <td>${escapeHtml(a.jobType || "")}</td>
        <td>${escapeHtml(a.workMode || "")}</td>
        <td>${escapeHtml(a.date || "")}</td>
        <td>${a.link ? `<a href="${escapeHtml(a.link)}" target="_blank">Open</a>` : ""}</td>
        <td>
          <div style="display:flex;gap:6px;">
            <button class="btn btn-sm btn-secondary" data-action="edit">Edit</button>
            <button class="btn btn-sm btn-danger" data-action="delete">Delete</button>
          </div>
        </td>
      </tr>`
    )
    .join("");

  attachRowEvents();
}

function statusBadge(status) {
  const value = String(status || "").toLowerCase();
  let cls = "badge";
  if (value.includes("interview")) cls += " badge-warn";
  else if (value.includes("offer")) cls += "";
  else if (value.includes("reject")) cls += " badge-danger";
  return `<span class="${cls}">${escapeHtml(status || "No status")}</span>`;
}

function attachRowEvents() {
  document.querySelectorAll("tr[data-id]").forEach((row) => {
    const id = row.dataset.id;

    row.querySelector("[data-action='edit']").addEventListener("click", () => openEditor(id));

    row.querySelector("[data-action='delete']").addEventListener("click", async () => {
      if (!confirm("Delete this application from local storage and Notion?")) return;
      const response = await chrome.runtime.sendMessage({ type: "DELETE_APPLICATION", id });
      if (response?.ok) await loadApplications();
      else alert(response?.error || "Delete failed.");
    });
  });
}

function openEditor(id) {
  const app = applications.find((a) => a.id === id);
  if (!app) return;
  editingId = id;

  document.getElementById("editRole").value = app.role || "";
  document.getElementById("editCompany").value = app.company || "";
  document.getElementById("editStatus").value = app.status || "";
  document.getElementById("editJobType").value = app.jobType || "";
  document.getElementById("editWorkMode").value = app.workMode || "";
  document.getElementById("editDate").value = app.date || "";
  document.getElementById("editLocation").value = app.location || "";
  document.getElementById("editThrough").value = app.through || "";
  document.getElementById("editLink").value = app.link || "";
  document.getElementById("editContact").value = app.contact || "";
  document.getElementById("editNotes").value = app.notes || "";
  document.getElementById("editStar").checked = Boolean(app.star);

  document.getElementById("editor").style.display = "flex";
}

function closeEditor() {
  editingId = "";
  document.getElementById("editor").style.display = "none";
}

async function saveEditor() {
  const updates = {
    role: document.getElementById("editRole").value,
    company: document.getElementById("editCompany").value,
    status: document.getElementById("editStatus").value,
    jobType: document.getElementById("editJobType").value,
    workMode: document.getElementById("editWorkMode").value,
    date: document.getElementById("editDate").value,
    location: document.getElementById("editLocation").value,
    through: document.getElementById("editThrough").value,
    link: document.getElementById("editLink").value,
    contact: document.getElementById("editContact").value,
    notes: document.getElementById("editNotes").value,
    star: document.getElementById("editStar").checked
  };

  const response = await chrome.runtime.sendMessage({
    type: "UPDATE_APPLICATION",
    id: editingId,
    data: updates
  });

  if (response?.ok) {
    closeEditor();
    await loadApplications();
  } else {
    alert(response?.error || "Update failed.");
  }
}

async function syncNotion() {
  const response = await chrome.runtime.sendMessage({ type: "SYNC_NOW" });
  if (response?.ok) await loadApplications();
  else alert(response?.error || "Sync failed.");
}

async function exportBackup() {
  const response = await chrome.runtime.sendMessage({ type: "EXPORT_BACKUP" });
  if (!response?.ok) alert(response?.error || "Backup failed.");
}

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
