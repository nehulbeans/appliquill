document.addEventListener("DOMContentLoaded", loadSettings);

document.getElementById("testNotion").addEventListener("click", testNotion);
document.getElementById("diagnoseNotion").addEventListener("click", diagnoseNotion);
document.getElementById("exportBackup").addEventListener("click", exportBackup);
document.getElementById("importBackup").addEventListener("change", importBackup);
document.getElementById("addCustomField").addEventListener("click", () => {
  addCustomRow({ id: generateId(), label: "", keywords: "", value: "" });
});

document.addEventListener("change", (event) => {
  if (event.target.type === "file") return;
  if (event.target.closest("#learnedAnswers")) return;
  saveSettings();
});
document.getElementById("openDashboard").addEventListener("click", async () => {
  const url = chrome.runtime.getURL("dashboard.html");
  const tabs = await chrome.tabs.query({ url });

  if (tabs.length > 0) {
    await chrome.tabs.update(tabs[0].id, { active: true });
    await chrome.windows.update(tabs[0].windowId, { focused: true });
  } else {
    await chrome.tabs.create({ url });
  }
});
async function loadSettings() {
  const storage = await chrome.storage.local.get([
    "notionToken",
    "notionDatabaseId",
    "profile",
    "memory",
    "customFields"
  ]);

  document.getElementById("notionToken").value = storage.notionToken || "";
  document.getElementById("notionDatabaseId").value = storage.notionDatabaseId || "";

  renderProfileFields(storage.profile || {});
  renderCustomFields(storage.customFields || []);
  renderLearnedAnswers(storage.memory || {});
}

function renderProfileFields(profile) {
  const container = document.getElementById("profileFields");
  const groups = [...new Set(BUILT_IN_FIELDS.map((field) => field.group))];

  container.innerHTML = groups
    .map((group) => {
      const fields = BUILT_IN_FIELDS.filter((field) => field.group === group);

      return `
        <div style="margin-bottom:20px;">
          <div style="font-size:12px;font-weight:650;color:var(--accent-ink);margin-bottom:10px;">
            ${escapeHtml(group)}
          </div>
          <div class="grid-2">
            ${fields
              .map(
                (field) => `
              <div class="field" ${field.multiline ? 'style="grid-column:1/-1;"' : ""}>
                <label>${escapeHtml(field.label)}</label>
                ${
                  field.multiline
                    ? `<textarea data-profile="${field.key}">${escapeHtml(profile[field.key] || "")}</textarea>`
                    : `<input data-profile="${field.key}" value="${escapeHtml(profile[field.key] || "")}" />`
                }
              </div>`
              )
              .join("")}
          </div>
        </div>`;
    })
    .join("");
}

function renderCustomFields(customFields) {
  document.getElementById("customFields").innerHTML = "";
  customFields.forEach(addCustomRow);
}

function addCustomRow(field) {
  const container = document.getElementById("customFields");
  const row = document.createElement("div");

  row.className = "card";
  row.dataset.customId = field.id;
  row.style.cssText = "padding:14px;margin-bottom:10px;background:var(--surface-2);";

  row.innerHTML = `
    <div class="grid-2">
      <div class="field">
        <label>Name</label>
        <input data-custom="label" placeholder="Passport number" value="${escapeHtml(field.label)}" />
      </div>
      <div class="field">
        <label>Match form labels containing</label>
        <input data-custom="keywords" placeholder="passport number, passport no" value="${escapeHtml(field.keywords)}" />
      </div>
      <div class="field" style="grid-column:1/-1;">
        <label>Value</label>
        <textarea data-custom="value" placeholder="What should be filled in">${escapeHtml(field.value)}</textarea>
      </div>
    </div>
    <button class="btn btn-sm btn-danger" data-remove>Remove</button>
  `;

  row.querySelector("[data-remove]").addEventListener("click", async () => {
    row.remove();
    await saveSettings();
  });

  container.appendChild(row);
}

function collectCustomFields() {
  return Array.from(document.querySelectorAll("[data-custom-id]"))
    .map((row) => ({
      id: row.dataset.customId,
      label: row.querySelector("[data-custom='label']").value.trim(),
      keywords: row.querySelector("[data-custom='keywords']").value.trim(),
      value: row.querySelector("[data-custom='value']").value.trim()
    }))
    .filter((field) => field.keywords || field.value || field.label);
}

async function saveSettings() {
  const profile = {};

  document.querySelectorAll("[data-profile]").forEach((input) => {
    profile[input.dataset.profile] = input.value.trim();
  });

  await chrome.storage.local.set({
    notionToken: document.getElementById("notionToken").value.trim(),
    notionDatabaseId: document.getElementById("notionDatabaseId").value.trim(),
    profile,
    customFields: collectCustomFields()
  });
}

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
      showMessage(`Notion connection failed: ${response.status}. ${await response.text()}`, "error");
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

function renderLearnedAnswers(memory) {
  const container = document.getElementById("learnedAnswers");
  const entries = Object.entries(memory);

  if (entries.length === 0) {
    container.innerHTML = "<p style='color:var(--muted);'>No learned answers yet.</p>";
    return;
  }

  container.innerHTML = entries
    .map(
      ([question, answer]) => `
      <div style="display:flex;gap:8px;margin-bottom:8px;">
        <input data-question="${escapeHtml(question)}" value="${escapeHtml(answer)}" />
        <button class="btn btn-sm btn-danger" data-delete="${escapeHtml(question)}">Delete</button>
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

const messageTimers = {};

function showMessage(text, type, targetId = "notionMessage") {
  const element = document.getElementById(targetId);

  if (!element) {
    console.warn(`Message element #${targetId} not found:`, text);
    return;
  }

  element.textContent = text;
  element.className = `message message-${type} result-box visible`;

  clearTimeout(messageTimers[targetId]);

  // Success and info messages fade out. Errors stay until the next action.
  if (type !== "error") {
    messageTimers[targetId] = setTimeout(() => {
      element.classList.remove("visible");
    }, 5000);
  }
}

function generateId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
