/**
 * Chicken Farm Drive File Manager
 * Google Apps Script backend for a GitHub Pages frontend.
 *
 * SETUP:
 * 1. Set DRIVE_FOLDER_ID and ADMIN_PIN in Script Properties.
 * 2. Run setup() once and authorize.
 * 3. Deploy as Web app: Execute as Me; access Anyone.
 *
 * NOTE: Public files are shared as "Anyone with the link".
 * Do not upload private documents to the public gallery.
 */

const CONFIG = {
  FOLDER_PROPERTY: 'DRIVE_FOLDER_ID',
  PIN_PROPERTY: 'ADMIN_PIN',
  TOKEN_PREFIX: 'SESSION_',
  SESSION_SECONDS: 21600,
  MAX_FILE_BYTES: 8 * 1024 * 1024,
  ALLOWED_MIME_PREFIXES: ['image/', 'video/'],
  ALLOWED_MIME_TYPES: [
    'application/pdf',
    'text/plain',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ]
};

function setup() {
  const props = PropertiesService.getScriptProperties();
  const folderId = props.getProperty(CONFIG.FOLDER_PROPERTY);
  const pin = props.getProperty(CONFIG.PIN_PROPERTY);

  if (!folderId || !pin) {
    throw new Error(
      'First set Script Properties: DRIVE_FOLDER_ID and ADMIN_PIN.'
    );
  }
  DriveApp.getFolderById(folderId).getName();
  return 'Setup successful. Drive folder access confirmed.';
}

function doGet(e) {
  const action = String((e.parameter && e.parameter.action) || 'list');
  if (action !== 'list') return jsonp_(e, { ok: false, error: 'Unknown action' });

  const isAdmin = validToken_(String(e.parameter.token || ''));
  const files = listFiles_(isAdmin);
  return jsonp_(e, { ok: true, files: files });
}

function doPost(e) {
  try {
    const p = (e && e.parameter) || {};
    const action = String(p.action || '');
    let result;

    if (action === 'login') {
      result = login_(String(p.pin || ''));
    } else if (action === 'upload') {
      if (!validToken_(String(p.token || ''))) throw new Error('Admin session expired. Login again.');
      result = upload_(p);
    } else if (action === 'delete') {
      if (!validToken_(String(p.token || ''))) throw new Error('Admin session expired. Login again.');
      result = deleteFile_(String(p.fileId || ''));
    } else if (action === 'visibility') {
      if (!validToken_(String(p.token || ''))) throw new Error('Admin session expired. Login again.');
      result = setVisibility_(String(p.fileId || ''), String(p.visibility || 'private'));
    } else if (action === 'logout') {
      CacheService.getScriptCache().remove(CONFIG.TOKEN_PREFIX + String(p.token || ''));
      result = { ok: true, message: 'Logged out' };
    } else {
      throw new Error('Unknown action');
    }
    return postMessagePage_(result);
  } catch (err) {
    return postMessagePage_({ ok: false, error: String(err.message || err) });
  }
}

function login_(pin) {
  const savedPin = PropertiesService.getScriptProperties().getProperty(CONFIG.PIN_PROPERTY);
  if (!savedPin || pin !== savedPin) throw new Error('Incorrect admin PIN');

  const token = Utilities.getUuid() + Utilities.getUuid();
  CacheService.getScriptCache().put(CONFIG.TOKEN_PREFIX + token, '1', CONFIG.SESSION_SECONDS);
  return { ok: true, token: token, expiresIn: CONFIG.SESSION_SECONDS };
}

function upload_(p) {
  const name = safeName_(String(p.name || 'upload'));
  const mime = String(p.mimeType || 'application/octet-stream');
  const data = String(p.data || '');
  const category = safeCategory_(String(p.category || 'Other'));
  const visibility = String(p.visibility || 'public') === 'public' ? 'public' : 'private';

  if (!data) throw new Error('No file data received');
  if (!isAllowedMime_(mime)) throw new Error('This file type is not allowed');
  const bytes = Utilities.base64Decode(data);
  if (bytes.length > CONFIG.MAX_FILE_BYTES) {
    throw new Error('Maximum file size is 8 MB per upload');
  }

  const blob = Utilities.newBlob(bytes, mime, name);
  const folder = DriveApp.getFolderById(getFolderId_());
  const file = folder.createFile(blob);
  file.setDescription(JSON.stringify({
    category: category,
    visibility: visibility,
    uploadedAt: new Date().toISOString(),
    app: 'Chicken Farm File Manager'
  }));

  if (visibility === 'public') {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  }

  return {
    ok: true,
    message: 'Upload complete',
    file: {
      id: file.getId(),
      name: file.getName(),
      mimeType: mime,
      category: category,
      visibility: visibility,
      url: file.getUrl()
    }
  };
}

