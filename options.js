const PROFILE_FIELDS = [
  "firstName",
  "lastName",
  "fullName",
  "email",
  "phone",
  "linkedin",
  "github",
  "portfolio",
  "city",
  "country",
  "college",
  "degree",
  "graduationYear"
];

document.addEventListener("DOMContentLoaded", loadSettings);

document.getElementById("testNotion").addEventListener("click", testNotion);
document.getElementById("exportBackup").addEventListener("click", exportBackup);
document.getElementById("importBackup").addEventListener("change", importBackup);

async function loadSettings() {
  const storage = await chrome.storage.local.get([
    "notionToken",
    "notionDatabaseId",
    "profile",
    "memory"
  ]);

  document.getElementById("notionToken").value = storage.notionToken || "";
  document.getElementById("notionDatabaseId").value =
    storage.notionDatabaseId || "";

  const profile = storage.profile || {};

  for (const field of PROFILE_FIELDS) {
    document.getElementById(field).value = profile[field] || "";
  }

  renderLearnedAnswers(storage.memory || {});
}

async function saveSettings() {
  const profile = {};

  for (const field of PROFILE_FIELDS) {
    profile[field] = document.getElementById(field).value.trim();
  }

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

  const storage = await chrome.storage.local.get([
    "notionToken",
    "notionDatabaseId"
  ]);

  if (!storage.notionToken || !storage.notionDatabaseId) {
    showMessage("Add both the Notion token and data source ID.", "error");
    return;
  }

  try {
    const response = await fetch(
      `https://api.notion.com/v1/data_sources/${storage.notionDatabaseId}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${storage.notionToken}`,
          "Notion-Version": "2026-03-11"
        }
      }
    );

    if (!response.ok) {
      const error = await response.text();
      showMessage(
        `Notion connection failed: ${response.status}. ${error}`,
        "error"
      );
      return;
    }

    const dataSource = await response.json();

    showMessage(
      `Notion connection successful. Data source: ${
        dataSource?.title?.[0]?.plain_text || dataSource.id
      }`,
      "success"
    );
  } catch (error) {
    showMessage(`Notion connection failed: ${error.message}`, "error");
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

async function importBackup(event) {
  const file = event.target.files[0];

  if (!file) {
    return;
  }

  try {
    const backup = JSON.parse(await file.text());

    const response = await chrome.runtime.sendMessage({
      type: "IMPORT_BACKUP",
      backup
    });

    if (response?.ok) {
      showMessage(
        `Imported ${response.importedApplications} application(s). Total: ${response.totalApplications}.`,
        "success"
      );
      await loadSettings();
    } else {
      showMessage(response?.error || "Import failed.", "error");
    }
  } catch (error) {
    showMessage(`Could not read backup: ${error.message}`, "error");
  } finally {
    event.target.value = "";
  }
}

async function renderLearnedAnswers(memory) {
  const container = document.getElementById("learnedAnswers");
  const entries = Object.entries(memory);

  if (entries.length === 0) {
    container.innerHTML = "<p>No learned answers yet.</p>";
    return;
  }

  container.innerHTML = entries
    .map(
      ([question, answer]) => `
        <div class="answer">
          <input data-question="${escapeHtml(question)}" value="${escapeHtml(
            answer
          )}" />
          <button class="danger" data-delete="${escapeHtml(question)}">
            Delete
          </button>
        </div>
      `
    )
    .join("");

  container.querySelectorAll("input[data-question]").forEach((input) => {
    input.addEventListener("change", async () => {
      const question = input.dataset.question;
      const storage = await chrome.storage.local.get(["memory"]);
      const updated = storage.memory || {};
      updated[question] = input.value;

      await chrome.storage.local.set({
        memory: updated
      });
    });
  });

  container.querySelectorAll("button[data-delete]").forEach((button) => {
    button.addEventListener("click", async () => {
      const question = button.dataset.delete;
      const storage = await chrome.storage.local.get(["memory"]);
      const updated = storage.memory || {};
      delete updated[question];

      await chrome.storage.local.set({
        memory: updated
      });

      await loadSettings();
    });
  });
}

function showMessage(text, type) {
  const element = document.getElementById("message");
  element.textContent = text;
  element.className = `message ${type}`;
  element.style.display = "block";
}

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

document
  .getElementById("diagnoseNotion")
  .addEventListener("click", diagnoseNotion);

async function diagnoseNotion() {
  await saveSettings();

  const response = await chrome.runtime.sendMessage({
    type: "DIAGNOSE_NOTION"
  });

  if (response?.ok) {
    showMessage(
      "All Notion operations succeeded: query, create, update, and trash.",
      "success"
    );
  } else {
    console.error("Notion diagnostic:", response);
    showMessage(
      `Notion diagnostic failed.\n\n${JSON.stringify(
        response?.results || response?.error,
        null,
        2
      )}`,
      "error"
    );
  }
}
