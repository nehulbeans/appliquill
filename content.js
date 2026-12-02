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

const WORK_MODE_OPTIONS = [
  "Fully Remote",
  "Hybrid",
  "On-site",
  "Remote Friendly"
];

const BLOCKED_HOSTS = [
  "chatgpt.com",
  "openai.com",
  "claude.ai",
  "anthropic.com",
  "gemini.google.com",
  "perplexity.ai",
  "mail.google.com",
  "docs.google.com",
  "drive.google.com",
  "google.com",
  "notion.so",
  "notion.com",
  "github.com",
  "stackoverflow.com",
  "reddit.com",
  "x.com",
  "twitter.com",
  "facebook.com",
  "instagram.com",
  "youtube.com",
  "whatsapp.com",
  "slack.com",
  "discord.com"
];

const ATS_HOSTS = [
  "greenhouse.io",
  "lever.co",
  "ashbyhq.com",
  "myworkdayjobs.com",
  "workday.com",
  "workable.com",
  "smartrecruiters.com",
  "icims.com",
  "jobvite.com",
  "taleo.net",
  "bamboohr.com",
  "recruitee.com",
  "breezy.hr",
  "teamtailor.com",
  "pinpointhq.com",
  "successfactors.com",
  "eightfold.ai",
  "dayforcehiring.com",
  "wellfound.com",
  "applytojob.com",
  "jazzhr.com",
  "rippling.com"
];

const APPLICATION_PATH_PATTERN =
  /(^|\/)(apply|application|applications|careers?|jobs?|positions?|openings?|vacancies|opportunities)(\/|$|-)/i;

const SUCCESS_TEXT_PATTERNS = [
  /application (has been )?submitted/i,
  /thank you for (your )?application/i,
  /your application (has been|was) (submitted|received)/i,
  /application received/i,
  /we(’|')?ve received your application/i,
  /thanks for applying/i,
  /successfully (submitted|applied)/i
];

const PROFILE_PATTERNS = {
  firstName: /first name|given name/i,
  lastName: /last name|surname|family name/i,
  fullName: /full name/i,
  email: /e-?mail/i,
  phone: /phone|mobile/i,
  linkedin: /linkedin/i,
  github: /github/i,
  portfolio: /portfolio|personal website|website/i,
  city: /\bcity\b/i,
  country: /\bcountry\b/i,
  college: /college|university|school/i,
  degree: /degree|qualification/i,
  graduationYear: /graduation|expected graduation/i
};

const SENSITIVE_LABELS =
  /password|passcode|ssn|social security|credit card|card number|cvv|cvc|otp|one[- ]time/i;

let lastConfirmationTime = 0;
let isObservingSuccess = false;
let pendingApplicationContext = null;

function hostMatches(host, list) {
  return list.some((item) => host === item || host.endsWith(`.${item}`));
}

function isBlockedSite() {
  return hostMatches(window.location.hostname.toLowerCase(), BLOCKED_HOSTS);
}

function isKnownAtsSite() {
  return hostMatches(window.location.hostname.toLowerCase(), ATS_HOSTS);
}

function hasApplicationPath() {
  return APPLICATION_PATH_PATTERN.test(window.location.pathname);
}

function isApplicationContext() {
  if (isBlockedSite()) {
    return false;
  }

  return isKnownAtsSite() || hasApplicationPath();
}

function shouldAutofillOnLoad() {
  return isApplicationContext();
}

document.addEventListener("DOMContentLoaded", initialize);
initialize();

function initialize() {
  if (window.__jobTrackerInitialized) {
    return;
  }

  window.__jobTrackerInitialized = true;

  attachSubmissionListener();
  attachLearningListeners();
  startSuccessObserver();

  if (shouldAutofillOnLoad()) {
    setTimeout(() => {
      autofillPage().catch(console.error);
    }, 1500);
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "AUTOFILL_PAGE") {
    autofillPage()
      .then((result) => sendResponse(result))
      .catch((error) => sendResponse({ ok: false, error: String(error) }));

    return true;
  }

  if (message.type === "TRACK_THIS_PAGE") {
    showConfirmationPopup(extractApplicationData(), "manual");
    sendResponse({ ok: true });
  }
});

function attachSubmissionListener() {
  document.addEventListener(
    "submit",
    (event) => {
      const form = event.target;

      if (!(form instanceof HTMLFormElement)) {
        return;
      }

      if (!isRealApplicationForm(form)) {
        return;
      }

      pendingApplicationContext = {
        form,
        source: "form-submit",
        at: Date.now()
      };

      handlePossibleSubmission(form, "form-submit");
    },
    true
  );
}

