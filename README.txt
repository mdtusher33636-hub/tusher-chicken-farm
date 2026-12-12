# Chicken Farm Google Drive File Manager

## Files
- `Code.gs`: Google Apps Script backend
- `index.html`: GitHub Pages frontend

## 1) Create a Drive folder
Create a folder in your Google Drive for website uploads. Copy the folder ID from its URL:
`https://drive.google.com/drive/folders/FOLDER_ID_HERE`

## 2) Configure Apps Script
1. Open https://script.google.com and create a new project.
2. Replace the contents of `Code.gs` with the supplied `Code.gs`.
3. Open Project Settings > Script Properties.
4. Add:
   - `DRIVE_FOLDER_ID` = your Drive folder ID
   - `ADMIN_PIN` = a strong private PIN (do not use a short/easy PIN)
5. Save.
6. Select `setup` and Run once. Approve the Google Drive permissions.

## 3) Deploy Apps Script
1. Deploy > New deployment > Web app.
2. Execute as: Me.
3. Who has access: Anyone.
4. Deploy and copy the URL ending in `/exec`.
5. If you edit backend code later, use Deploy > Manage deployments > Edit > New version.

## 4) Publish the website
1. Put `index.html` in your GitHub Pages repository root (or rename it to `files.html` if you want a separate page).
2. Replace `PASTE_YOUR_GOOGLE_APPS_SCRIPT_WEB_APP_URL_HERE` with your `/exec` URL.
3. Commit and push to GitHub.
4. Open your GitHub Pages URL.

## 5) Important security and limits
- Do not put the admin PIN in the HTML or GitHub.
- Admin PIN is stored in Apps Script Script Properties.
- The frontend keeps a short-lived session token in sessionStorage.
- Public uploads are shared as "Anyone with the link" so visitors can view them.
- Private files are only visible in the admin file list.
- This starter version accepts image/video and selected document formats, max 8 MB per file.
- Google Apps Script, Drive storage, bandwidth and daily quotas are limited and can change.
- This is a simple admin-PIN system, not a high-security multi-user identity system. Use a strong PIN and do not upload sensitive files.
- Do not upload malware or files you do not have permission to share.
