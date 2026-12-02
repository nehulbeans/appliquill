const NOTION_API_VERSION = "2026-03-11";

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

chrome.runtime.onInstalled.addListener(async () => {
  // Remove oversized snapshots created by the earlier version.
  await chrome.storage.local.remove("snapshots");

  syncWithNotion().catch(console.error);
});

chrome.runtime.onInstalled.addListener(() => {
  syncWithNotion().catch(console.error);
});

chrome.runtime.onStartup.addListener(() => {
  syncWithNotion().catch(console.error);
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const handlers = {
    SAVE_APPLICATION: () => saveApplication(message.data),
    UPDATE_APPLICATION: () => updateApplication(message.id, message.data),
    DELETE_APPLICATION: () => deleteApplication(message.id),
    SYNC_NOW: () => syncWithNotion(),
    EXPORT_BACKUP: () => exportBackup(),
    IMPORT_BACKUP: () => importBackup(message.backup)
  };

  const handler = handlers[message.type];

  if (!handler) {
    return;
  }

  handler()
    .then((result) => sendResponse(result))
    .catch((error) => {
      console.error(error);
      sendResponse({ ok: false, error: String(error) });
    });

  return true;
});

async function getNotionConfig() {
  const storage = await chrome.storage.local.get([
    "notionToken",
    "notionDatabaseId"
  ]);

  if (!storage.notionToken || !storage.notionDatabaseId) {
    throw new Error("Notion token or data source ID is missing.");
  }

  const dataSourceId = await resolveDataSourceId(
    storage.notionToken,
    storage.notionDatabaseId
  );

  return {
    token: storage.notionToken,
    dataSourceId
  };
}

async function resolveDataSourceId(token, idOrDataSourceId) {
  // If the user pasted a data source ID, this request succeeds directly.
  const direct = await fetch(
    `https://api.notion.com/v1/data_sources/${idOrDataSourceId}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        "Notion-Version": NOTION_API_VERSION
      }
    }
  );

  if (direct.ok) {
    return idOrDataSourceId;
  }

  // Otherwise, treat it as a database ID and use its first data source.
  const response = await fetch(
    `https://api.notion.com/v1/databases/${idOrDataSourceId}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        "Notion-Version": NOTION_API_VERSION
      }
    }
  );

  if (!response.ok) {
    const error = await response.text();
    throw new Error(
      `Could not resolve Notion data source. Check the ID and integration connection. ${response.status}: ${error}`
    );
  }

  const database = await response.json();
  const dataSourceId = database?.data_sources?.[0]?.id;

  if (!dataSourceId) {
    throw new Error(
      "This Notion database has no accessible data source. Copy its Data source ID from Notion."
    );
  }

  return dataSourceId;
}

async function saveApplication(application) {
  const storage = await chrome.storage.local.get(["applications"]);
  const applications = storage.applications || [];

  const record = {
    id: generateId(),
    notionPageId: "",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    locallyDeleted: false,
    ...application
  };

  applications.unshift(record);

  await chrome.storage.local.set({ applications });
  await createLocalSnapshot();

  let notionResult = {
    attempted: 0,
    succeeded: 0,
    failed: 0,
    message: "Notion is not configured."
  };

  try {
    const config = await getNotionConfig();
    const page = await createNotionPage(record, config);

    record.notionPageId = page.id;

    const index = applications.findIndex((item) => item.id === record.id);

    if (index !== -1) {
      applications[index] = record;
    }

    await chrome.storage.local.set({ applications });

    notionResult = {
      attempted: 1,
      succeeded: 1,
      failed: 0,
      message: "Saved to Notion."
    };
  } catch (error) {
    console.error(error);
    notionResult = {
      attempted: 1,
      succeeded: 0,
      failed: 1,
      message: `Saved locally. Notion sync failed: ${error.message}`
    };
  }

  return {
    ok: true,
    application: record,
    notion: notionResult
  };
}