function attachLearningListeners() {
  const handler = (event) => {
    if (!isApplicationContext()) {
      return;
    }

    learnFromField(event.target);
  };

  document.addEventListener("change", handler, true);
  document.addEventListener("blur", handler, true);
}

function startSuccessObserver() {
  if (isObservingSuccess) {
    return;
  }

  isObservingSuccess = true;

  const observer = new MutationObserver(() => {
    if (!pendingApplicationContext) {
      return;
    }

    if (Date.now() - pendingApplicationContext.at > 30000) {
      pendingApplicationContext = null;
      return;
    }

    if (detectSubmissionSuccess()) {
      const context = pendingApplicationContext;
      pendingApplicationContext = null;

      handlePossibleSubmission(context.form, context.source);
    }
  });

  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    characterData: true
  });
}

function detectSubmissionSuccess() {
  const text = document.body.innerText || "";

  return SUCCESS_TEXT_PATTERNS.some((pattern) => pattern.test(text));
}

function handlePossibleSubmission(form, source) {
  if (!isRealApplicationForm(form)) {
    return;
  }

  if (Date.now() - lastConfirmationTime < 10000) {
    return;
  }

  lastConfirmationTime = Date.now();

  showConfirmationPopup(extractApplicationData(), source);
}

function fieldDescriptor(field) {
  const labelText = field.id
    ? document.querySelector(`label[for="${CSS.escape(field.id)}"]`)
        ?.innerText || ""
    : "";

  const wrapperText =
    field.closest("label, fieldset, [class*='field'], [class*='upload'], div")
      ?.innerText || "";

  return [
    field.name,
    field.id,
    field.getAttribute("aria-label"),
    field.getAttribute("data-qa"),
    field.getAttribute("data-testid"),
    labelText,
    wrapperText.slice(0, 160)
  ]
    .join(" ")
    .toLowerCase();
}

function isRealApplicationForm(form) {
  if (!form || !isApplicationContext()) {
    return false;
  }

  const fileInputs = Array.from(form.querySelectorAll("input[type='file']"));

  const hasResumeUpload = fileInputs.some((input) =>
    /resume|curriculum vitae|\bcv\b/.test(fieldDescriptor(input))
  );

  if (!hasResumeUpload) {
    return false;
  }

  const inputs = Array.from(form.querySelectorAll("input, textarea, select"));

  const hasEmail = inputs.some(
    (input) =>
      input.type === "email" ||
      /e-?mail/.test(fieldDescriptor(input)) ||
      input.autocomplete === "email"
  );

  const hasName = inputs.some((input) =>
    /first name|last name|full name|given name|surname/.test(
      fieldDescriptor(input)
    )
  );

  const hasPhone = inputs.some(
    (input) =>
      input.type === "tel" ||
      /phone|mobile/.test(fieldDescriptor(input))
  );

  return hasEmail && (hasName || hasPhone);
}

function extractApplicationData() {
  const jsonLd = extractJsonLdJobPosting();
  const pageText = document.body.innerText.slice(0, 8000);
  const host = window.location.hostname.replace(/^www\./, "");

  const role =
    jsonLd?.title ||
    getMetaContent("og:title") ||
    document.title ||
    "";

  const company =
    jsonLd?.hiringOrganization?.name ||
    getMetaContent("og:site_name") ||
    host.split(".")[0];

  return {
    role,
    company,
    status: "Applied",
    jobType: detectJobType(jsonLd, role, pageText),
    location: extractLocation(jsonLd),
    workMode: detectWorkMode(jsonLd, pageText),
    date: new Date().toISOString().slice(0, 10),
    through: detectAppliedThrough(host),
    link: window.location.href,
    notes: "",
    contact: "",
    star: false
  };
}

function extractJsonLdJobPosting() {
  const scripts = document.querySelectorAll(
    "script[type='application/ld+json']"
  );

  for (const script of scripts) {
    try {
      const parsed = JSON.parse(script.textContent);
      const candidates = Array.isArray(parsed) ? parsed : [parsed];

      for (const candidate of candidates) {
        if (candidate?.["@type"] === "JobPosting") {
          return candidate;
        }

        if (Array.isArray(candidate?.["@graph"])) {
          const job = candidate["@graph"].find(
            (item) => item?.["@type"] === "JobPosting"
          );

          if (job) {
            return job;
          }
        }
      }
    } catch {
      // Ignore malformed JSON-LD.
    }
  }

  return null;
}

function getMetaContent(name) {
  return (
    document.querySelector(`meta[property="${name}"]`)?.content ||
    document.querySelector(`meta[name="${name}"]`)?.content ||
    ""
  );
}

