'use strict';
/*
 * JARVIS – Chromium/Electron hardening for a session.
 *  - Only the microphone may ever be granted, only audio, only from the app itself,
 *    and only while the user has switched the mic on (button). Camera/screen/USB/etc. are refused.
 *  - The UI may not load anything from the internet (all network goes through the main-process guard).
 *  - No downloads, no spell-check service, no navigation, no pop-ups.
 */

const APP_ORIGIN = 'app://jarvis';

const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "media-src 'self' blob:",
  "connect-src 'self'",
  "worker-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
  "object-src 'none'",
].join('; ');

function isAppUrl(url) {
  return typeof url === 'string' && (url === APP_ORIGIN || url.startsWith(APP_ORIGIN + '/'));
}

function hardenSession(ses, { isMicArmed, allowData = false, onBlocked } = {}) {
  ses.setPermissionRequestHandler((wc, permission, callback, details = {}) => {
    if (permission === 'media') {
      const types = details.mediaTypes || [];
      const audioOnly = types.length > 0 && types.every((t) => t === 'audio');
      const ok = audioOnly && !!(isMicArmed && isMicArmed()) && isAppUrl(details.requestingUrl || (wc && wc.getURL && wc.getURL()));
      if (!ok && onBlocked) onBlocked({ kind: 'permission', permission, types });
      return callback(ok);
    }
    if (permission === 'fullscreen' || permission === 'clipboard-sanitized-write') return callback(true); // copy button (write only, never read)
    if (onBlocked) onBlocked({ kind: 'permission', permission });
    return callback(false);
  });

  ses.setPermissionCheckHandler((wc, permission, requestingOrigin, details = {}) => {
    if (permission === 'media') return details.mediaType === 'audio' && !!(isMicArmed && isMicArmed());
    if (permission === 'fullscreen' || permission === 'clipboard-sanitized-write') return true;
    return false;
  });

  if (typeof ses.setDevicePermissionHandler === 'function') ses.setDevicePermissionHandler(() => false);
  if (typeof ses.setDisplayMediaRequestHandler === 'function') {
    ses.setDisplayMediaRequestHandler((request, callback) => {
      if (onBlocked) onBlocked({ kind: 'permission', permission: 'screen-capture' });
      callback({});
    });
  }
  if (typeof ses.setSpellCheckerEnabled === 'function') ses.setSpellCheckerEnabled(false);
  ses.on('will-download', (event) => event.preventDefault());

  ses.webRequest.onBeforeRequest((details, callback) => {
    const u = details.url;
    if (isAppUrl(u) || u.startsWith('blob:app://jarvis') || u.startsWith('devtools://') || (allowData && u.startsWith('data:'))) return callback({});
    if (onBlocked) onBlocked({ kind: 'request', url: u.slice(0, 120) });
    return callback({ cancel: true });
  });
}

function hardenWebContents(contents) {
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
  contents.on('will-navigate', (e, url) => { if (!isAppUrl(url) || contents.getURL() !== url) e.preventDefault(); });
  contents.on('will-redirect', (e) => e.preventDefault());
  contents.on('will-attach-webview', (e) => e.preventDefault());
}

module.exports = { hardenSession, hardenWebContents, CSP, APP_ORIGIN, isAppUrl };
