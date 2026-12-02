const PROFILE_FIELDS = [
  "firstName", "lastName", "fullName", "email", "phone", "linkedin",
  "github", "portfolio", "city", "country", "college", "degree", "graduationYear"
];

document.addEventListener("DOMContentLoaded", loadSettings);

document.getElementById("testNotion").addEventListener("click", testNotion);
document.getElementById("diagnoseNotion").addEventListener("click", diagnoseNotion);
document.getElementById("exportBackup").addEventListener("click", exportBackup);
document.getElementById("importBackup").addEventListener("change", importBackup);
document.getElementById("openDashboard").addEventListener("click", () => {
  chrome.tabs.create({ url: chrome.runtime.getURL("dashboard.html") });
});

async function loadSettings() {
  const storage = await chrome.storage.local.get([
    "notionToken", "notionDatabaseId", "profile", "memory"
  ]);

  document.getElementById("notionToken").value = storage.notionToken || "";
  document.getElementById("notionDatabaseId").value = storage.notionDatabaseId || "";

  const profile = storage.profile || {};
  PROFILE_FIELDS.forEach((f) => {
    document.getElementById(f).value = profile[f] || "";
  });

  renderLearnedAnswers(storage.memory || {});
}

async function saveSettings() {
  const profile = {};
  PROFILE_FIELDS.forEach((f) => {
    profile[f] = document.getElementById(f).value.trim();
  });

  await chrome.storage.local.set({
    notionToken: document.getElementById("notionToken").value.trim(),
    notionDatabaseId: document.getElementById("notionDatabaseId").value.trim(),
    profile
  });
}

document.querySelectorAll("input").forEach((input) => {
  input.addEventListener("change", saveSettings);
  input.addEventListener("blur", saveSettings);
});

async function testNotion() {
  await saveSettings();
  const storage = await chrome.storage.local.get(["notionToken", "notionDatabaseId"]);

  if (!storage.notionToken || !storage.notionDatabaseId) {
    showMessage("Add both the Notion token and data source ID.", "error");
    return;
  }

  try {
    const response = await fetch(
      `https://api.notion.com/v1/data_sources/${storage.notionDatabaseId}`,
      {
        headers: {
          Authorization: `Bearer ${storage.notionToken}`,
          "Notion-Version": "2026-03-11"
        }
      }
    );

    if (!response.ok) {
      const error = await response.text();
      showMessage(`Notion connection failed: ${response.status}. ${error}`, "error");
      return;
    }

    showMessage("Notion connection successful.", "success");
  } catch (error) {
    showMessage(`Notion connection failed: ${error.message}`, "error");
  }
}

async function diagnoseNotion() {
  await saveSettings();
  const response = await chrome.runtime.sendMessage({ type: "DIAGNOSE_NOTION" });

  if (response?.ok) {
    showMessage("All Notion operations succeeded.", "success");
  } else {
    console.error(response);
    showMessage(
      `Diagnostic failed.\n\n${JSON.stringify(response?.results || response?.error, null, 2)}`,
      "error"
    );
  }
}

async function exportBackup() {
  const response = await chrome.runtime.sendMessage({ type: "EXPORT_BACKUP" });

  showMessage(
    response?.ok ? "Backup downloaded." : response?.error || "Backup failed.",
    response?.ok ? "success" : "error",
    "backupMessage"
  );
}

async function importBackup(event) {
  const file = event.target.files[0];
  if (!file) return;

  try {
    const backup = JSON.parse(await file.text());
    const response = await chrome.runtime.sendMessage({ type: "IMPORT_BACKUP", backup });

    if (response?.ok) {
      showMessage(
        `Imported ${response.importedApplications} application(s). Total: ${response.totalApplications}.`,
        "success",
        "backupMessage"
      );
      await loadSettings();
    } else {
      showMessage(response?.error || "Import failed.", "error", "backupMessage");
    }
  } catch (error) {
    showMessage(`Could not read backup: ${error.message}`, "error", "backupMessage");
  } finally {
    event.target.value = "";
  }
}

async function renderLearnedAnswers(memory) {
  const container = document.getElementById("learnedAnswers");
  const entries = Object.entries(memory);

  if (entries.length === 0) {
    container.innerHTML = "<p style='color:var(--muted);'>No learned answers yet.</p>";
    return;
  }

  container.innerHTML = entries
    .map(
      ([q, a]) => `
      <div style="display:flex;gap:8px;margin-bottom:8px;">
        <input data-question="${escapeHtml(q)}" value="${escapeHtml(a)}" />
        <button class="btn btn-sm btn-danger" data-delete="${escapeHtml(q)}">Delete</button>
      </div>`
    )
    .join("");

  container.querySelectorAll("input[data-question]").forEach((input) => {
    input.addEventListener("change", async () => {
      const storage = await chrome.storage.local.get(["memory"]);
      const updated = storage.memory || {};
      updated[input.dataset.question] = input.value;
      await chrome.storage.local.set({ memory: updated });
    });
  });

  container.querySelectorAll("button[data-delete]").forEach((button) => {
    button.addEventListener("click", async () => {
      const storage = await chrome.storage.local.get(["memory"]);
      const updated = storage.memory || {};
      delete updated[button.dataset.delete];
      await chrome.storage.local.set({ memory: updated });
      await loadSettings();
    });
  });
}

function showMessage(text, type, targetId = "notionMessage") {
  const el = document.getElementById(targetId);
  if (!el) return;

  el.textContent = text;
  el.className = `message result-box message-${type} visible`;
}

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
