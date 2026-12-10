'use strict';
// Builds real Word / Excel / PowerPoint / CSV / HTML files from a Hebrew answer.
// (They are opened and verified by tests/validate_outputs.py with python-docx, openpyxl and LibreOffice.)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { exportContent } = require('../../src/main/exporters');

const OUT = path.resolve(__dirname, '../../test-output');
fs.mkdirSync(OUT, { recursive: true });

const SAMPLE = `# סיכום השוואת מחשבים

הנה **השוואה** קצרה בין שלושה דגמים, כולל *מחיר* וביצועים.

## טבלת השוואה

| דגם | מחיר (₪) | זיכרון (GB) |
|---|---|---|
| אלפא | 3,499 | 16 |
| בטא | 4,990 | 32 |
| גמא | 2,750 | 8 |

## המלצות
1. לעבודה משרדית – גמא.
2. לעריכת וידאו – בטא.
- הערה: המחירים משתנים.

\`\`\`chart
{"type":"bar","title":"מחיר לפי דגם","labels":["אלפא","בטא","גמא"],"series":[{"name":"מחיר","values":[3499,4990,2750]}]}
\`\`\`

\`\`\`python
print("שלום")
\`\`\`

מקור: [ynet](https://www.ynet.co.il)
`;

const SLIDES = `\`\`\`slides
{"title":"ביקורת תברואה","subtitle":"סיכום שבועי","slides":[{"title":"ממצאים","bullets":["ניקיון תקין","טמפרטורות תקינות"],"notes":"להדגיש"},{"title":"המלצות","bullets":["החלפת כפפות","בדיקת מקררים"]}]}
\`\`\``;

for (const fmt of ['docx', 'xlsx', 'csv', 'md', 'html']) {
  test(`export ${fmt} (Hebrew, RTL)`, async () => {
    const { data, ext } = await exportContent({ format: fmt, markdown: SAMPLE, title: 'בדיקה', lang: 'he' });
    assert.equal(ext, fmt);
    const buf = Buffer.isBuffer(data) ? data : Buffer.from(data, 'utf8');
    assert.ok(buf.length > 60);
    if (fmt === 'docx' || fmt === 'xlsx') assert.equal(buf.slice(0, 2).toString(), 'PK');
    if (fmt === 'csv') assert.ok(buf.toString('utf8').startsWith('﻿דגם,'));
    if (fmt === 'html') { const s = buf.toString(); assert.ok(s.includes('dir="rtl"') && !s.includes('<script')); }
    fs.writeFileSync(path.join(OUT, `sample.${ext}`), buf);
  });
}

test('export pptx from a slides block', async () => {
  const { data, ext } = await exportContent({ format: 'pptx', markdown: SLIDES, title: 'מצגת', lang: 'he' });
  assert.equal(ext, 'pptx');
  assert.equal(Buffer.from(data).slice(0, 2).toString(), 'PK');
  fs.writeFileSync(path.join(OUT, 'sample.pptx'), data);
});

test('export: clear errors when there is no table / no slides', async () => {
  await assert.rejects(exportContent({ format: 'xlsx', markdown: 'רק טקסט', title: 'x' }), (e) => e.code === 'NO_TABLE');
  await assert.rejects(exportContent({ format: 'pptx', markdown: 'רק טקסט', title: 'x' }), (e) => e.code === 'NO_SLIDES');
  await assert.rejects(exportContent({ format: 'exe', markdown: 'x', title: 'x' }));
});
