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

document.getElementById("autofill").addEventListener("click", autofillPage);
document.getElementById("sync").addEventListener("click", syncNotion);
document.getElementById("settings").addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
});
document.getElementById("export").addEventListener("click", exportBackup);

loadApplications();

async function autofillPage() {
  const [tab] = await chrome.tabs.query({
    active: true,
    currentWindow: true
  });

  if (!tab?.id) {
    showMessage("No active tab found.", "error");
    return;
  }

  chrome.tabs.sendMessage(tab.id, { type: "AUTOFILL_PAGE" }, (response) => {
    if (chrome.runtime.lastError) {
      showMessage(
        "Could not autofill this page. Refresh the page and try again.",
        "error"
      );
      return;
    }

    if (response?.ok) {
      showMessage(`Filled ${response.filled} field(s).`, "success");
    } else {
      showMessage(response?.error || "Autofill failed.", "error");
    }
  });
}

async function syncNotion() {
  showMessage("Syncing with Notion…", "info");

  const response = await chrome.runtime.sendMessage({
    type: "SYNC_NOW"
  });

  if (response?.ok) {
    showMessage(response.message, "success");
    await loadApplications();
  } else {
    showMessage(response?.error || "Sync failed.", "error");
  }
}

async function exportBackup() {
  const response = await chrome.runtime.sendMessage({
    type: "EXPORT_BACKUP"
  });

  if (response?.ok) {
    showMessage("Backup downloaded.", "success");
  } else {
    showMessage(response?.error || "Backup failed.", "error");
  }
}

async function loadApplications() {
  const storage = await chrome.storage.local.get(["applications"]);
  const applications = storage.applications || [];
  const container = document.getElementById("applications");

  if (applications.length === 0) {
    container.innerHTML = `
      <div class="empty">
        No applications yet.<br />
        Submit an application or click <b>Sync Notion</b>.
      </div>
    `;
    return;
  }

  container.innerHTML = applications
    .map((application) => renderApplication(application))
    .join("");

  attachApplicationEvents();
}

function renderApplication(application) {
  const badges = [
    `<span class="badge status">${escapeHtml(
      application.status || "No status"
    )}</span>`,
    `<span class="badge">${escapeHtml(application.jobType || "")}</span>`,
    `<span class="badge">${escapeHtml(application.workMode || "")}</span>`,
    application.star ? `<span class="badge star">⭐ Great company</span>` : ""
  ]
    .filter(Boolean)
    .join("");

  return `
    <div class="application" data-id="${escapeHtml(application.id)}">
      <div class="top">
        <div>
          <div class="title">${escapeHtml(application.role || "Untitled role")}</div>
          <div class="company">${escapeHtml(application.company || "")}</div>
        </div>
      </div>

      <div class="badges">${badges}</div>

      <div class="meta">
        ${escapeHtml(application.date || "")} ·
        ${escapeHtml(application.through || "")}
        ${application.location ? `· ${escapeHtml(application.location)}` : ""}
      </div>

      <div class="row">
        <button class="small edit" data-action="edit">Edit</button>
        <button class="small delete" data-action="delete">Delete</button>
      </div>

      <div class="editor" data-editor>
        <label>Role</label>
        <input data-field="role" value="${escapeHtml(application.role || "")}" />

        <label>Company</label>
        <input data-field="company" value="${escapeHtml(
          application.company || ""
        )}" />

        <div class="two">
          <div>
            <label>Status</label>
            <select data-field="status">
              ${STATUS_OPTIONS.map(
                (option) =>
                  `<option value="${escapeHtml(option)}" ${
                    option === application.status ? "selected" : ""
                  }>${escapeHtml(option)}</option>`
              ).join("")}
            </select>
          </div>

          <div>
            <label>Job type</label>
            <select data-field="jobType">
              ${JOB_TYPE_OPTIONS.map(
                (option) =>
                  `<option value="${escapeHtml(option)}" ${
                    option === application.jobType ? "selected" : ""
                  }>${escapeHtml(option)}</option>`
              ).join("")}
            </select>
          </div>
        </div>

        <div class="two">
          <div>
            <label>Work mode</label>
            <select data-field="workMode">
              ${WORK_MODE_OPTIONS.map(
                (option) =>
                  `<option value="${escapeHtml(option)}" ${
                    option === application.workMode ? "selected" : ""
                  }>${escapeHtml(option)}</option>`
              ).join("")}
            </select>
          </div>

          <div>
            <label>Date</label>
            <input data-field="date" type="date" value="${escapeHtml(
              application.date || ""
            )}" />
          </div>
        </div>

        <label>Location</label>
        <input data-field="location" value="${escapeHtml(
          application.location || ""
        )}" />

        <label>Applied through</label>
        <input data-field="through" value="${escapeHtml(
          application.through || ""
        )}" />

        <label>Job link</label>
        <input data-field="link" value="${escapeHtml(application.link || "")}" />

        <label>Contact</label>
        <input data-field="contact" value="${escapeHtml(
          application.contact || ""
        )}" />

        <label>Notes</label>
        <textarea data-field="notes">${escapeHtml(
          application.notes || ""
        )}</textarea>

        <label style="display:flex;align-items:center;gap:8px;">
          <input type="checkbox" data-field="star" style="width:auto;" ${
            application.star ? "checked" : ""
          } />
          ⭐ Great company
        </label>

        <div class="row">
          <button class="small primary" data-action="save">Save changes</button>
          <button class="small secondary" data-action="cancel">Cancel</button>
        </div>
      </div>
    </div>
  `;
}

