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

const JOB_TYPE_OPTIONS = [
  "Internship",
  "Full time",
  "Fellowship",
  "Contract"
];

const WORK_MODE_OPTIONS = [
  "Fully Remote",
  "Hybrid",
  "On-site",
  "Remote Friendly"
];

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
});

function fillFilters() {
  const statusFilter = document.getElementById("statusFilter");
  const jobTypeFilter = document.getElementById("jobTypeFilter");

  STATUS_OPTIONS.forEach((option) => {
    statusFilter.innerHTML += `<option value="${escapeHtml(option)}">${escapeHtml(
      option
    )}</option>`;
  });

  JOB_TYPE_OPTIONS.forEach((option) => {
    jobTypeFilter.innerHTML += `<option value="${escapeHtml(option)}">${escapeHtml(
      option
    )}</option>`;
  });

  const editStatus = document.getElementById("editStatus");
  const editJobType = document.getElementById("editJobType");
  const editWorkMode = document.getElementById("editWorkMode");

  STATUS_OPTIONS.forEach(
    (option) =>
      (editStatus.innerHTML += `<option value="${escapeHtml(
        option
      )}">${escapeHtml(option)}</option>`)
  );

  JOB_TYPE_OPTIONS.forEach(
    (option) =>
      (editJobType.innerHTML += `<option value="${escapeHtml(
        option
      )}">${escapeHtml(option)}</option>`)
  );

  WORK_MODE_OPTIONS.forEach(
    (option) =>
      (editWorkMode.innerHTML += `<option value="${escapeHtml(
        option
      )}">${escapeHtml(option)}</option>`)
  );
}

async function loadApplications() {
  try {
    const response = await chrome.runtime.sendMessage({
      type: "SYNC_NOW"
    });

    if (response?.ok) {
      const storage = await chrome.storage.local.get(["applications"]);
      applications = storage.applications || [];
    } else {
      applications = [];

      console.error("Dashboard sync failed:", response);
      alert(
        `Could not sync with Notion.\n\n${
          response?.error || "Unknown error"
        }`
      );
    }
  } catch (error) {
    console.error("Dashboard sync exception:", error);
    applications = [];

    alert(`Could not sync with Notion.\n\n${error.message || String(error)}`);
  }

  renderStats();
  renderTable();
}

function renderStats() {
  const total = applications.length;
  const interviews = applications.filter((item) =>
    /interview/i.test(item.status || "")
  ).length;
  const offers = applications.filter((item) =>
    /offer/i.test(item.status || "")
  ).length;
  const rejected = applications.filter((item) =>
    /rejected/i.test(item.status || "")
  ).length;

  document.getElementById("stats").innerHTML = `
    <div class="stat">
      <div class="stat-value">${total}</div>
      <div class="stat-label">Total applications</div>
    </div>

    <div class="stat">
      <div class="stat-value">${interviews}</div>
      <div class="stat-label">Interview stage</div>
    </div>

    <div class="stat">
      <div class="stat-value">${offers}</div>
      <div class="stat-label">Offers</div>
    </div>

    <div class="stat">
      <div class="stat-value">${rejected}</div>
      <div class="stat-label">Rejected</div>
    </div>
  `;
}

function renderTable() {
  const query = document.getElementById("search").value.toLowerCase();
  const statusFilter = document.getElementById("statusFilter").value;
  const jobTypeFilter = document.getElementById("jobTypeFilter").value;

  const filtered = applications.filter((application) => {
    const searchable = [
      application.role,
      application.company,
      application.notes,
      application.location,
      application.contact
    ]
      .join(" ")
      .toLowerCase();

    const matchesQuery = !query || searchable.includes(query);
    const matchesStatus =
      !statusFilter || application.status === statusFilter;
    const matchesJobType =
      !jobTypeFilter || application.jobType === jobTypeFilter;

    return matchesQuery && matchesStatus && matchesJobType;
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
      (application) => `
        <tr data-id="${escapeHtml(application.id)}">
          <td><strong>${escapeHtml(application.role || "Untitled")}</strong></td>
          <td>${escapeHtml(application.company || "")}</td>
          <td>${statusBadge(application.status)}</td>
          <td>${escapeHtml(application.jobType || "")}</td>
          <td>${escapeHtml(application.workMode || "")}</td>
          <td>${escapeHtml(application.date || "")}</td>
          <td>${escapeHtml(application.through || "")}</td>
          <td>
            ${
              application.link
                ? `<a class="link" href="${escapeHtml(
                    application.link
                  )}" target="_blank">Open</a>`
                : ""
            }
          </td>
          <td>
            <div class="actions">
              <button class="small edit" data-action="edit">Edit</button>
              <button class="small delete" data-action="delete">Delete</button>
            </div>
          </td>
        </tr>
      `
    )
    .join("");

  attachRowEvents();
}

function statusBadge(status) {
  const value = String(status || "").toLowerCase();
  let className = "badge";

  if (value.includes("interview")) {
    className += " interview";
  } else if (value.includes("offer")) {
    className += " offer";
  } else if (value.includes("reject")) {
    className += " rejected";
  } else if (value.includes("applied")) {
    className += " applied";
  }

  return `<span class="${className}">${escapeHtml(status || "No status")}</span>`;
}

function attachRowEvents() {
  document.querySelectorAll("tr[data-id]").forEach((row) => {
    const id = row.dataset.id;

    row.querySelector("[data-action='edit']").addEventListener("click", () => {
      openEditor(id);
    });

    row.querySelector("[data-action='delete']").addEventListener(
      "click",
      async () => {
        if (!confirm("Delete this application from local storage and Notion?")) {
          return;
        }

        const response = await chrome.runtime.sendMessage({
          type: "DELETE_APPLICATION",
          id
        });

        if (response?.ok) {
          await loadApplications();
        } else {
          alert(response?.error || "Delete failed.");
        }
      }
    );
  });
}

function openEditor(id) {
  const application = applications.find((item) => item.id === id);

  if (!application) {
    return;
  }

  editingId = id;

  document.getElementById("editRole").value = application.role || "";
  document.getElementById("editCompany").value = application.company || "";
  document.getElementById("editStatus").value = application.status || "";
  document.getElementById("editJobType").value = application.jobType || "";
  document.getElementById("editWorkMode").value = application.workMode || "";
  document.getElementById("editDate").value = application.date || "";
  document.getElementById("editLocation").value = application.location || "";
  document.getElementById("editThrough").value = application.through || "";
  document.getElementById("editLink").value = application.link || "";
  document.getElementById("editContact").value = application.contact || "";
  document.getElementById("editNotes").value = application.notes || "";
  document.getElementById("editStar").checked = Boolean(application.star);

  document.getElementById("editor").classList.add("visible");
}

function closeEditor() {
  editingId = "";
  document.getElementById("editor").classList.remove("visible");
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
  try {
    const response = await chrome.runtime.sendMessage({
      type: "SYNC_NOW"
    });

    if (response?.ok) {
      await loadApplications();
      alert(response.message || "Sync completed.");
    } else {
      console.error("SYNC_NOW failed:", response);
      alert(
        `Sync failed.\n\n${response?.error || "Unknown error"}`
      );
    }
  } catch (error) {
    console.error("SYNC_NOW exception:", error);
    alert(`Sync failed.\n\n${error.message || String(error)}`);
  }
}

async function exportBackup() {
  const response = await chrome.runtime.sendMessage({
    type: "EXPORT_BACKUP"
  });

  if (!response?.ok) {
    alert(response?.error || "Backup failed.");
  }
}

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
