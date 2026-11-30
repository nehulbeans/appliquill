# Job Tracker & Autofill

A Chrome extension that helps you:

- Detect likely job-application form submissions
- Show a confirmation popup before tracking an application
- Save applications locally
- Sync applications to a Notion database
- Autofill repeated profile fields
- Remember answers to repeatable questions
- Export and import a JSON backup

## Install

1. Open `chrome://extensions`
2. Enable **Developer mode**
3. Click **Load unpacked**
4. Select this `job-tracker-extension` folder
5. Open the extension popup and click **Open settings**

## Notion setup

1. Create an internal Notion integration at:
   https://www.notion.so/my-integrations

2. Copy the integration token. It starts with `secret_`.

3. Open your Notion job-applications database.

4. Click the `...` menu in the top-right corner.

5. Choose **Connections** and connect your integration.

6. Copy the database ID from the database URL.

7. In the extension settings, paste:
   - Notion integration token
   - Notion database ID

8. Click **Test Notion connection**.

## Required Notion properties

Create these properties in your Notion database:

| Property | Notion type |
|---|---|
| Role | Title |
| Company | Rich text |
| Status | Select |
| Job Type | Select |
| Location | Rich text |
| Work Mode | Select |
| Applied Date | Date |
| Applied Through | Rich text |
| Link | URL |
| Notes | Rich text |
| Contact | Rich text |
| Star | Checkbox |

Add these options to **Status**:

- Applied
- Interview Pending
- In Progress
- Withdrawn
- Rejected After Interview
- Rejected
- Offer Received
- No Response

Add these options to **Job Type**:

- Internship
- Full time
- Fellowship
- Contract

Add these options to **Work Mode**:

- Fully Remote
- Hybrid
- On-site
- Remote Friendly

## How tracking works

When you submit a form that looks like a job application, the extension opens
a confirmation popup. You can edit every detected field before saving.

The extension saves the application locally first, then attempts to create a
Notion page. If Notion fails, the application remains saved locally and will
be retried the next time another application is saved.

## Autofill

Open a job application page and click **Autofill this page** in the extension
popup.

The extension uses:

1. Previously learned answers
2. Your saved profile fields

It matches fields using labels, placeholders, names, and ARIA labels.

## Privacy

- The extension stores data in `chrome.storage.local`.
- The Notion token is never included in exported backups.
- Password, SSN, and credit-card fields are never learned.
- You can inspect and delete learned answers in Settings.

## Backup

Use **Export backup** in Settings to download a JSON backup containing:

- Applications
- Profile
- Learned answers
- Notion database ID
- Pending Notion sync queue

Use **Import backup** to restore it later.

## Current limitations

- Some sites submit applications through JavaScript without a normal form
  submission event.
- File uploads are not automatically filled yet.
- Field matching is basic and may miss unusual form structures.
- Notion property names must exactly match the names listed above.