async function updateApplication(id, updates) {
  const storage = await chrome.storage.local.get(["applications"]);
  const applications = storage.applications || [];
  const index = applications.findIndex((item) => item.id === id);

  if (index === -1) {
    throw new Error("Application not found.");
  }

  const updated = {
    ...applications[index],
    ...updates,
    updatedAt: new Date().toISOString()
  };

  applications[index] = updated;

  await chrome.storage.local.set({ applications });
  await createLocalSnapshot();

  if (updated.notionPageId) {
    const config = await getNotionConfig();
    await updateNotionPage(updated, config);
  }

  return {
    ok: true,
    application: updated
  };
}

async function deleteApplication(id) {
  const storage = await chrome.storage.local.get(["applications"]);
  const applications = storage.applications || [];
  const application = applications.find((item) => item.id === id);

  if (!application) {
    throw new Error("Application not found.");
  }

  if (application.notionPageId) {
    const config = await getNotionConfig();
    await trashNotionPage(application.notionPageId, config);
  }

  await chrome.storage.local.set({
    applications: applications.filter((item) => item.id !== id)
  });

  await createLocalSnapshot();

  return { ok: true };
}

async function syncWithNotion() {
  const config = await getNotionConfig();
  const remotePages = await queryAllNotionPages(config);

  const storage = await chrome.storage.local.get(["applications"]);
  const localApplications = storage.applications || [];

  const localByNotionId = new Map(
    localApplications
      .filter((item) => item.notionPageId)
      .map((item) => [item.notionPageId, item])
  );

  const remoteByNotionId = new Map(
    remotePages.map((item) => [item.notionPageId, item])
  );

  const merged = [];
  let pulled = 0;
  let updated = 0;
  let deleted = 0;

  for (const remote of remotePages) {
    const local =
      localByNotionId.get(remote.notionPageId) ||
      findLocalMatch(localApplications, remote);

    if (!local) {
      merged.push(remote);
      pulled += 1;
      continue;
    }

    const localTime = Date.parse(local.updatedAt || local.createdAt || 0);
    const remoteTime = Date.parse(remote.updatedAt || remote.createdAt || 0);
    const winner = remoteTime >= localTime ? remote : local;

    merged.push({
      ...local,
      ...winner,
      id: local.id,
      notionPageId: remote.notionPageId,
      updatedAt: winner.updatedAt
    });

    if (winner === remote) {
      updated += 1;
    }
  }

  for (const local of localApplications) {
    const remote = local.notionPageId
      ? remoteByNotionId.get(local.notionPageId)
      : null;

    if (remote) {
      continue;
    }

    if (local.notionPageId) {
      deleted += 1;
      continue;
    }

    merged.push(local);
  }

  await chrome.storage.local.set({ applications: merged });
  await createLocalSnapshot();

  return {
    ok: true,
    pulled,
    updated,
    deleted,
    message: `Synced: ${pulled} new, ${updated} updated, ${deleted} removed.`
  };
}

function findLocalMatch(applications, remote) {
  const remoteLink = normalizeUrl(remote.link);

  return applications.find((local) => {
    if (local.notionPageId) {
      return false;
    }

    return normalizeUrl(local.link) === remoteLink;
  });
}

function normalizeUrl(value) {
  try {
    const url = new URL(value);
    url.hash = "";
    return url.toString();
  } catch {
    return String(value || "");
  }
}

