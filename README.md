# Appliquill

#### Job Tracker & Autofill

A Chrome extension that **tracks your job applications automatically** and **autofills application forms** using your saved profile and answers you've given before. Everything is stored in your browser. Applications sync two ways with a Notion database you own.

> Made by [Nehul](https://nehuls.space). Free, open source, no accounts, no servers, no tracking.

---

## Contents

1. [What it does](#what-it-does)
2. [Install](#install)
3. [Set up Notion](#set-up-notion)
4. [First-time configuration](#first-time-configuration)
5. [Using the extension](#using-the-extension)
6. [How detection works](#how-detection-works)
7. [How autofill works](#how-autofill-works)
8. [Notion sync behaviour](#notion-sync-behaviour)
9. [Backup and restore](#backup-and-restore)
10. [Privacy and data](#privacy-and-data)
11. [Permissions explained](#permissions-explained)
12. [Known limitations](#known-limitations)
13. [Troubleshooting](#troubleshooting)
14. [Updating](#updating)
15. [Project structure](#project-structure)

---

## What it does

### Application tracking
- Detects when you submit a real job application form and shows a confirmation popup.
- Pre-fills what it can: role, company, job type, location, work mode, date, source and link.
- You review and edit everything before it is saved. Nothing is tracked without your confirmation.
- Saves locally first, then creates a page in your Notion database.
- A **Track page** button lets you add an application manually on sites where detection doesn't fire.

### Fields tracked

| Field | Details |
|---|---|
| Role | Job title |
| Company | Employer |
| Status | Applied, Interview Pending, In Progress, Withdrawn, Rejected After Interview, Rejected, Offer Received, No Response |
| Job type | Internship, Full time, Fellowship, Contract |
| Location | Company or posting location |
| Work mode | Fully Remote, Hybrid, On-site, Remote Friendly |
| Application date | Defaults to today |
| Applied through | Job board, ATS or company website |
| Job posting link | URL of the page |
| Notes | Editable any time |
| Contact | Person and details |
| Star | Mark great companies |

### Autofill
- Fills forms from your saved profile: personal details, address, experience, education and links.
- Supports your own custom fields, such as passport number or a second address.
- Remembers answers to repeatable questions and reuses them on other forms.
- Only fills empty fields, and never touches password fields.

### Dashboard
- A table of all applications with search, status and job-type filters and summary counts.
- Edit or delete any application. Changes sync to Notion.

### Backup
- Export and import your applications, profile, custom fields and learned answers as JSON.

---

## Install

The extension isn't on the Chrome Web Store, so you load it as an unpacked extension. This is free and works in Chrome, Edge, Brave and other Chromium browsers.

1. Download `appliquill.zip` from the [latest release](https://github.com/nehulbeans/appliquill/releases/latest).
2. **Unzip it** and keep the folder somewhere permanent. If you delete or move the folder, the extension stops working.
3. Open `chrome://extensions`.
4. Turn on **Developer mode** (top-right).
5. Click **Load unpacked** and select the unzipped folder, the one containing `manifest.json`.
6. Click the puzzle-piece icon in the toolbar and **pin** Appliquill.

> **About the "developer mode extensions" warning.** Chrome sometimes shows a prompt on startup about extensions running in developer mode. That is normal for any unpacked extension, and you can dismiss it. The code is open for you to read before you load it.

### Install from source

```bash
git clone https://github.com/nehulbeans/appliquill.git
```

Then follow steps 3 to 6 above, choosing the cloned folder.

---

## Set up Notion

Notion sync is optional but recommended. Without it the extension still works, but your data lives only in this browser.

### 1. Create an integration

1. Go to [notion.so/my-integrations](https://www.notion.so/my-integrations).
2. Click **New integration** and choose **Internal**.
3. Name it, for example "Appliquill".
4. Under **Capabilities**, enable **Read content**, **Update content** and **Insert content**.
5. Copy the **Internal Integration Secret**. You'll paste it into the extension.

### 2. Create the database

Create a **full-page database** or an inline table in Notion with these properties. **Names and types must match exactly.**

| Property | Type |
|---|---|
| Role | Title |
| Company | Text |
| Status | Select |
| Job Type | Select |
| Location | Text |
| Work Mode | Select |
| Applied Date | Date |
| Applied Through | Text |
| Link | URL |
| Notes | Text |
| Contact | Text |
| Star | Checkbox |

Add these options to the **Select** properties. Capitalisation matters.

- **Status:** Applied, Interview Pending, In Progress, Withdrawn, Rejected After Interview, Rejected, Offer Received, No Response
- **Job Type:** Internship, Full time, Fellowship, Contract
- **Work Mode:** Fully Remote, Hybrid, On-site, Remote Friendly

### 3. Connect the integration to the database

1. Open the database in Notion.
2. Click the `...` menu at the top-right, then **Connections**.
3. Add your integration.

If you skip this step, Notion returns a 404 `object_not_found` error even when the ID is correct.

### 4. Get the data source ID

Notion separates a *database* from its underlying *data source*. The API queries the data source.

1. In the database, open the `...` menu and choose **Manage data sources**.
2. Copy the **Data source ID**.

The extension also accepts a plain database ID and tries to resolve its data source automatically. The data source ID is the most reliable choice.

---

## First-time configuration

1. Click the extension icon, then **Settings**.
2. Paste the **Integration token** and **Data source ID**.
3. Click **Test connection**. You should see a success message.
4. Optionally click **Run full diagnostic**. It creates, updates and trashes a temporary test row to verify every permission.
5. Fill in your **Profile**: personal details, address, professional details, education and links.
6. Add any **Custom autofill fields** you need.
7. Open the **Dashboard** and click **Sync Notion** to pull in any existing rows.

Settings save automatically as you edit.

---

## Using the extension

### Tracking an application

1. Open a job posting and fill in the application. Autofill can do most of it.
2. Submit the form.
3. A popup appears with the detected details. Edit anything that is wrong.
4. Click **Save and track**. A toast confirms it was saved locally and in Notion.

If the popup doesn't appear, because the site uses a multi-step flow or no real form, click the extension icon and choose **Track page**.

### Autofill

- **Automatic:** on pages recognised as applications, empty fields are filled shortly after the page loads.
- **Manual:** click the extension icon, then **Autofill page**.

### Dashboard

Open it from the popup or Settings. Use it to search, filter, edit or delete applications and update statuses as your applications progress. Edits sync to Notion.

---

## How detection works

The popup is designed to stay quiet unless the page is clearly a job application. It appears only when **all** of these are true:

1. The site is **not on the blocklist**. This covers ChatGPT, Claude, Gemini, Gmail, Google Docs and Drive, Notion, GitHub, major social sites and similar.
2. The site is a **known applicant-tracking system**, such as Greenhouse, Lever, Ashby, Workday, Workable, SmartRecruiters, iCIMS, Jobvite, BambooHR and others, **or** the URL *path* contains a segment like `/apply`, `/careers` or `/jobs`. Query strings are ignored.
3. A real HTML `<form>` is submitted.
4. The form contains a **resume or CV file upload**, an **email field** and a **name or phone field**.

A 10-second cooldown prevents duplicate popups. After a qualifying submit, the extension also watches for success text such as "application submitted" for up to 30 seconds.

This is deliberately conservative, so it may miss unusual flows. The **Track page** button covers those.

---

## How autofill works

Each form field is matched by its label, ARIA label, placeholder or name. When several sources have an answer, the order is:

1. **Custom fields**, which you define.
2. **Built-in profile fields**.
3. **Learned answers**, remembered from earlier forms.

### Built-in profile fields

- **Personal:** first name, last name, full name, email, phone
- **Address:** street address, city, state or province, postal code, country, current location
- **Professional:** current company, job title, years of experience, notice period, current and expected salary, work authorisation, skills, summary
- **Education:** college, degree, major, graduation year, GPA
- **Links:** LinkedIn, GitHub, portfolio

### Custom fields

Use these for anything not covered, such as a passport number.

1. In Settings, click **Add custom field**.
2. **Name:** a label for yourself.
3. **Match form labels containing:** comma-separated keywords, for example `passport number, passport no`.
4. **Value:** what to fill in.

Keywords match whole words in the form's label.

### Learned answers

- When you fill a field on a recognised application page, the extension remembers your answer for that question.
- Next time a form asks the same question, it fills it for you.
- You can edit or delete any learned answer in **Settings, then Learned answers**.
- Password, OTP, SSN, card number and CVV fields are never learned.
- Answers longer than 300 characters and bare yes/no values are skipped.
- Values already in your profile or custom fields are not duplicated.

---

## Notion sync behaviour

Your local data and Notion stay in sync in both directions.

| Action | Result |
|---|---|
| Save a new application | Saved locally, then created in Notion |
| Edit in the dashboard | Updated locally, then updated in Notion |
| Delete in the dashboard | Removed locally, then moved to Notion's trash |
| Edit or add a row in Notion | Pulled in on the next sync |
| Trash a row in Notion | Removed locally on the next sync |
| Reinstall the extension | Click **Sync Notion** to restore everything from Notion |

Sync runs when the browser starts, when the extension is installed, when you open the dashboard and when you click **Sync Notion**.

**Conflicts use last-write-wins:** the version with the newer edit time is kept. If you edit the same row in two places at once, the newer edit wins.

---

## Backup and restore

- **Export backup** downloads a JSON file with your applications, profile, custom fields, learned answers and database ID.
- **Import backup** merges a backup file into your current data.
- **Your Notion token is never included in exports.** Re-enter it after restoring.

> **Always export a backup before removing the extension.** Chrome deletes an extension's local storage when it is uninstalled.

The extension also keeps the last 5 local snapshots in browser storage as a safety net. These are lost when the extension is removed.

---

## Privacy and data

**Short version: your data stays in your browser and goes only to your own Notion workspace.**

### What is stored, and where

All of this is stored locally in `chrome.storage.local` on your device:

- Your profile, custom fields and learned answers
- Your tracked applications
- Your Notion integration token and data source ID
- Up to 5 local snapshots, used for safety

There is no extension server, no account and no analytics.

### What leaves your device

| Destination | What is sent | Why |
|---|---|---|
| `api.notion.com` | Application details you saved, plus your token for authentication | Two-way sync with *your* Notion database |
| `fonts.googleapis.com` and `fonts.gstatic.com` | A standard font request, with no personal data | Loads the Inter font on the Dashboard and Settings pages. Your IP address is visible to Google's font servers, as with any font request. |

Nothing else is sent anywhere. Your profile and learned answers are never sent to Notion or any server. Only application records are synced.

### Page access

The content script runs on web pages so it can detect applications and fill forms. It reads form fields and page text locally in your browser. Page content is **not** transmitted anywhere. It only becomes data you control when you confirm saving an application.

### Notion token security

Your Notion token is stored unencrypted in the browser profile's extension storage, as with most extensions of this kind. Keep these in mind:

- Anyone with access to your unlocked browser profile could read it.
- Give the integration access only to the one job-tracker database, nothing broader.
- If you suspect exposure, regenerate the token in Notion. Settings then needs the new one.

### Sensitive information

- Learned answers can include things you type into forms, such as demographic questions. Review them under **Settings, then Learned answers** and delete anything you don't want reused.
- Password, OTP, SSN and payment fields are skipped.
- Because backups and snapshots contain your profile and learned answers, store exported JSON files carefully.
- `job-tracker-backup-*.json` is excluded in `.gitignore` so backups don't get committed by mistake.

### Your control

- Delete any application, learned answer or custom field at any time.
- Removing the extension deletes all local data.
- Revoke the integration in Notion to cut off sync immediately.

---

## Permissions explained

| Permission | Why it's needed |
|---|---|
| `storage` | Save your profile, answers and applications locally |
| `activeTab` | Let the popup talk to the current tab for autofill and Track page |
| `downloads` | Save the exported backup file |
| Host `https://api.notion.com/*` | Sync with Notion. The service worker makes these calls, avoiding browser CORS limits. |
| Content script on all sites | Detect applications and autofill on pages you visit. Detection stays quiet on non-job sites. |
| `web_accessible_resources` (icon) | Show the extension icon inside the in-page popup |

---

## Known limitations

- **Multi-step and non-form flows** such as LinkedIn Easy Apply and some Workday flows may not trigger automatic detection. Use **Track page**.
- **File uploads** such as your resume are not auto-attached.
- **Radio buttons and checkboxes** are matched on a best-effort basis.
- **Unusual field labels** may need an extra keyword in a custom field.
- **Unpacked extensions don't auto-update.** Download new releases manually.
- **Notion property names are exact.** Renaming a property breaks sync until the code or database is updated.
- Chrome may show a developer-mode warning on startup.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| **Notion 404 `object_not_found`** | The integration isn't connected to the database. Open the database, then `...`, **Connections**, and add it. Also check you copied the data source ID. |
| **"Notion token or data source ID is missing"** | Settings were cleared, for example after reinstalling. Re-enter them. |
| **Sync works but fields are empty or rejected** | Property names, types or select options don't match the table above. Capitalisation matters. |
| **No success message appears** | Reload the extension and refresh the Settings page. |
| **Popup never appears on a job site** | The site may not meet the detection rules. Use **Track page**. |
| **Popup appears on a non-job site** | Report it with the site's address. It can be added to the blocklist. |
| **Changes to the code have no effect** | Reload the extension at `chrome://extensions`, then close and reopen your open tabs. Old tabs keep running the old script. |
| **`Resource::kQuotaBytes quota exceeded`** | Local storage is full of old snapshots. Reload the extension, or remove and reinstall after exporting a backup. |
| **Icon doesn't show** | Check the `icons` paths in `manifest.json` and reload. |
| **Notion token rejected (401)** | The token was copied incorrectly or regenerated. Paste the current one. |

To inspect errors, open `chrome://extensions`, find the extension and click **service worker** to see the background console. Press F12 on the Settings or Dashboard page for those pages' consoles.

---

## Updating

1. Export a backup first.
2. Download the new release and unzip it over your existing folder, or into a new one.
3. At `chrome://extensions`, click the extension's **reload** icon. If you used a new folder, remove the old entry and load the new one. Your data comes back with an import or a Notion sync.
4. Refresh any open tabs.

---

## Project structure

```text
appliquill/
├── manifest.json     # Extension config (Manifest V3)
├── background.js     # Service worker: Notion sync, storage, backup
├── content.js        # Detection, in-page popup, autofill, learning
├── fields.js         # Built-in autofill field definitions
├── popup.html / .js  # Toolbar popup
├── dashboard.html / .js  # Applications table
├── options.html / .js    # Settings: Notion, profile, custom fields, backup
├── styles.css        # Shared design system
├── icons/            # Extension icons
└── README.md
```

### Building a release zip

```bash
cd appliquill
zip -r ../appliquill-v1.0.0.zip . -x ".git/*" ".DS_Store" "*.json.bak" ".gitignore" "website/*"
```

Make sure `manifest.json` is at the root of the zip, not inside a subfolder.

---

## Contributing

Issues and pull requests are welcome. For a detection bug, include the site's address and what you expected to happen.

## Licence

[MIT](LICENSE) © 2026 Nehul