function attachApplicationEvents() {
  document.querySelectorAll(".application").forEach((card) => {
    const id = card.dataset.id;

    card.querySelectorAll("[data-action]").forEach((button) => {
      button.addEventListener("click", async () => {
        const action = button.dataset.action;

        if (action === "edit") {
          card.querySelector("[data-editor]").classList.add("visible");
        }

        if (action === "cancel") {
          card.querySelector("[data-editor]").classList.remove("visible");
        }

        if (action === "delete") {
          if (!confirm("Delete this application from local storage and Notion?")) {
            return;
          }

          const response = await chrome.runtime.sendMessage({
            type: "DELETE_APPLICATION",
            id
          });

          if (response?.ok) {
            showMessage("Application deleted.", "success");
            await loadApplications();
          } else {
            showMessage(response?.error || "Delete failed.", "error");
          }
        }

        if (action === "save") {
          const updates = {};

          card.querySelectorAll("[data-field]").forEach((field) => {
            const key = field.dataset.field;

            updates[key] =
              field.type === "checkbox" ? field.checked : field.value;
          });

          const response = await chrome.runtime.sendMessage({
            type: "UPDATE_APPLICATION",
            id,
            data: updates
          });

          if (response?.ok) {
            showMessage("Application updated and synced to Notion.", "success");
            await loadApplications();
          } else {
            showMessage(response?.error || "Update failed.", "error");
          }
        }
      });
    });
  });
}

function showMessage(text, type = "info") {
  const element = document.getElementById("status");

  element.textContent = text;
  element.classList.add("visible");

  const colors = {
    success: "#dcfce7",
    error: "#fee2e2",
    info: "#e0f2fe"
  };

  element.style.background = colors[type] || colors.info;
}

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

document.getElementById("dashboard").addEventListener("click", () => {
  chrome.tabs.create({
    url: chrome.runtime.getURL("dashboard.html")
  });
});


document.getElementById("trackPage").addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  if (!tab?.id) {
    return;
  }

  chrome.tabs.sendMessage(tab.id, { type: "TRACK_THIS_PAGE" }, () => {
    if (chrome.runtime.lastError) {
      showMessage("Refresh the page and try again.", "error");
      return;
    }

    window.close();
  });
});
