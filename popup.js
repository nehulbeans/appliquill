document.getElementById("autofill").addEventListener("click", autofillPage);
document.getElementById("trackPage").addEventListener("click", trackPage);
document.getElementById("dashboard").addEventListener("click", openDashboard);
document.getElementById("settings").addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
});

loadApplications();

async function autofillPage() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;

  chrome.tabs.sendMessage(tab.id, { type: "AUTOFILL_PAGE" }, (response) => {
    if (chrome.runtime.lastError) {
      showMessage("Refresh the page and try again.", "error");
      return;
    }
    showMessage(
      response?.ok ? `Filled ${response.filled} field(s).` : "Autofill failed.",
      response?.ok ? "success" : "error"
    );
  });
}

async function trackPage() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;

  chrome.tabs.sendMessage(tab.id, { type: "TRACK_THIS_PAGE" }, () => {
    if (chrome.runtime.lastError) {
      showMessage("Refresh the page and try again.", "error");
      return;
    }
    window.close();
  });
}

function openDashboard() {
  chrome.tabs.create({ url: chrome.runtime.getURL("dashboard.html") });
}

async function loadApplications() {
  const storage = await chrome.storage.local.get(["applications"]);
  const applications = storage.applications || [];
  const container = document.getElementById("applications");

  if (applications.length === 0) {
    container.innerHTML = `
      <div class="empty" style="padding:24px 16px;">
        No applications yet.<br />Submit one or click <b>Track page</b>.
      </div>`;
    return;
  }

  container.innerHTML = applications
    .slice(0, 8)
    .map(
      (app) => `
      <div class="app-card">
        <div class="app-title">${escapeHtml(app.role || "Untitled role")}</div>
        <div class="app-company">${escapeHtml(app.company || "")}</div>
        <div class="app-badges">
          <span class="badge">${escapeHtml(app.status || "No status")}</span>
          ${app.star ? `<span class="badge badge-star"><svg class="icon-sm" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>Great company</span>` : ""}
        </div>
        <div class="app-meta">
          ${escapeHtml(app.date || "")} · ${escapeHtml(app.through || "")}
        </div>
      </div>`
    )
    .join("");
}

function showMessage(text, type = "info") {
  const el = document.getElementById("status");
  el.textContent = text;
  el.className = `message message-${type} visible`;
}

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