function extractLocation(jsonLd) {
  const address = jsonLd?.jobLocation?.address;

  if (!address) {
    return "";
  }

  return [
    address.addressLocality,
    address.addressRegion,
    address.addressCountry
  ]
    .filter(Boolean)
    .join(", ");
}

function detectJobType(jsonLd, role, pageText) {
  const combined = [
    Array.isArray(jsonLd?.employmentType)
      ? jsonLd.employmentType.join(" ")
      : jsonLd?.employmentType || "",
    role,
    pageText.slice(0, 2000)
  ]
    .join(" ")
    .toLowerCase();

  if (/intern/.test(combined)) {
    return "Internship";
  }

  if (/fellow/.test(combined)) {
    return "Fellowship";
  }

  if (/contract|temporary|freelance/.test(combined)) {
    return "Contract";
  }

  return "Full time";
}

function detectWorkMode(jsonLd, pageText) {
  if (jsonLd?.jobLocationType === "TELECOMMUTE") {
    return "Fully Remote";
  }

  const match = pageText
    .toLowerCase()
    .match(/fully remote|remote|hybrid|on-?site/);

  if (!match) {
    return "On-site";
  }

  const value = match[0];

  if (value.includes("hybrid")) {
    return "Hybrid";
  }

  if (value.includes("site")) {
    return "On-site";
  }

  if (value.includes("fully")) {
    return "Fully Remote";
  }

  return "Remote Friendly";
}

function detectAppliedThrough(host) {
  const platforms = [
    "linkedin",
    "indeed",
    "naukri",
    "wellfound",
    "glassdoor",
    "greenhouse",
    "lever",
    "ashby",
    "workday",
    "smartrecruiters"
  ];

  const matched = platforms.find((platform) => host.includes(platform));

  return matched || "Company website";
}

