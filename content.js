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

const ICONS = {
  briefcase:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>',
  star:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
  close:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
  check:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
  checkCircle:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',
  heart:
    '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>'
};

function showConfirmationPopup(application, source = "form-submit") {
  removeExistingPopup();

  const host = document.createElement("div");
  host.id = "job-tracker-extension-host";

  const root = host.attachShadow({ mode: "open" });

  const options = (list, selected) =>
    list
      .map(
        (o) =>
          `<option value="${escapeHtml(o)}" ${
            o === selected ? "selected" : ""
          }>${escapeHtml(o)}</option>`
      )
      .join("");

  const sourceLabel =
    {
      "form-submit": "Application submitted",
      manual: "Added manually"
    }[source] || "Application detected";

  root.innerHTML = `
    <style>
      :host {
        all: initial;
        --bg: #f7f5ee;
        --surface: #ffffff;
        --surface-2: #fbfaf5;
        --border: #e8e4d6;
        --border-strong: #d8d2bf;
        --ink: #1f1d16;
        --muted: #7a766a;
        --accent: #5f7131;
        --accent-hover: #4e5e28;
        --accent-soft: #f1f3e6;
        --accent-ink: #3b4719;
        --radius-sm: 8px;
        --radius-lg: 18px;
        --font: "Inter", system-ui, -apple-system, sans-serif;
      }

      * { box-sizing: border-box; }

      .overlay {
        position: fixed;
        inset: 0;
        z-index: 2147483647;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 16px;
        background: rgba(31, 29, 22, 0.5);
        backdrop-filter: blur(4px);
        font-family: var(--font);
        animation: fade 0.18s ease-out;
      }

      .card {
        display: flex;
        flex-direction: column;
        width: min(560px, 100%);
        max-height: 90vh;
        background: var(--surface);
        color: var(--ink);
        border: 1px solid var(--border);
        border-radius: var(--radius-lg);
        box-shadow: 0 24px 60px rgba(31, 29, 22, 0.28);
        overflow: hidden;
        animation: rise 0.22s ease-out;
      }

      .header {
        position: relative;
        display: flex;
        align-items: center;
        gap: 14px;
        padding: 18px 22px;
        background: linear-gradient(135deg, #5f7131, #3f4c1d);
        color: #fff;
      }

      .header img {
        width: 38px;
        height: 38px;
        border-radius: 10px;
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25);
      }

      .header h2 {
        margin: 0;
        font-size: 16px;
        font-weight: 650;
        letter-spacing: -0.01em;
      }

      .header p {
        margin: 2px 0 0;
        font-size: 12px;
        opacity: 0.82;
      }

      .close {
        position: absolute;
        top: 14px;
        right: 14px;
        display: grid;
        place-items: center;
        width: 30px;
        height: 30px;
        padding: 0;
        border: 0;
        border-radius: 8px;
        background: rgba(255, 255, 255, 0.14);
        color: #fff;
        cursor: pointer;
        transition: background 0.15s ease;
      }

      .close:hover { background: rgba(255, 255, 255, 0.26); }
      .close svg { width: 16px; height: 16px; }

      .body {
        flex: 1;
        padding: 20px 22px 8px;
        overflow-y: auto;
        background: var(--surface);
      }

      .grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 14px 12px;
      }

      .full { grid-column: 1 / -1; }

      label.lbl {
        display: block;
        margin-bottom: 5px;
        font-size: 10.5px;
        font-weight: 650;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: var(--muted);
      }

      input[type="text"],
      input[type="date"],
      select,
      textarea {
        width: 100%;
        padding: 9px 11px;
        border: 1px solid var(--border-strong);
        border-radius: var(--radius-sm);
        background: var(--surface);
        color: var(--ink);
        font-family: var(--font);
        font-size: 13px;
        transition: border-color 0.15s ease, box-shadow 0.15s ease;
      }

      input:focus,
      select:focus,
      textarea:focus {
        outline: none;
        border-color: var(--accent);
        box-shadow: 0 0 0 3px rgba(95, 113, 49, 0.16);
      }

      textarea { min-height: 72px; resize: vertical; }

      .star-toggle {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 11px 13px;
        border: 1px solid var(--border-strong);
        border-radius: var(--radius-sm);
        background: var(--surface-2);
        color: var(--muted);
        cursor: pointer;
        transition: all 0.15s ease;
        user-select: none;
      }

      .star-toggle svg { width: 18px; height: 18px; }
      .star-toggle input { display: none; }
      .star-toggle span { font-size: 13px; font-weight: 550; }

      .star-toggle:has(input:checked) {
        border-color: #c9b458;
        background: #faf5dc;
        color: #7a5f0c;
      }

      .star-toggle:has(input:checked) svg { fill: #d4b53a; stroke: #a8891a; }

      .footer {
        display: flex;
        justify-content: flex-end;
        gap: 8px;
        padding: 14px 22px;
        border-top: 1px solid var(--border);
        background: var(--surface-2);
      }

      .btn {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        padding: 9px 16px;
        border: 1px solid transparent;
        border-radius: var(--radius-sm);
        font-family: var(--font);
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
        transition: background 0.15s ease;
      }

      .btn svg { width: 15px; height: 15px; }
      .btn-ghost { background: var(--surface); border-color: var(--border-strong); color: var(--ink); }
      .btn-ghost:hover { background: var(--bg); }
      .btn-primary { background: var(--accent); color: #fff; }
      .btn-primary:hover { background: var(--accent-hover); }

      .credit {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        padding: 9px 0 11px;
        background: var(--surface-2);
        color: var(--muted);
        font-size: 11px;
        opacity: 0.75;
      }

      .credit svg { width: 11px; height: 11px; color: var(--accent); }
      .credit a { color: inherit; font-weight: 600; text-decoration: none; }
      .credit a:hover { color: var(--accent); text-decoration: underline; }

      @keyframes fade { from { opacity: 0; } to { opacity: 1; } }
      @keyframes rise {
        from { opacity: 0; transform: translateY(10px) scale(0.985); }
        to { opacity: 1; transform: none; }
      }

      @media (max-width: 520px) {
        .grid { grid-template-columns: 1fr; }
      }
    </style>

    <div class="overlay">
      <div class="card" role="dialog" aria-label="Track this application">
        <div class="header">
          <img src="${chrome.runtime.getURL("icons/icon48.png")}" alt="" />
          <div>
            <h2>Track this application</h2>
          </div>
          <button class="close" id="close" aria-label="Close">${ICONS.close}</button>
        </div>

        <div class="body">
          <div class="grid">
            <div class="full">
              <label class="lbl">Role</label>
              <input type="text" id="role" value="${escapeHtml(application.role)}" />
            </div>

            <div class="full">
              <label class="lbl">Company</label>
              <input type="text" id="company" value="${escapeHtml(application.company)}" />
            </div>

            <div>
              <label class="lbl">Status</label>
              <select id="status">${options(STATUS_OPTIONS, application.status)}</select>
            </div>

            <div>
              <label class="lbl">Job type</label>
              <select id="jobType">${options(JOB_TYPE_OPTIONS, application.jobType)}</select>
            </div>

            <div>
              <label class="lbl">Work mode</label>
              <select id="workMode">${options(WORK_MODE_OPTIONS, application.workMode)}</select>
            </div>

            <div>
              <label class="lbl">Application date</label>
              <input type="date" id="date" value="${escapeHtml(application.date)}" />
            </div>

            <div class="full">
              <label class="lbl">Location</label>
              <input type="text" id="location" value="${escapeHtml(application.location)}" />
            </div>

            <div class="full">
              <label class="lbl">Applied through</label>
              <input type="text" id="through" value="${escapeHtml(application.through)}" />
            </div>

            <div class="full">
              <label class="lbl">Job posting link</label>
              <input type="text" id="link" value="${escapeHtml(application.link)}" />
            </div>

            <div class="full">
              <label class="lbl">Contact person and details</label>
              <input type="text" id="contact" value="${escapeHtml(application.contact)}" />
            </div>

            <div class="full">
              <label class="lbl">Notes</label>
              <textarea id="notes">${escapeHtml(application.notes)}</textarea>
            </div>

            <label class="star-toggle full">
              <input type="checkbox" id="star" />
              ${ICONS.star}
              <span>Great company</span>
            </label>
          </div>
        </div>

        <div class="footer">
          <button class="btn btn-ghost" id="dismiss">Dismiss</button>
          <button class="btn btn-primary" id="save">${ICONS.check}Save and track</button>
        </div>

        <div class="credit">
          Made with ${ICONS.heart} by
          <a href="https://nehuls.space/" target="_blank" rel="noopener noreferrer">nehul</a>
        </div>
      </div>
    </div>
  `;

  const dismiss = () => host.remove();

  root.getElementById("dismiss").addEventListener("click", dismiss);
  root.getElementById("close").addEventListener("click", dismiss);

  root.querySelector(".overlay").addEventListener("mousedown", (event) => {
    if (event.target.classList.contains("overlay")) {
      dismiss();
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

    showToast(
      response?.ok
        ? response.notion?.message || "Application saved."
        : `Could not save: ${response?.error || "unknown error"}`,
      response?.ok ? "success" : "error"
    );
  });

  document.documentElement.appendChild(host);
}

function showToast(message, type = "success") {
  const host = document.createElement("div");
  const root = host.attachShadow({ mode: "open" });

  const color = type === "success" ? "#5f7131" : "#b91c1c";

  root.innerHTML = `
    <style>
      :host { all: initial; }

      .toast {
        position: fixed;
        right: 22px;
        bottom: 22px;
        z-index: 2147483647;
        display: flex;
        align-items: center;
        gap: 10px;
        max-width: 380px;
        padding: 12px 16px;
        background: #ffffff;
        color: #1f1d16;
        border: 1px solid #e8e4d6;
        border-left: 3px solid ${color};
        border-radius: 12px;
        box-shadow: 0 12px 32px rgba(31, 29, 22, 0.18);
        font: 13px/1.4 "Inter", system-ui, sans-serif;
        animation: enter 0.2s ease-out;
      }

      .toast svg { flex: none; width: 18px; height: 18px; color: ${color}; }

      @keyframes enter {
        from { opacity: 0; transform: translateY(8px); }
        to { opacity: 1; transform: none; }
      }
    </style>

    <div class="toast">
      ${type === "success" ? ICONS.checkCircle : ICONS.close}
      <span>${escapeHtml(message)}</span>
    </div>
  `;

  document.documentElement.appendChild(host);
  setTimeout(() => host.remove(), 5000);
}

function removeExistingPopup() {
  document.getElementById("job-tracker-extension-host")?.remove();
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
  const storage = await chrome.storage.local.get([
    "profile",
    "memory",
    "customFields"
  ]);

  const context = {
    profile: storage.profile || {},
    memory: storage.memory || {},
    customFields: storage.customFields || []
  };

  const fields = document.querySelectorAll(
    "input:not([type='file']):not([type='hidden']):not([type='password']), textarea, select"
  );

  let filled = 0;

  for (const field of fields) {
    const label = getFieldLabel(field);

    if (!label) {
      continue;
    }

    const value = findAnswer(label, context);

    if (!value) {
      continue;
    }

    if (field.type === "checkbox" || field.type === "radio") {
      const optionLabel = normalizeLabel(
        field.value || field.labels?.[0]?.innerText || ""
      );

      if (optionLabel === normalizeLabel(value) && !field.checked) {
        field.click();
        filled += 1;
      }

      continue;
    }

    if (field.value) {
      continue;
    }

    if (setFieldValue(field, value)) {
      filled += 1;
    }
  }

  return { ok: true, filled };
}

// Priority: your custom fields, then built-in profile, then learned answers.
function findAnswer(label, context) {
  const paddedLabel = ` ${label} `;

  for (const custom of context.customFields) {
    if (!custom.value) {
      continue;
    }

    const keywords = String(custom.keywords || "")
      .split(",")
      .map((item) => normalizeKey(item))
      .filter(Boolean);

    if (keywords.some((keyword) => paddedLabel.includes(` ${keyword} `))) {
      return custom.value;
    }
  }

  for (const builtIn of BUILT_IN_FIELDS) {
    const value = context.profile[builtIn.key];

    if (value && builtIn.match.test(label)) {
      return value;
    }
  }

  return context.memory[label] || "";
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

  const storage = await chrome.storage.local.get([
    "profile",
    "memory",
    "customFields"
  ]);

  const profile = storage.profile || {};
  const memory = storage.memory || {};
  const customFields = storage.customFields || [];

  const profileValues = new Set([
    ...Object.values(profile).map((item) => String(item)),
    ...customFields.map((item) => String(item.value || ""))
  ]);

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
