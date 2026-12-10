'use strict';
/*
 * Creates output files (Word, Excel, PowerPoint, CSV, Markdown, HTML) from an answer.
 * PDF is produced in main.js by printing the same safe HTML with Chromium.
 * All files are written only into the JARVIS workspace by workspace.js.
 */
const MD = require('../shared/markdown');

// ------------------------------------------------------------------ Word (.docx)
async function toDocx(markdown, { title, rtl }) {
  const d = require('docx');
  const blocks = MD.parse(markdown);
  const font = 'Arial';
  let olInstance = 0;

  const runs = (nodes, base = {}) => {
    const out = [];
    for (const n of nodes || []) {
      if (n.t === 'text') out.push(new d.TextRun({ text: n.v, font, rightToLeft: rtl, ...base }));
      else if (n.t === 'code') out.push(new d.TextRun({ text: n.v, font: 'Consolas', ...base }));
      else if (n.t === 'strong') out.push(...runs(n.c, { ...base, bold: true }));
      else if (n.t === 'em') out.push(...runs(n.c, { ...base, italics: true }));
      else if (n.t === 'del') out.push(...runs(n.c, { ...base, strike: true }));
      else if (n.t === 'link') out.push(new d.ExternalHyperlink({ link: n.href, children: [new d.TextRun({ text: MD.inlineText(n.c), style: 'Hyperlink', font, rightToLeft: rtl })] }));
    }
    return out;
  };
  const P = (children, extra = {}) => new d.Paragraph({ children, bidirectional: rtl, ...extra });
  const HEADINGS = [d.HeadingLevel.HEADING_1, d.HeadingLevel.HEADING_2, d.HeadingLevel.HEADING_3, d.HeadingLevel.HEADING_4, d.HeadingLevel.HEADING_5, d.HeadingLevel.HEADING_6];

  const children = [P([new d.TextRun({ text: title, bold: true, font, size: 36, rightToLeft: rtl })], { heading: d.HeadingLevel.TITLE })];
  for (const b of blocks) {
    switch (b.t) {
      case 'heading': children.push(P(runs(b.c), { heading: HEADINGS[b.level - 1] })); break;
      case 'paragraph': children.push(P(runs(b.c), { spacing: { after: 120 } })); break;
      case 'quote': children.push(P(runs(b.c, { italics: true }), { indent: { start: 400 } })); break;
      case 'hr': children.push(P([], { border: { bottom: { style: d.BorderStyle.SINGLE, size: 6, color: '6A8FB0', space: 1 } } })); break;
      case 'codeblock':
        for (const line of b.v.split('\n')) children.push(new d.Paragraph({ children: [new d.TextRun({ text: line || ' ', font: 'Consolas', size: 19 })], shading: { type: d.ShadingType.CLEAR, fill: 'F2F4F7', color: 'auto' } }));
        break;
      case 'list': {
        const inst = olInstance++;
        for (const it of b.items) {
          children.push(P(runs(it.c), b.ordered ? { numbering: { reference: 'jarvis-ol', level: Math.min(it.level, 2), instance: inst } } : { bullet: { level: Math.min(it.level, 2) } }));
        }
        break;
      }
      case 'table': {
        const mkRow = (cells, header) => new d.TableRow({
          tableHeader: header,
          children: cells.map((c) => new d.TableCell({
            children: [P(runs(c, header ? { bold: true } : {}))],
            shading: header ? { type: d.ShadingType.CLEAR, fill: 'DCE9F5', color: 'auto' } : undefined,
            margins: { top: 60, bottom: 60, left: 100, right: 100 },
          })),
        });
        children.push(new d.Table({
          width: { size: 100, type: d.WidthType.PERCENTAGE },
          visuallyRightToLeft: rtl,
          rows: [mkRow(b.header, true), ...b.rows.map((r) => mkRow(r, false))],
        }));
        children.push(P([]));
        break;
      }
      case 'chart': {
        const s = b.spec;
        children.push(P([new d.TextRun({ text: s.title, bold: true, font, rightToLeft: rtl })]));
        const head = ['', ...s.series.map((x) => x.name)];
        const rows = s.labels.map((l, k) => [l, ...s.series.map((x) => String(x.values[k]))]);
        const cell = (t, bold) => new d.TableCell({ children: [P([new d.TextRun({ text: t, bold, font, rightToLeft: rtl })])] });
        children.push(new d.Table({ width: { size: 100, type: d.WidthType.PERCENTAGE }, visuallyRightToLeft: rtl,
          rows: [new d.TableRow({ children: head.map((h) => cell(h, true)) }), ...rows.map((r) => new d.TableRow({ children: r.map((c) => cell(c, false)) }))] }));
        break;
      }
      case 'slides':
        for (const s of b.spec.slides) {
          children.push(P([new d.TextRun({ text: s.title, bold: true, font, rightToLeft: rtl })], { heading: d.HeadingLevel.HEADING_2 }));
          for (const x of s.bullets) children.push(P([new d.TextRun({ text: x, font, rightToLeft: rtl })], { bullet: { level: 0 } }));
        }
        break;
      default: break;
    }
  }

  const doc = new d.Document({
    creator: 'JARVIS',
    title,
    styles: { default: { document: { run: { font, size: 24 } } } },
    numbering: {
      config: [{
        reference: 'jarvis-ol',
        levels: [0, 1, 2].map((level) => ({ level, format: d.LevelFormat.DECIMAL, text: `%${level + 1}.`, alignment: d.AlignmentType.START,
          style: { paragraph: { indent: { start: 720 * (level + 1), hanging: 360 } } } })),
      }],
    },
    sections: [{ properties: {}, children }],
  });
  return d.Packer.toBuffer(doc);
}