function showConfirmationPopup(application, source = "form-submit") {
  removeExistingPopup();

  const host = document.createElement("div");
  host.id = "job-tracker-extension-host";

  const root = host.attachShadow({ mode: "open" });

  const optionsHtml = (options, selected) =>
    options
      .map(
        (option) =>
          `<option value="${escapeHtml(option)}" ${
            option === selected ? "selected" : ""
          }>${escapeHtml(option)}</option>`
      )
      .join("");

  root.innerHTML = `
    <style>
      :root {
        --bg: #f7f5ee; --surface: #fff; --border: #e8e4d6; --border-strong: #d8d2bf;
        --ink: #1f1d16; --muted: #7a766a;
        --accent: #5f7131; --accent-hover: #4e5e28;
        --radius-sm: 8px; --radius-lg: 16px;
        --shadow: 0 16px 40px rgba(31,29,22,0.14);
        --font: "Inter", system-ui, sans-serif;
      }

      .overlay {
        position: fixed; inset: 0; z-index: 2147483647;
        background: rgba(28,25,23,0.45);
        display: flex; align-items: center; justify-content: center;
        font-family: var(--font);
      }

      .card {
        width: min(540px, calc(100vw - 32px));
        max-height: 88vh; overflow-y: auto;
        background: var(--surface); color: var(--ink);
        border-radius: var(--radius-lg); box-shadow: var(--shadow);
      }

      .header {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 18px 22px;
        background: linear-gradient(135deg, #5f7131, #3f4c1d);
        color: #fff;
      }
      .header img { width: 34px; height: 34px; border-radius: 8px; }

      .header h2 { margin: 0; font-size: 17px; font-weight: 650; }
      .header p { margin: 4px 0 0; font-size: 12px; opacity: 0.85; }

      .body { padding: 20px 22px; }
      .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
      .full { grid-column: 1 / -1; }

      label {
        display: block; margin-bottom: 5px;
        font-size: 11px; font-weight: 650; letter-spacing: 0.05em;
        text-transform: uppercase; color: var(--muted);
      }

      input, select, textarea {
        width: 100%; padding: 9px 11px; box-sizing: border-box;
        border: 1px solid var(--border-strong); border-radius: var(--radius-sm);
        font-size: 13px; font-family: var(--font); color: var(--ink); background: var(--surface);
      }

      input:focus, select:focus, textarea:focus {
        outline: none;
        border-color: var(--accent);
        box-shadow: 0 0 0 3px rgba(95,113,49,0.16);
      }


      textarea { min-height: 70px; resize: vertical; }

      .star { background: #f7f5e6; border-color: #e6e0bf; }
      .star input { width: auto; }

      .footer { background: #fbfaf5; }

      button {
        padding: 9px 16px; border: 0; border-radius: var(--radius-sm);
        font-size: 13px; font-weight: 600; cursor: pointer; font-family: var(--font);
      }
      #dismiss { background: #e7e2da; color: var(--ink); }
      #save { background: var(--accent); color: #fff; }
      #save:hover { background: var(--accent-hover); }
    </style>

    <div class="overlay">
      <div class="card">
      <div class="header">
        <img src="${chrome.runtime.getURL("icons/icon48.png")}" alt="" />
        <div>
          <h2>Track this application</h2>
          <p>Detected by ${escapeHtml(source)}. Edit anything before saving.</p>
        </div>
      </div>

        <div class="body">
          <div class="grid">
            <div class="full"><label>Role</label><input id="role" value="${escapeHtml(application.role)}" /></div>
            <div class="full"><label>Company</label><input id="company" value="${escapeHtml(application.company)}" /></div>

            <div><label>Status</label>
              <select id="status">
                ${STATUS_OPTIONS.map((o) => `<option value="${escapeHtml(o)}" ${o === application.status ? "selected" : ""}>${escapeHtml(o)}</option>`).join("")}
              </select>
            </div>

            <div><label>Job type</label>
              <select id="jobType">
                ${JOB_TYPE_OPTIONS.map((o) => `<option value="${escapeHtml(o)}" ${o === application.jobType ? "selected" : ""}>${escapeHtml(o)}</option>`).join("")}
              </select>
            </div>

            <div><label>Work mode</label>
              <select id="workMode">
                ${WORK_MODE_OPTIONS.map((o) => `<option value="${escapeHtml(o)}" ${o === application.workMode ? "selected" : ""}>${escapeHtml(o)}</option>`).join("")}
              </select>
            </div>

            <div><label>Application date</label>
              <input id="date" type="date" value="${escapeHtml(application.date)}" />
            </div>

            <div class="full"><label>Location</label><input id="location" value="${escapeHtml(application.location)}" /></div>
            <div class="full"><label>Applied through</label><input id="through" value="${escapeHtml(application.through)}" /></div>
            <div class="full"><label>Job posting link</label><input id="link" value="${escapeHtml(application.link)}" /></div>
            <div class="full"><label>Contact person and details</label><input id="contact" value="${escapeHtml(application.contact)}" /></div>
            <div class="full"><label>Notes</label><textarea id="notes">${escapeHtml(application.notes)}</textarea></div>

            <div class="star full">
              <input id="star" type="checkbox" />
              <label for="star" style="margin:0;">⭐ Mark as a great company</label>
            </div>
          </div>
        </div>

        <div class="footer">
          <button id="dismiss">Dismiss</button>
          <button id="save">Save & track</button>
        </div>
      </div>
    </div>
  `;

  root.getElementById("dismiss").addEventListener("click", () => {
    host.remove();
  });

  root.querySelector(".overlay").addEventListener("click", (event) => {
    if (event.target.classList.contains("overlay")) {
      host.remove();
    }
  });

  root.getElementById("save").addEventListener("click", async () => {
    const data = {
      role: root.getElementById("role").value,
      company: root.getElementById("company").value,
      status: root.getElementById("status").value,
      jobType: root.getElementById("jobType").value,
      location: root.getElementById("location").value,
      workMode: root.getElementById("workMode").value,
      date: root.getElementById("date").value,
      through: root.getElementById("through").value,
      link: root.getElementById("link").value,
      contact: root.getElementById("contact").value,
      notes: root.getElementById("notes").value,
      star: root.getElementById("star").checked
    };

    const response = await chrome.runtime.sendMessage({
      type: "SAVE_APPLICATION",
      data
    });

    host.remove();

    if (response?.ok) {
      showToast(`Saved locally. ${response.notion?.message || ""}`);
    } else {
      showToast(`Could not save: ${response?.error || "unknown error"}`);
    }
  });

  document.documentElement.appendChild(host);
}

function removeExistingPopup() {
  document.getElementById("job-tracker-extension-host")?.remove();
}

function showToast(message) {
  const host = document.createElement("div");
  const root = host.attachShadow({ mode: "open" });

  root.innerHTML = `
    <style>
      :host { all: initial; font-family: Inter, system-ui, sans-serif; }

      .toast {
        position: fixed;
        bottom: 22px;
        right: 22px;
        z-index: 2147483647;
        display: flex;
        align-items: center;
        gap: 9px;
        max-width: 380px;
        padding: 11px 14px;
        background: #101828;
        color: #fff;
        font-size: 13px;
        border-radius: 10px;
        box-shadow: 0 12px 30px rgba(16, 24, 40, 0.28);
      }

      .dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: #22c55e;
      }
    </style>

    <div class="toast">
      <div class="dot"></div>
      <div>${escapeHtml(message)}</div>
    </div>
  `;

  document.documentElement.appendChild(host);
  setTimeout(() => host.remove(), 5000);
}

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