async function queryAllNotionPages(config) {
  const pages = [];
  let cursor = "";

  do {
    const response = await fetch(
      `https://api.notion.com/v1/data_sources/${config.dataSourceId}/query`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${config.token}`,
          "Notion-Version": NOTION_API_VERSION,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(
          cursor
            ? {
                start_cursor: cursor,
                page_size: 100
              }
            : {
                page_size: 100
              }
        )
      }
    );

    if (!response.ok) {
      const error = await response.text();
      throw new Error(
        `Notion query failed: ${response.status}. ${error}`
      );
    }

    const data = await response.json();

    for (const page of data.results || []) {
      const application = parseNotionPage(page);

      if (application) {
        pages.push(application);
      }
    }

    cursor = data.has_more ? data.next_cursor : "";
  } while (cursor);

  return pages;
}

function parseNotionPage(page) {
  const properties = page.properties || {};

  return {
    id: generateId(),
    notionPageId: page.id,
    createdAt: page.created_time,
    updatedAt: page.last_edited_time,
    locallyDeleted: false,
    role: getTitle(properties.Role),
    company: getText(properties.Company),
    status: getSelect(properties.Status),
    jobType: getSelect(properties["Job Type"]),
    location: getText(properties.Location),
    workMode: getSelect(properties["Work Mode"]),
    date: getDate(properties["Applied Date"]),
    through: getText(properties["Applied Through"]),
    link: getUrl(properties.Link),
    notes: getText(properties.Notes),
    contact: getText(properties.Contact),
    star: getCheckbox(properties.Star)
  };
}

function getTitle(property) {
  return property?.title?.[0]?.plain_text || "";
}

function getText(property) {
  return property?.rich_text?.[0]?.plain_text || "";
}

function getSelect(property) {
  return property?.select?.name || "";
}

function getDate(property) {
  return property?.date?.start || "";
}

function getUrl(property) {
  return property?.url || "";
}

function getCheckbox(property) {
  return Boolean(property?.checkbox);
}

async function createNotionPage(application, config) {
  const parentVariants = [
    {
      type: "data_source_id",
      data_source_id: config.dataSourceId
    },
    {
      data_source: config.dataSourceId
    }
  ];

  let lastError = "";

  for (const parent of parentVariants) {
    const response = await fetch("https://api.notion.com/v1/pages", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.token}`,
        "Notion-Version": NOTION_API_VERSION,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        parent,
        properties: buildNotionProperties(application)
      })
    });

    if (response.ok) {
      return response.json();
    }

    lastError = `${response.status}: ${await response.text()}`;
  }

  throw new Error(`Notion create failed. ${lastError}`);
}

async function updateNotionPage(application, config) {
  const response = await fetch(
    `https://api.notion.com/v1/pages/${application.notionPageId}`,
    {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${config.token}`,
        "Notion-Version": NOTION_API_VERSION,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        properties: buildNotionProperties(application)
      })
    }
  );

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Notion update failed: ${response.status}. ${error}`);
  }

  return response.json();
}

async function trashNotionPage(pageId, config) {
  const response = await fetch(
    `https://api.notion.com/v1/pages/${pageId}`,
    {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${config.token}`,
        "Notion-Version": NOTION_API_VERSION,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        in_trash: true
      })
    }
  );

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Notion delete failed: ${response.status}. ${error}`);
  }

  return response.json();
}

function buildNotionProperties(application) {
  return {
    Role: {
      title: [
        {
          text: {
            content: application.role || "Untitled role"
          }
        }
      ]
    },
    Company: textProperty(application.company),
    Status: selectProperty(application.status),
    "Job Type": selectProperty(application.jobType),
    Location: textProperty(application.location),
    "Work Mode": selectProperty(application.workMode),
    "Applied Date": {
      date: application.date
        ? {
            start: application.date
          }
        : null
    },
    "Applied Through": textProperty(application.through),
    Link: {
      url: isSafeUrl(application.link) ? application.link : null
    },
    Notes: textProperty(application.notes),
    Contact: textProperty(application.contact),
    Star: {
      checkbox: Boolean(application.star)
    }
  };
}

function textProperty(value) {
  return {
    rich_text: [
      {
        text: {
          content: String(value || "").slice(0, 1900)
        }
      }
    ]
  };
}

function selectProperty(value) {
  if (!value) {
    return null;
  }

  return {
    select: {
      name: value
    }
  };
}

function isSafeUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function generateId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

async function createLocalSnapshot() {
  const storage = await chrome.storage.local.get([
    "applications",
    "profile",
    "memory",
    "notionDatabaseId"
  ]);

  const snapshot = {
    savedAt: new Date().toISOString(),
    applications: storage.applications || [],
    profile: storage.profile || {},
    memory: storage.memory || {},
    notionDatabaseId: storage.notionDatabaseId || ""
  };

  const existing = await chrome.storage.local.get(["snapshots"]);
  const snapshots = existing.snapshots || [];

  await chrome.storage.local.set({
    snapshots: [snapshot, ...snapshots].slice(0, 5)
  });
}