// ------------------------------------------------------------------ Excel (.xlsx) – minimal, dependency-light writer
function xmlEsc(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
}
function colName(i) { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
function asNumber(v) {
  const t = String(v).trim().replace(/[, ]/g, '');
  return /^-?\d+(\.\d+)?$/.test(t) && t.length < 16 ? Number(t) : null;
}

async function toXlsx(tables, { rtl, sheetTitle }) {
  const JSZip = require('jszip');
  const zip = new JSZip();
  const sheets = tables.slice(0, 50);
  const names = [];
  const usedNames = new Set();
  sheets.forEach((tb, idx) => {
    let base = (sheets.length === 1 && sheetTitle ? sheetTitle : `${rtl ? 'טבלה' : 'Table'} ${idx + 1}`).replace(/[\[\]:*?/\\]/g, ' ').slice(0, 31).trim() || `Sheet${idx + 1}`;
    let nm = base; let k = 2;
    while (usedNames.has(nm.toLowerCase())) nm = `${base.slice(0, 27)} (${k++})`;
    usedNames.add(nm.toLowerCase());
    names.push(nm);
    const all = [tb.header, ...tb.rows];
    const widths = tb.header.map((_, c) => Math.min(60, Math.max(8, ...all.map((r) => String(r[c] || '').length + 2))));
    const rowsXml = all.map((r, ri) => `<row r="${ri + 1}">` + r.map((v, ci) => {
      const ref = `${colName(ci)}${ri + 1}`;
      const n = ri > 0 ? asNumber(v) : null;
      const style = ri === 0 ? ' s="1"' : '';
      return n !== null ? `<c r="${ref}"${style}><v>${n}</v></c>` : `<c r="${ref}" t="inlineStr"${style}><is><t xml:space="preserve">${xmlEsc(v)}</t></is></c>`;
    }).join('') + '</row>').join('');
    zip.file(`xl/worksheets/sheet${idx + 1}.xml`,
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      `<sheetViews><sheetView workbookViewId="0"${rtl ? ' rightToLeft="1"' : ''}><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
      `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` +
      `<sheetData>${rowsXml}</sheetData></worksheet>`);
  });
  zip.file('[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    names.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') +
    '</Types>');
  zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
  zip.file('xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' +
    names.map((n, i) => `<sheet name="${xmlEsc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') + '</sheets></workbook>');
  zip.file('xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    names.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') +
    `<Relationship Id="rId${names.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
  zip.file('xl/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<fonts count="2"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Arial"/></font></fonts>' +
    '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0B3D6B"/><bgColor indexed="64"/></patternFill></fill></fills>' +
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs>' +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>');
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

// ------------------------------------------------------------------ PowerPoint (.pptx)
async function toPptx(spec, { rtl }) {
  const PptxGenJS = require('pptxgenjs');
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.rtlMode = !!rtl;
  pptx.title = spec.title;
  const align = rtl ? 'right' : 'left';
  const face = 'Segoe UI';
  pptx.defineSlideMaster({
    title: 'JARVIS',
    background: { color: '050B14' },
    objects: [
      { rect: { x: 0, y: 7.15, w: '100%', h: 0.35, fill: { color: '0A2540' } } },
      { line: { x: 0.6, y: 1.35, w: 12.1, h: 0, line: { color: '1FA2FF', width: 1.5 } } },
    ],
    slideNumber: { x: 12.4, y: 7.17, color: '7FDBFF', fontSize: 10 },
  });
  const t = pptx.addSlide({ masterName: 'JARVIS' });
  t.addText(spec.title, { x: 0.6, y: 2.3, w: 12.1, h: 1.4, fontFace: face, fontSize: 44, bold: true, color: '7FDBFF', align, rtlMode: rtl });
  if (spec.subtitle) t.addText(spec.subtitle, { x: 0.6, y: 3.8, w: 12.1, h: 0.9, fontFace: face, fontSize: 22, color: 'C9E4FF', align, rtlMode: rtl });
  for (const s of spec.slides) {
    const sl = pptx.addSlide({ masterName: 'JARVIS' });
    sl.addText(s.title, { x: 0.6, y: 0.35, w: 12.1, h: 0.9, fontFace: face, fontSize: 30, bold: true, color: '7FDBFF', align, rtlMode: rtl });
    if (s.bullets.length) {
      sl.addText(s.bullets.map((b) => ({ text: b, options: { bullet: true, breakLine: true } })),
        { x: 0.6, y: 1.6, w: 12.1, h: 5.3, fontFace: face, fontSize: 20, color: 'E6F1FF', align, valign: 'top', rtlMode: rtl, paraSpaceAfter: 10 });
    }
    if (s.notes) sl.addNotes(s.notes);
  }
  return pptx.write({ outputType: 'nodebuffer' });
}

// ------------------------------------------------------------------ CSV
function toCsv(table) {
  const q = (v) => { const s = String(v == null ? '' : v); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const lines = [table.header, ...table.rows].map((r) => r.map(q).join(','));
  return '﻿' + lines.join('\r\n'); // BOM so Excel shows Hebrew correctly
}

/**
 * @param {'docx'|'xlsx'|'pptx'|'csv'|'md'|'html'} format
 * @returns {Promise<{data:Buffer|string, ext:string}>}
 */
async function exportContent({ format, markdown, title, lang }) {
  const md = String(markdown || '').slice(0, 400000);
  const rtl = lang === 'he' || (lang !== 'en' && MD.hasHebrew(md));
  const blocks = MD.parse(md);
  const name = String(title || 'JARVIS').slice(0, 100);
  switch (format) {
    case 'docx': return { data: await toDocx(md, { title: name, rtl }), ext: 'docx' };
    case 'xlsx': {
      const tbs = MD.tables(blocks);
      for (const b of blocks) if (b.t === 'chart') tbs.push({ header: ['', ...b.spec.series.map((s) => s.name)], rows: b.spec.labels.map((l, k) => [l, ...b.spec.series.map((s) => String(s.values[k]))]) });
      if (!tbs.length) throw Object.assign(new Error('No table in this answer'), { code: 'NO_TABLE' });
      return { data: await toXlsx(tbs, { rtl, sheetTitle: name }), ext: 'xlsx' };
    }
    case 'csv': {
      const tbs = MD.tables(blocks);
      if (!tbs.length) throw Object.assign(new Error('No table in this answer'), { code: 'NO_TABLE' });
      return { data: toCsv(tbs[0]), ext: 'csv' };
    }
    case 'pptx': {
      const sb = blocks.find((b) => b.t === 'slides');
      if (!sb) throw Object.assign(new Error('No slides in this answer'), { code: 'NO_SLIDES' });
      return { data: await toPptx(sb.spec, { rtl }), ext: 'pptx' };
    }
    case 'md': return { data: md, ext: 'md' };
    case 'html': return { data: MD.toHtmlDocument(blocks, { title: name, dir: rtl ? 'rtl' : 'ltr', date: new Date().toLocaleString(rtl ? 'he-IL' : 'en-GB') }), ext: 'html' };
    default: throw new Error('Unknown format');
  }
}

module.exports = { exportContent, toDocx, toXlsx, toPptx, toCsv };