async function autofillPage() {
  const storage = await chrome.storage.local.get(["profile", "memory"]);
  const profile = storage.profile || {};
  const memory = storage.memory || {};

  const fields = document.querySelectorAll(
    "input:not([type='file']):not([type='hidden']):not([type='password']), textarea, select"
  );

  let filled = 0;

  for (const field of fields) {
    const label = getFieldLabel(field);

    if (!label) {
      continue;
    }

    if (field.type === "checkbox" || field.type === "radio") {
      const desired = memory[label] || findProfileAnswer(label, profile);

      if (
        desired &&
        normalizeLabel(field.value || field.labels?.[0]?.innerText || "") ===
          normalizeLabel(desired)
      ) {
        if (!field.checked) {
          field.click();
          filled += 1;
        }
      }

      continue;
    }

    if (field.value) {
      continue;
    }

    const value = memory[label] || findProfileAnswer(label, profile);

    if (!value) {
      continue;
    }

    if (setFieldValue(field, value)) {
      filled += 1;
    }
  }

  return { ok: true, filled };
}

function findProfileAnswer(label, profile) {
  for (const [profileKey, pattern] of Object.entries(PROFILE_PATTERNS)) {
    if (pattern.test(label) && profile[profileKey]) {
      return profile[profileKey];
    }
  }

  return "";
}

function getFieldLabel(field) {
  if (field.type === "radio" || field.type === "checkbox") {
    return normalizeLabel(
      field.labels?.[0]?.innerText ||
        field.closest("label")?.innerText ||
        field.getAttribute("aria-label") ||
        field.value ||
        field.name ||
        ""
    );
  }

  const id = field.id
    ? document.querySelector(`label[for="${CSS.escape(field.id)}"]`)
        ?.innerText
    : "";

  const closestLabel = field.closest("label")?.innerText || "";
  const ariaLabel = field.getAttribute("aria-label") || "";
  const placeholder = field.placeholder || "";
  const name = field.name || "";

  return normalizeLabel(id || closestLabel || ariaLabel || placeholder || name);
}

function normalizeLabel(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\b(please|your|the|a|an|select|enter|input)\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function setFieldValue(field, value) {
  try {
    if (field.tagName === "SELECT") {
      const normalizedValue = normalizeLabel(value);
      const option = Array.from(field.options).find(
        (item) => normalizeLabel(item.textContent) === normalizedValue
      );

      if (!option) {
        return false;
      }

      field.value = option.value;
      dispatchFormEvents(field);
      return true;
    }

    const prototype =
      field.tagName === "TEXTAREA"
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype;

    const descriptor = Object.getOwnPropertyDescriptor(prototype, "value");

    if (!descriptor?.set) {
      return false;
    }

    descriptor.set.call(field, value);
    dispatchFormEvents(field);
    return true;
  } catch {
    return false;
  }
}

function dispatchFormEvents(field) {
  field.dispatchEvent(new Event("input", { bubbles: true }));
  field.dispatchEvent(new Event("change", { bubbles: true }));
}

async function learnFromField(field) {
  if (!field || !field.tagName) {
    return;
  }

  if (!["INPUT", "TEXTAREA", "SELECT"].includes(field.tagName)) {
    return;
  }

  if (field.type === "password" || field.type === "file") {
    return;
  }

  const label = getFieldLabel(field);

  if (!label || SENSITIVE_LABELS.test(label)) {
    return;
  }

  let value = "";

  if (field.type === "checkbox" || field.type === "radio") {
    value = field.checked
      ? field.labels?.[0]?.innerText || field.value
      : "";
  } else if (field.tagName === "SELECT") {
    value = field.selectedOptions[0]?.textContent || "";
  } else {
    value = field.value || "";
  }

  if (!value || value.length > 300) {
    return;
  }

  const storage = await chrome.storage.local.get(["profile", "memory"]);
  const profile = storage.profile || {};
  const memory = storage.memory || {};

  const profileValues = new Set(
    Object.values(profile).map((item) => String(item))
  );

  if (profileValues.has(value)) {
    return;
  }

  if (/^(yes|no|true|false)$/i.test(value)) {
    return;
  }

  memory[label] = value;

  await chrome.storage.local.set({ memory });
}

function getVisibleText(element) {
  if (!element) {
    return "";
  }

  return (element.innerText || element.textContent || "")
    .replace(/\s+/g, " ")
    .trim();
}