function listFiles_(includePrivate) {
  const folder = DriveApp.getFolderById(getFolderId_());
  const iterator = folder.getFiles();
  const files = [];

  while (iterator.hasNext()) {
    const file = iterator.next();
    let meta = {};
    try { meta = JSON.parse(file.getDescription() || '{}'); } catch (_) {}

    const visibility = meta.visibility || 'private';
    if (!includePrivate && visibility !== 'public') continue;

    // Do not expose private file metadata to visitors.
    files.push({
      id: file.getId(),
      name: file.getName(),
      mimeType: file.getMimeType(),
      size: file.getSize(),
      category: meta.category || 'Other',
      visibility: visibility,
      created: file.getDateCreated().toISOString(),
      viewUrl: visibility === 'public'
        ? 'https://drive.google.com/uc?export=view&id=' + encodeURIComponent(file.getId())
        : '',
      downloadUrl: visibility === 'public'
        ? 'https://drive.google.com/uc?export=download&id=' + encodeURIComponent(file.getId())
        : ''
    });
  }

  files.sort(function(a, b) { return b.created.localeCompare(a.created); });
  return files;
}

function deleteFile_(fileId) {
  if (!/^[a-zA-Z0-9_-]{10,}$/.test(fileId)) throw new Error('Invalid file ID');
  const file = DriveApp.getFileById(fileId);
  if (!file) throw new Error('File not found');
  file.setTrashed(true);
  return { ok: true, message: 'File moved to Drive trash' };
}

function setVisibility_(fileId, visibility) {
  if (!/^[a-zA-Z0-9_-]{10,}$/.test(fileId)) throw new Error('Invalid file ID');
  const file = DriveApp.getFileById(fileId);
  const meta = parseDescription_(file.getDescription());
  meta.visibility = visibility === 'public' ? 'public' : 'private';
  file.setDescription(JSON.stringify(meta));

  if (meta.visibility === 'public') {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } else {
    // Removing public link access; file remains owned by your Google account.
    file.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
  }
  return { ok: true, message: 'Visibility updated' };
}

function parseDescription_(value) {
  try { return JSON.parse(value || '{}'); } catch (_) { return {}; }
}

function validToken_(token) {
  if (!token) return false;
  return CacheService.getScriptCache().get(CONFIG.TOKEN_PREFIX + token) === '1';
}

function getFolderId_() {
  const id = PropertiesService.getScriptProperties().getProperty(CONFIG.FOLDER_PROPERTY);
  if (!id) throw new Error('DRIVE_FOLDER_ID is not configured');
  return id;
}

function isAllowedMime_(mime) {
  if (CONFIG.ALLOWED_MIME_PREFIXES.some(function(prefix) { return mime.indexOf(prefix) === 0; })) return true;
  return CONFIG.ALLOWED_MIME_TYPES.indexOf(mime) !== -1;
}

function safeName_(name) {
  return name.replace(/[\\\/:*?"<>|#%{}~&]/g, '_').slice(0, 180) || 'upload';
}

function safeCategory_(category) {
  const allowed = ['Photos', 'Videos', 'Documents', 'Farm Records', 'Other'];
  return allowed.indexOf(category) >= 0 ? category : 'Other';
}

function jsonp_(e, payload) {
  const callback = String((e.parameter && e.parameter.callback) || '');
  const body = JSON.stringify(payload);
  if (callback && /^[a-zA-Z_$][0-9a-zA-Z_$\.]*$/.test(callback)) {
    return ContentService.createTextOutput(callback + '(' + body + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(body).setMimeType(ContentService.MimeType.JSON);
}

/**
 * POST response is returned as a tiny HTML page inside a hidden iframe.
 * It posts the result back to the GitHub page; no cross-origin fetch needed.
 */
function postMessagePage_(payload) {
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const html = '<!doctype html><html><body><script>' +
    'parent.postMessage({channel:"chicken-farm-drive",payload:' + safeJson + '},"*");' +
    '</script></body></html>';
  return HtmlService.createHtmlOutput(html)
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}
