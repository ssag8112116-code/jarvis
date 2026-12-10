'use strict';
/*
 * JARVIS – the ONLY place the app reads/writes files.
 * Everything lives inside one dedicated folder (the "workspace").
 * Every path is sanitised and verified to stay inside that folder.
 */
const fs = require('node:fs');
const path = require('node:path');

const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\..*)?$/i;

class PathEscapeError extends Error {
  constructor(p) { super('Path outside the JARVIS workspace was refused'); this.code = 'PATH_ESCAPE'; this.path = p; }
}

function sanitizeFileName(name, fallback = 'file') {
  let s = String(name == null ? '' : name).normalize('NFC');
  s = s.replace(/[\u0000-\u001f\u007f<>:"/\\|?*‪-‮⁦-⁩]/g, ' '); // control, illegal, bidi overrides
  s = s.replace(/\.{2,}/g, '.').replace(/\s+/g, ' ').trim();
  s = s.replace(/^[.\s]+|[.\s]+$/g, '');
  if (!s || WINDOWS_RESERVED.test(s)) s = fallback;
  if (s.length > 120) s = s.slice(0, 120).trim();
  return s;
}

class Workspace {
  constructor(root) {
    this.root = path.resolve(root);
    this.outputs = path.join(this.root, 'outputs');
    fs.mkdirSync(this.outputs, { recursive: true });
  }

  /** Resolve a relative path inside the workspace, or throw. */
  resolveInside(rel) {
    const target = path.resolve(this.root, String(rel).replace(/\\/g, '/'));
    const rootWithSep = this.root.endsWith(path.sep) ? this.root : this.root + path.sep;
    const a = process.platform === 'win32' ? target.toLowerCase() : target;
    const b = process.platform === 'win32' ? rootWithSep.toLowerCase() : rootWithSep;
    if (a !== b.slice(0, -1) && !a.startsWith(b)) throw new PathEscapeError(target);
    // Refuse symlinks/junctions that point outside (checks every existing ancestor).
    let cur = target;
    while (cur.length >= this.root.length) {
      if (fs.existsSync(cur)) {
        const real = fs.realpathSync.native(cur);
        const r = process.platform === 'win32' ? real.toLowerCase() : real;
        const rootReal = fs.realpathSync.native(this.root);
        const rr = process.platform === 'win32' ? rootReal.toLowerCase() : rootReal;
        if (r !== rr && !r.startsWith(rr + path.sep)) throw new PathEscapeError(real);
        break;
      }
      cur = path.dirname(cur);
    }
    return target;
  }

  /** Write an output file with a unique, safe name. Returns the full path. */
  writeOutput(baseName, ext, data) {
    const cleanExt = String(ext).replace(/[^a-z0-9]/gi, '').toLowerCase().slice(0, 6);
    const safe = sanitizeFileName(baseName, 'JARVIS');
    let name = `${safe}.${cleanExt}`;
    let n = 2;
    while (fs.existsSync(path.join(this.outputs, name))) name = `${safe} (${n++}).${cleanExt}`;
    const full = this.resolveInside(path.join('outputs', name));
    fs.writeFileSync(full, data, { flag: 'wx' });
    return full;
  }

  listOutputs() {
    return fs.readdirSync(this.outputs, { withFileTypes: true })
      .filter((d) => d.isFile())
      .map((d) => {
        const st = fs.statSync(path.join(this.outputs, d.name));
        return { name: d.name, size: st.size, mtime: st.mtime.toISOString() };
      })
      .sort((a, b) => b.mtime.localeCompare(a.mtime));
  }
}

module.exports = { Workspace, sanitizeFileName, PathEscapeError };