async function exportBackup() {
  const storage = await chrome.storage.local.get(null);

  const safeBackup = {
    version: 3,
    exportedAt: new Date().toISOString(),
    applications: storage.applications || [],
    profile: storage.profile || {},
    memory: storage.memory || {},
    notionDatabaseId: storage.notionDatabaseId || "",
    customFields: storage.customFields || [],
  };

  const json = JSON.stringify(safeBackup, null, 2);
  const dataUrl = `data:application/json;charset=utf-8,${encodeURIComponent(
    json
  )}`;

  const downloadId = await chrome.downloads.download({
    url: dataUrl,
    filename: `job-tracker-backup-${new Date()
      .toISOString()
      .slice(0, 10)}.json`,
    saveAs: true
  });

  return {
    ok: true,
    downloadId
  };
}

async function importBackup(backup) {
  if (!backup || typeof backup !== "object") {
    throw new Error("Invalid backup file.");
  }

  const existing = await chrome.storage.local.get([
    "applications",
    "profile",
    "memory",
    "customFields"
  ]);

  const importedApplications = Array.isArray(backup.applications)
    ? backup.applications
    : [];

  const applications = mergeById(
    existing.applications || [],
    importedApplications
  );

  await chrome.storage.local.set({
    applications,
    profile: {
      ...(existing.profile || {}),
      ...(backup.profile || {})
    },
    memory: {
      ...(existing.memory || {}),
      ...(backup.memory || {})
    },
    customFields: mergeById(
      existing.customFields || [],
      Array.isArray(backup.customFields) ? backup.customFields : []
    ),
  });

  return {
    ok: true,
    importedApplications: importedApplications.length,
    totalApplications: applications.length
  };
}

function mergeById(current, imported) {
  const byId = new Map();

  for (const item of current) {
    if (item?.id) {
      byId.set(item.id, item);
    }
  }

  for (const item of imported) {
    if (item?.id && !byId.has(item.id)) {
      byId.set(item.id, item);
    }
  }

  return Array.from(byId.values());
}


chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "DIAGNOSE_NOTION") {
    diagnoseNotion()
      .then((result) => sendResponse(result))
      .catch((error) => sendResponse({ ok: false, error: String(error) }));

    return true;
  }
});

async function diagnoseNotion() {
  const results = [];

  const config = await getNotionConfig();

  results.push({
    step: "Resolve data source",
    ok: true,
    dataSourceId: config.dataSourceId
  });

  const queryResponse = await fetch(
    `https://api.notion.com/v1/data_sources/${config.dataSourceId}/query`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.token}`,
        "Notion-Version": NOTION_API_VERSION,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        page_size: 1
      })
    }
  );

  const queryText = await queryResponse.text();

  results.push({
    step: "Query data source",
    ok: queryResponse.ok,
    status: queryResponse.status,
    response: queryText.slice(0, 1500)
  });

  if (!queryResponse.ok) {
    return {
      ok: false,
      results
    };
  }

  const testApplication = {
    role: `Extension test ${Date.now()}`,
    company: "Test Company",
    status: "Applied",
    jobType: "Internship",
    location: "",
    workMode: "Remote Friendly",
    date: new Date().toISOString().slice(0, 10),
    through: "Extension test",
    link: "https://example.com/",
    notes: "Temporary diagnostic record",
    contact: "",
    star: false
  };

  let createdPage;

  try {
    createdPage = await createNotionPage(testApplication, config);

    results.push({
      step: "Create page",
      ok: true,
      pageId: createdPage.id
    });
  } catch (error) {
    results.push({
      step: "Create page",
      ok: false,
      error: String(error)
    });

    return {
      ok: false,
      results
    };
  }

  try {
    await updateNotionPage(
      {
        ...testApplication,
        notionPageId: createdPage.id,
        status: "In Progress"
      },
      config
    );

    results.push({
      step: "Update page",
      ok: true
    });
  } catch (error) {
    results.push({
      step: "Update page",
      ok: false,
      error: String(error)
    });
  }

  try {
    await trashNotionPage(createdPage.id, config);

    results.push({
      step: "Trash page",
      ok: true
    });
  } catch (error) {
    results.push({
      step: "Trash page",
      ok: false,
      error: String(error)
    });
  }

  return {
    ok: results.every((item) => item.ok),
    results
  };
}
