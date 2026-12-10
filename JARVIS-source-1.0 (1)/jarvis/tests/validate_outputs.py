"""Opens the generated sample files with independent libraries to prove they are valid.
Run after `npm test`:  python tests/validate_outputs.py
"""
import csv
import io
import os
import sys

OUT = os.path.join(os.path.dirname(__file__), '..', 'test-output')
ok = True


def check(name, cond, detail=''):
    global ok
    print(('PASS ' if cond else 'FAIL ') + name + (f' - {detail}' if detail else ''))
    ok = ok and cond


from docx import Document  # python-docx
d = Document(os.path.join(OUT, 'sample.docx'))
texts = [p.text for p in d.paragraphs]
check('docx opens', True, f'{len(d.paragraphs)} paragraphs, {len(d.tables)} tables')
check('docx has Hebrew title', any('בדיקה' in t for t in texts))
check('docx has tables (data + chart)', len(d.tables) == 2)
check('docx table content', d.tables[0].cell(1, 0).text == 'אלפא' and d.tables[0].cell(2, 1).text == '4,990')
check('docx RTL paragraphs', 'w:bidi' in d.paragraphs[1]._p.xml)
check('docx has the code line', any('print("שלום")' in t for t in texts))

from openpyxl import load_workbook
wb = load_workbook(os.path.join(OUT, 'sample.xlsx'))
ws = wb.worksheets[0]
check('xlsx opens', True, f'sheets={wb.sheetnames}')
check('xlsx header', [c.value for c in ws[1]] == ['דגם', 'מחיר (₪)', 'זיכרון (GB)'])
check('xlsx numbers stored as numbers', ws['B2'].value == 3499 and isinstance(ws['C3'].value, (int, float)))
check('xlsx right-to-left sheet', ws.sheet_view.rightToLeft is True)
check('xlsx chart data on 2nd sheet', len(wb.worksheets) == 2 and wb.worksheets[1]['B2'].value == 3499)

with open(os.path.join(OUT, 'sample.csv'), encoding='utf-8-sig') as f:
    rows = list(csv.reader(f))
check('csv parses', rows[0] == ['דגם', 'מחיר (₪)', 'זיכרון (GB)'] and rows[1] == ['אלפא', '3,499', '16'])

try:
    from pptx import Presentation
    p = Presentation(os.path.join(OUT, 'sample.pptx'))
    titles = [s.shapes[0].text_frame.text for s in p.slides if s.shapes]
    check('pptx opens', True, f'{len(p.slides)} slides')
    check('pptx slides', len(p.slides) == 3 and 'ממצאים' in titles)
except ImportError:
    import zipfile
    z = zipfile.ZipFile(os.path.join(OUT, 'sample.pptx'))
    slides = [n for n in z.namelist() if n.startswith('ppt/slides/slide')]
    check('pptx zip structure', len(slides) == 3, f'{len(slides)} slides')
    check('pptx Hebrew text', 'ממצאים' in z.read('ppt/slides/slide2.xml').decode('utf8'))

sys.exit(0 if ok else 1)
