"""合册：每一册生成一个 Word 文件（纯程序）。"""
from __future__ import annotations

import errno
import json
import re
from pathlib import Path
from tempfile import TemporaryDirectory, mkdtemp

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt

from . import build, credentials, finance_fill, library, originals, watermark
from .fill_tables import ChapterFill, chapter_fills, table_blocks
from .placement import TEAM
from .project import Project, checked_path
from .references import References
from .written import INTERNAL_NO, whole_field, known_brackets, offer_column, placeholders, word_category


def _field(par, instr: str, placeholder: str = '', *, run=None):
    if run is None:
        run = par.add_run()
    for kind, text in (('begin', None), ('instr', instr), ('separate', None), ('text', placeholder), ('end', None)):
        if kind == 'instr':
            el = OxmlElement('w:instrText')
            el.set(qn('xml:space'), 'preserve')
            el.text = text
            run._r.append(el)
        elif kind == 'text':
            t = OxmlElement('w:t')
            t.text = text
            run._r.append(t)
        else:
            el = OxmlElement('w:fldChar')
            el.set(qn('w:fldCharType'), kind)
            run._r.append(el)


PRICE_NOTE = '请在 Word 中核对此处金额、报价或税率。'


def _inline(par, text: str, pictures=None, stamp=None, width=15):
    if pictures and '\x00' in text:
        for index, part in enumerate(text.split('\x00')):
            if index % 2 == 0:
                _inline(par, part)
                continue
            pictures.inline(part, par, width)
        return
    for part in re.split(r'(\*\*[^*]+\*\*|<br>)', text):
        if part.startswith('**') and part.endswith('**'):
            par.add_run(part[2:-2]).bold = True
        elif part == '<br>':
            par.add_run().add_break()
        elif part:
            par.add_run(part)


def _clean(text: str | ChapterFill, fill=None, blanks=(), *, keep_tags=False) -> str:
    chapter = text if isinstance(text, ChapterFill) else ChapterFill('', text, fill, blanks)
    return chapter.render(keep_tags=keep_tags)


def unresolved(pr: Project, bodies=None, fill=None):
    from .build import bidder_info
    bodies = pr.read_json('out', 'chapters.json', default={}) if bodies is None else bodies
    if not bodies:
        return {}
    fill = bidder_info(pr) if fill is None else fill
    blanks = pr.read_json('out', 'blanks.json', default=[])
    chapters = chapter_fills(pr, bodies, fill, blanks, known_brackets(pr))
    return {cid: {'count': sum(fields.values()), 'fields': len(fields)}
            for cid, chapter in chapters.items() if (fields := chapter.pending())}


_MANUAL_NO = re.compile(
    r'^\s*(?:第[一二三四五六七八九十百\d]+(?:部分|[章节篇])|[一二三四五六七八九十]+[、.．]|'
    r'[（(][一二三四五六七八九十\d]+[)）]|\d+(?:[、)）]|[.．](?!\d))|'
    r'(?!\d{4}[.．])\d+(?:[.．]\d+)+(?:[.．、](?!\d)|'
    r'(?=\s|[\u4e00-\u9fff])(?!(?:万元|亿元|元|年(?!度)|月|日|人(?!员)|个|台|项(?!目)|套))))\s*')


_AUTHORIZATION = re.compile(r'授权委托书|授权书|委托授权书|法人委托书')


def _heading(doc, text: str, level: int):
    """标题样式已绑定多级编号，正文里不再写编号；去掉模型自己写的手工编号。"""
    text = _MANUAL_NO.sub('', text.strip()) or text.strip()
    return doc.add_heading(text, level=min(level, 9))


class Attachments:
    """模板原位、随表分节共用已核定的页。"""
    def __init__(self, pr, chapter, refs, heading, quote):
        self.pr = pr
        self.chapter = chapter
        self.refs = refs
        self.heading = heading
        self.quote = quote
        self.positions = {}
        self.comments = {}
        self.by_table = {}
        self.team = {}

    def marker(self, pos):
        key = pos['id']
        self.positions[key] = pos
        marker = '\x00' + key + '\x00'
        if pos['verdict'] != TEAM or pos['line'] - 1 in self.chapter.table_lines:
            return marker
        # render 先遍历整章，再排版。相同表、类型和人员可以分散在多处占位中。
        for choice in pos['selected']:
            item = self.chapter.materials[choice['id']]
            group = self.team.setdefault((pos['table'], item['type']), {})
            group.setdefault(item['person'], []).append(choice)
        return '\n' + marker + '\n'

    def annotate(self, slot, raw):
        if slot.word == 'price' and self.quote:
            return raw  # 报价章节仍由 quote_cell 处理整格和原模板格式。
        key = f'comment{len(self.comments)}'
        self.comments[key] = slot.value, finance_fill.comment(slot.finance) if slot.finance else PRICE_NOTE
        return '\x00' + key + '\x00'

    def images(self, choice):
        item = self.chapter.materials[choice['id']]
        return originals.images(self.pr, item, choice['pages'], choice['invoice'])

    def inline(self, key, par, width):
        if key in self.comments:
            value, note = self.comments[key]
            par.part.document.add_comment(par.add_run(value), note, author='bidflow', initials='b')
            return
        pos = self.positions[key]
        images = [img for x in pos['selected'] for img in self.images(x)]
        self.refs.add(par, self.heading, images, 0, width)
        if pos['missingInvoice']:
            par.add_run('【此处插入原件：对应业绩的发票复印件】')

    def section(self, doc, key, level):
        pos = self.positions[key]
        if pos['verdict'] == TEAM:
            for kind in pos['documentTypes']:
                people = self.team.pop((pos['table'], kind), None)
                if not people:
                    continue
                _heading(doc, kind, level)
                for name, choices in people.items():
                    heading = _heading(doc, name, level + 1)
                    images = [img for choice in choices for img in self.images(choice)]
                    self.refs.add(doc.add_paragraph(), heading, images, 1)
            return
        category = None
        for choice in pos['selected']:
            item = self.chapter.materials[choice['id']]
            title = item['title']
            depth = level
            if item['kind'] == '人员':
                if category is None:
                    label = pos['raw'].removeprefix('【此处插入原件：').removesuffix('】')
                    label = re.sub(r'^(?:上述|上表|下列)', '', label)
                    category = _heading(doc, re.split('复印件|扫描件|，', label)[0], level)
                title = item['person']
                depth += 1
            elif item['kind'] == '财务' and item['year']:
                title = item['year'] + (' 年财务审计报告' if item['audit'] else ' 年财务报告')
            elif item['kind'] == '资质' and len(pos['selected']) == 1:
                label = pos['raw'].removeprefix('【此处插入原件：').removesuffix('】')
                title = re.split('复印件|扫描件|，', label)[0] or title
            # 先按表和合同收齐各用途的页，合册统一排页及去重。
            group = (pos['table'], choice['id']) if item['kind'] == '业绩' and pos['table'] else (key, title)
            if group not in self.by_table:
                heading = _heading(doc, title, depth)
                images = []
                self.by_table[group] = images
                priority = 0 if item.get('faces') is not None or '粘贴' in pos['context'] else 1
                self.refs.add(doc.add_paragraph(), heading, images, priority)
            self.by_table[group].extend(self.images(choice))
        if pos['missingInvoice']:
            doc.add_paragraph('【此处插入原件：对应业绩的发票复印件】')


def _new_list(doc, start):
    numbering = doc.part.numbering_part.element
    style = doc.styles['List Number'].element.pPr.numPr.numId.val
    num = numbering.add_num(numbering.num_having_numId(style).abstractNumId.val)
    num.add_lvlOverride(0).add_startOverride(start)
    return num.numId


def _markdown(doc, md: str, chapter_level: int, ai_sections=None, quote=False, *, pr, stamp=None, pictures=None):
    from .wiki import quote_headers
    extra_headers = quote_headers() if quote else ()

    def price_label(label):
        clean = re.sub(r'[（(].*?[）)]|[\s*]', '', label)
        return offer_column(label) or clean in extra_headers

    def quote_cell(header, row, column, value):
        if not quote or '\x00' in value or '【此处插入原件：' in value:
            return value, False
        if price_label(header) or (whole_field(value) and offer_column(value)):
            return '', True
        # 纵向报价表用左格标明字段。保留待填的大小写提示和备注中的税率格式。
        if column == 1 and len(row) == 2 and price_label(row[0]):
            labels = re.findall(r'[大小]写(?:[（(][^）)]*[）)])?\s*[:：]\s*[￥¥]?', value)
            if labels:
                return ' '.join(label.rstrip() for label in labels), True
            if not re.search(r'数量|期限|有效期|天数', row[0]) and re.fullmatch(r'[￥¥\s\d_,.％%元万]*', value):
                return '', True
        value, rates = re.subn(r'(税率\s*(?:为\s*)?[:：])\s*[\d.＿_]*\s*([%％])', r'\1 \2', value)
        return value, bool(rates)

    lines = md.strip().splitlines()
    # 仅识别独立的工作稿标记，保留模板中的普通说明、合法编号及表格分隔行。
    lines = [line for line in lines if line.strip() != '---']
    depth = chapter_level
    # 模型有时会把章标题本身写在开头，章标题已由程序生成，去掉这一行
    if lines and '\x00' not in lines[0] and '【此处插入原件：' not in lines[0] and re.match(r'^#\s+', lines[0]):
        # 组合模板的第一个小节可能是独立的授权委托书。
        if not (pictures and _AUTHORIZATION.search(lines[0]) and not _AUTHORIZATION.search(pictures.heading.text)):
            lines = lines[1:]
    tables = {start: (end, rows) for start, end, rows in table_blocks(lines)}
    last = number = None
    i = 0
    while i < len(lines):
        line = lines[i].rstrip()
        if not line.strip():
            i += 1
            continue
        m = re.match(r'^!\[([^\]]*)\]\((.+)\)\s*$', line.strip())
        if m:
            from .intake import project_asset
            path = Path(m.group(2).strip('<>'))
            if path.is_file() and (not watermark.protected(path) or project_asset(pr, path)):
                from .recognition import page_count
                count = page_count(path) if path.suffix.lower() == '.pdf' else 1
                for number in range(1, count + 1):
                    if pictures:
                        pictures.refs.add(doc.add_paragraph(), pictures.heading, [(path, number)],
                                          2 if watermark.protected(path) else None)
                    else:
                        _picture(doc, (path, number), stamp)
            else:
                # 合册按占位加批注，提醒补图。
                doc.add_paragraph(f'【图片无法插入：{m.group(1) or path.name}】')
            i += 1
            continue
        if (pictures and (marker := re.fullmatch(r'\x00([^\x00]+)\x00', line.strip()))
                and marker[1] in pictures.positions):
            pictures.section(doc, marker[1], depth + 1)
            i += 1
            continue
        if bold := re.fullmatch(r'\*\*((?:\d+[.．、]|[一二三四五六七八九十]+、).{1,100})\*\*', line.strip()):
            line = '## ' + bold[1]
        m = re.match(r'^(#{1,9})\s+(.*)$', line)
        if m:
            text = m.group(2)
            depth = chapter_level + max(1, len(m.group(1)) - 1)
            heading = _heading(doc, '' if '\x00' in text else text, depth)
            if pictures and '\x00' not in text:
                pictures.heading = heading
            if '\x00' in text:
                _inline(heading, text, pictures, stamp)
            if ai_sections and m.group(1) == '##' and ai_sections.get(heading.text):
                _comment_ai(doc, heading, ai_sections[heading.text].pop(0))
            i += 1
            continue
        if i in tables:
            i, source_rows = tables[i]
            rows = [[lines[index][start:end].replace(r'\|', '|') for start, end in spans]
                    for index, spans in source_rows]
            if rows:
                if pictures and not quote:
                    # 表后紧跟的原件相同时，整组只留一条引用。不同页次或附件仍单独处理。
                    stop = i
                    following = []
                    while stop < len(lines):
                        extra = lines[stop].strip()
                        if extra:
                            slot = re.fullmatch(r'\x00([^\x00]+)\x00', extra)
                            if not slot or slot[1] not in pictures.positions:
                                break
                            position = pictures.positions[slot[1]]
                            following.extend((x['id'], tuple(x['pages']), x['invoice']) for x in position['selected'])
                        stop += 1
                    if pictures.refs.repeated_table(doc, pictures.heading, rows, following):
                        i = stop
                        continue
                n = max(len(r) for r in rows)
                t = doc.add_table(rows=len(rows), cols=n)
                t.style = 'Table Grid'
                for ri, r in enumerate(rows):
                    for ci in range(n):
                        cell = t.cell(ri, ci)
                        cell.text = ''
                        value = r[ci] if ci < len(r) else ''
                        header = rows[0][ci] if ci < len(rows[0]) else ''
                        value, annotate = quote_cell(header, r, ci, value) if ri else (value, False)
                        par = cell.paragraphs[0]
                        _inline(par, value, pictures, stamp, max(1, 15 / n - .45))
                        if annotate:
                            doc.add_comment(par.runs or par.add_run(), '请投标人在 Word 中填写此处报价、税率或金额。',
                                            author='bidflow', initials='b')
                        if ri == 0:
                            for run in cell.paragraphs[0].runs:
                                run.bold = True
            continue
        m = re.match(r'^\s*(?:[-*•]|(\d{1,9})[.、)])\s+(.*)$', line)
        if m:
            par = doc.add_paragraph(style='List Number' if m[1] else 'List Bullet')
            if m[1]:
                # 与正文写的编号一致。不接着上一条时另起一个列表。
                if last is None or int(m[1]) != last + 1:
                    number = _new_list(doc, int(m[1]))
                last = int(m[1])
                par._p.get_or_add_pPr().get_or_add_numPr().get_or_add_numId().val = number
            _inline(par, m[2], pictures, stamp)
            i += 1
            continue
        p = doc.add_paragraph()
        if '\x00' not in line:
            p.paragraph_format.first_line_indent = Pt(24)
        _inline(p, line.strip(), pictures, stamp)
        i += 1


def _vector(run, path):
    # python-docx 不能识别 WMF / EMF 头。这里只读宽高，Office 使用原始矢量图。
    from PIL import Image
    from docx.opc.constants import RELATIONSHIP_TYPE as RT
    from docx.oxml.shape import CT_Inline
    from docx.parts.image import ImagePart

    part = run.part
    ext = path.suffix[1:].lower()
    with Image.open(path) as image:
        width, height = image.size
    name = part.package.next_partname('/word/media/vector%d.' + ext)
    vector = ImagePart(name, 'image/x-' + ext, path.read_bytes())
    rel = part.relate_to(vector, RT.IMAGE)
    inline = CT_Inline.new_pic_inline(part.next_id, rel, path.name, Cm(15), Cm(15 * height / width))
    run._r.add_drawing(inline)


def _picture(doc, image, stamp, caption='', *, paragraph=None, width=15):
    f, number = image
    if not f.is_file():
        return
    p = paragraph if paragraph is not None else doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    stream = watermark.word_image(f, number, stamp)
    try:
        if f.suffix.lower() in ('.wmf', '.emf') and watermark.source(f) == '模块':
            _vector(p.add_run(), f)
        else:
            shape = p.add_run().add_picture(stream, width=Cm(width))
            if watermark.protected(f) and shape.height > Cm(22):
                shape.width = int(shape.width * Cm(22) / shape.height)
                shape.height = Cm(22)
    except Exception:
        p.add_run(f'【图片无法插入：{f.name}】')
    if caption:
        c = doc.add_paragraph()
        c.alignment = WD_ALIGN_PARAGRAPH.CENTER
        c.add_run(caption).font.size = Pt(10.5)


def _heading_numbering(doc):
    """建一个多级列表（1. / 1.1. / 1.1.1. ……），绑定到标题 1–9 样式，编号由 Word 自动递增。"""
    numbering = doc.part.numbering_part.element
    abstract = OxmlElement('w:abstractNum')
    abstract.set(qn('w:abstractNumId'), '90')
    mlt = OxmlElement('w:multiLevelType')
    mlt.set(qn('w:val'), 'multilevel')
    abstract.append(mlt)
    for lvl in range(9):
        l = OxmlElement('w:lvl')
        l.set(qn('w:ilvl'), str(lvl))
        for tag, val in (('w:start', '1'), ('w:numFmt', 'decimal'),
                         ('w:pStyle', f'Heading{lvl + 1}'),
                         ('w:lvlText', '.'.join(f'%{k + 1}' for k in range(lvl + 1)) + '.'),
                         ('w:lvlJc', 'left')):
            e = OxmlElement(tag)
            e.set(qn('w:val'), val)
            l.append(e)
        ppr = OxmlElement('w:pPr')
        ind = OxmlElement('w:ind')
        ind.set(qn('w:left'), '0')
        ind.set(qn('w:firstLine'), '0')
        ppr.append(ind)
        l.append(ppr)
        abstract.append(l)
    first_num = numbering.find(qn('w:num'))
    if first_num is not None:
        first_num.addprevious(abstract)
    else:
        numbering.append(abstract)
    num = OxmlElement('w:num')
    num.set(qn('w:numId'), '90')
    ref = OxmlElement('w:abstractNumId')
    ref.set(qn('w:val'), '90')
    num.append(ref)
    numbering.append(num)
    sizes = [16, 15, 14, 13, 12, 12, 12, 12, 12]
    for lvl in range(9):
        st = doc.styles[f'Heading {lvl + 1}']
        st.font.color.rgb = None
        st.font.name = '黑体'
        st.font.size = Pt(sizes[lvl])
        st.font.bold = True
        st.font.italic = False
        rpr = st.element.get_or_add_rPr()
        rpr.get_or_add_rFonts().set(qn('w:eastAsia'), '黑体')
        ppr = st.element.get_or_add_pPr()
        old = ppr.find(qn('w:numPr'))
        if old is not None:
            ppr.remove(old)
        numpr = OxmlElement('w:numPr')
        il = OxmlElement('w:ilvl')
        il.set(qn('w:val'), str(lvl))
        ni = OxmlElement('w:numId')
        ni.set(qn('w:val'), '90')
        numpr.append(il)
        numpr.append(ni)
        ppr.insert(0, numpr)


def _annotate_blanks(doc, container, known=(), personal=False):
    for par in container.paragraphs:
        if personal and par.runs and _AUTHORIZATION.search(par.text) and (
                par.style.name.startswith('Heading ') or _AUTHORIZATION.fullmatch(_MANUAL_NO.sub('', par.text.strip()))):
            doc.add_comment(par.runs, credentials.SELF_NOTE, author='bidflow', initials='b')
        fields = [field for _, _, field in placeholders(par.text) if field not in known
                  and not (personal and build.agent_field(field))]
        if fields and par.runs:
            if par.text.startswith('【此处插入原件：') and par._p.xpath('./w:commentRangeStart'):
                continue  # ③ 留空或缺件的原件已有专门批注。
            categories = {word_category(field) for field in fields}
            note = {'page': '请在 Word 排版后填写此处页码。', 'original': '请在 Word 中插入原件或证明材料。',
                    'price': PRICE_NOTE}
            message = note.get(next(iter(categories))) if len(categories) == 1 else None
            doc.add_comment(par.runs, message or '请投标人核对并补填此处的待补信息。', author='bidflow', initials='b')
    for table in container.tables:
        for row in table.rows:
            for cell in row.cells:
                _annotate_blanks(doc, cell, known, personal)


def _comment_ai(doc, heading, blank):
    message = ('本节资料库无对应资料，已留空，请补写' if blank else
               '本节资料库无对应资料，由 AI 按招标要求撰写，请核对')
    doc.add_comment(heading.runs, message, author='bidflow', initials='b')


def _new_document():
    doc = Document()
    st = doc.styles['Normal']
    st.font.name = '宋体'
    st.element.rPr.rFonts.set(qn('w:eastAsia'), '宋体')
    st.font.size = Pt(12)
    st.paragraph_format.line_spacing = 1.5
    spacing = OxmlElement('w:spacing')
    spacing.set(qn('w:val'), '0')
    st.element.rPr.append(spacing)
    doc.sections[0].page_width = Cm(21)
    doc.sections[0].page_height = Cm(29.7)
    _heading_numbering(doc)
    return doc


def _chapter_content(doc, pr, c, level, chapters, stamp, references=None, *, number='1'):
    from . import review
    from .pick import proof_sections, section_plan

    refs = references or References()
    if references is None:
        refs.books.append((doc, c['title']))
    heading = _heading(doc, c['title'], level)
    _review_comments(doc, heading, pr, c['id'], f'第 {number} 章 {heading.text}')
    if c['form'] == '原件':
        for unit, sections in proof_sections(pr, c['id']):
            if unit['chapter'] != c['id']:
                images = [image for section in sections for image in section['images']]
                if images:
                    refs.add(doc.add_paragraph(), heading, images, 3)
                continue
            if unit['purpose'] and (sections or unit['gaps']):
                _heading(doc, unit['section_title'], level + 1)
            for label, focus in unit['gaps']:
                placeholder = doc.add_paragraph(f'【此处插入原件：{unit["section_title"]}】')
                if unit['blank']:
                    _comment_ai(doc, placeholder, True)
                else:
                    note = (f'{label}。请核对并补齐原件。' if unit['no_originals'] or focus else
                            f'资料库缺少此原件：{label}。请在 Word 中插入。')
                    doc.add_comment(placeholder.runs, note, author='bidflow', initials='b')
            for section in sections:
                dest = _heading(doc, section['title'], level + 1 + bool(unit['purpose']))
                refs.add(doc.add_paragraph(), dest, section['images'], 2)
                if section['missing']:
                    doc.add_paragraph('【此处插入原件：对应业绩的发票复印件】')
    else:
        ai_sections = {}
        for s in section_plan(pr, c['id']):
            if not s['use'] and not s['refs']:
                title = _MANUAL_NO.sub('', s['title']).strip() or s['title']
                ai_sections.setdefault(title, []).append(s['blank'])
        chapter = chapters.get(c['id'])
        pictures = Attachments(pr, chapter, refs, heading, c['form'] == '报价')
        body = chapter.render(original=pictures.marker, annotate=pictures.annotate) if chapter else '【本章内容缺失】'
        _markdown(doc, body, level, ai_sections, pictures.quote, pr=pr, stamp=stamp, pictures=pictures)
        for remaining in ai_sections.values():
            for blank in remaining:
                _comment_ai(doc, heading, blank)
    for title, imgs in review.additions(pr, c['id']):
        dest = _heading(doc, title, level + 1)
        if imgs:
            refs.add(doc.add_paragraph(), dest, imgs, 3)
    if references is None:
        refs.finish(stamp)


def _review_comments(doc, heading, pr, cid, location):
    from .review import BLANK, decisions
    groups = [g for g in decisions(pr, cid) if (g['action'] or g)['method'] == BLANK]
    if not groups:
        return
    ledger = {e['no']: e['summary'] for e in pr.read_json('out', 'ledger.json', default=[])}
    for group in groups:
        requirements = dict.fromkeys(ledger[n] for n in group['items'] if n in ledger)
        lines = [f'留空并批注：{location}', *('要求：' + s for s in requirements)]
        lines.extend(text for text in (group['title'], group['note']) if not INTERNAL_NO.search(text))
        doc.add_comment(heading.runs, '\n'.join(lines), author='bidflow', initials='b')


def _publish_documents(files, retired=()):
    with TemporaryDirectory(prefix='.生成-', dir=files[0][1].parent) as path:
        staged = []
        published = []
        folder = Path(path)
        try:
            for index, (doc, file) in enumerate(files):
                checked_path(file)
                file.parent.mkdir(parents=True, exist_ok=True)
                temp = folder / f'{index}.docx'
                backup = folder / f'{index}.旧版'
                if isinstance(doc, str):
                    temp.write_text(doc, 'utf-8')
                else:
                    doc.save(temp)
                if file.is_file():
                    backup.hardlink_to(file)
                staged.append((temp, file, backup))
            if retired:
                history = files[0][1].parent.parent / '_history'
                history.mkdir(exist_ok=True)
                archive = Path(mkdtemp(prefix='旧分册-', dir=history))
                for file in retired:
                    backup = file.replace(archive / file.name)
                    published.append((file, backup))
            for temp, file, backup in staged:
                temp.replace(file)
                published.append((file, backup))
        except Exception as error:
            for file, backup in reversed(published):
                if backup.is_file():
                    backup.replace(file)
                else:
                    file.unlink(missing_ok=True)
            if isinstance(error, OSError) and (error.errno in (errno.EBUSY, errno.EPERM)
                                               or getattr(error, 'winerror', None) in (5, 32, 33)):
                raise ValueError('无法替换文件，请先在 Word 中关闭该文件再重试。') from error
            raise


def _book(pr, ol, chapters, facts, fill, known, title, mark='', *, stamp=None, references=None):
    name = facts.get('项目名称', {}).get('value', '投标项目')
    code = facts.get('项目编号', {}).get('value', '')
    doc = _new_document()
    refs = references or References()
    refs.books.append((doc, title))
    # 封面
    if mark:
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        r = p.add_run(mark)
        r.font.size = Pt(16)
        r.bold = True
    for _ in range(3 if mark else 4):
        doc.add_paragraph()
    for text, size in ((name, 22), (code, 14), (title, 26)):
        if text and text != '未找到':
            p = doc.add_paragraph()
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            r = p.add_run(text)
            r.font.size = Pt(size)
            r.bold = True
            if size == 26:
                _review_comments(doc, p, pr, None, '封面（全书事项）')
    from .lots import cover_options
    options = cover_options(pr)
    if options:
        doc.add_paragraph(options).alignment = WD_ALIGN_PARAGRAPH.CENTER
    for _ in range(3 if options else 4):
        doc.add_paragraph()
    for label, key in (('投标人', '投标人名称'), ('日期', '日期')):
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.add_run(f'{label}：{fill.get(key) or "【" + key + "】"}')
    # 目录（打开文件时由 Word/WPS 更新）
    sec = doc.add_section(WD_SECTION.NEW_PAGE)
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.add_run('目  录').bold = True
    _field(doc.add_paragraph(), 'TOC \\o "1-5" \\h \\z \\u', '（打开文件后右键更新目录）')
    sec.footer.is_linked_to_previous = False
    foot = sec.footer.paragraphs[0]
    foot.alignment = WD_ALIGN_PARAGRAPH.CENTER
    _field(foot, 'PAGE', '1')
    doc.add_page_break()
    # 只有一册时章是一级标题；多册时册是一级、章是二级
    multi = len(ol['volumes']) > 1
    first = True
    for vi, v in enumerate(ol['volumes'], 1):
        if multi:
            if not first:
                doc.add_paragraph().add_run().add_break(WD_BREAK.PAGE)
            _heading(doc, v['name'], 1)
        for ci, c in enumerate(v['chapters']):
            if not first and not (multi and ci == 0):
                doc.add_paragraph().add_run().add_break(WD_BREAK.PAGE)
            first = False
            number = f'{vi}.{ci + 1}' if multi else str(ci + 1)
            _chapter_content(doc, pr, c, 2 if multi else 1, chapters, stamp, refs, number=number)
    if references is None:
        refs.finish(stamp)
    doc.settings.element.append(_update_fields())
    _annotate_blanks(doc, doc, known, credentials.self_signed(pr))
    return doc


def prepare_draft(pr):
    from .delivery import export_pack
    export_pack(pr)
    return '已生成响应文件草稿及分册，等待确认终稿。'


def run_assemble(pr: Project, *, draft=True, chapter_draft=None):
    if not draft:
        raise ValueError('请通过关口 ⑥ 确认终稿。')
    return _generate(pr, chapter_draft=chapter_draft)


@library.library_lock(read_only=True)
def _generate(pr, *, chapter_draft=None, books=None, checklist='', final=False):
    from .build import bidder_info
    ol = pr.read_json('out', 'outline.json')
    bodies = pr.read_json('out', 'chapters.json')
    facts = pr.read_json('out', 'facts.json')
    fill = bidder_info(pr)
    blanks = pr.read_json('out', 'blanks.json', default=[])
    known = known_brackets(pr)
    chapters = chapter_fills(pr, bodies, fill, blanks, known)
    outdir = pr.p('out', 'docx')
    outdir.mkdir(parents=True, exist_ok=True)
    stamp = watermark.now()
    doc = _book(pr, ol, chapters, facts, fill, known, '响应文件', stamp=stamp)
    file = outdir / ('响应文件.docx' if final else '响应文件草稿.docx')
    files = [(doc, file)]
    retired = []
    if chapter_draft:
        c = next(c for v in ol['volumes'] for c in v['chapters'] if c['id'] == chapter_draft)
        single = _new_document()
        _chapter_content(single, pr, c, 1, chapters, stamp)
        _annotate_blanks(single, single, known, credentials.self_signed(pr))
        files.append((single, outdir / '章节' / (chapter_draft + '.docx')))
    if books is not None:
        dest = outdir / ('终稿' if final else '草稿')
        by_id = {c['id']: c for v in ol['volumes'] for c in v['chapters']}
        manifest = []
        refs = References()
        for book in books:
            one = {'volumes': [{'name': book['title'], 'chapters': [by_id[n] for n in book['ids']]}]}
            part = _book(pr, one, chapters, facts, fill, known, book['title'], book['mark'], stamp=stamp, references=refs)
            name = book['title'] + '.docx'
            files.append((part, dest / name))
            manifest.append({'file': name, 'ids': book['ids']})
        refs.finish(stamp)
        files.extend([(doc, dest / '电子版（合一）.docx'), (checklist, dest / '递交清单.md')])
        manifest.extend([{'file': '电子版（合一）.docx'}, {'file': '递交清单.md'}])
        # 只归档上一次清单列出、本次不再生成的纸册，保留用户另外放入的文件。
        from .library import component
        keep = {row['file'] for row in manifest}
        for row in pr.read_json('out', 'docx', dest.name, 'files.json', default=[]):
            name = component(row['file'])
            old = dest / name
            if ('ids' in row and name not in keep and name.endswith('.docx')
                    and old.is_file() and not old.is_symlink() and old not in retired):
                retired.append(old)
        for entry in manifest:
            if entry['file'].endswith('.docx'):
                entry['watermark'] = stamp
        files.append((json.dumps(manifest, ensure_ascii=False), dest / 'files.json'))
        _write_pending(pr, ol, chapters)
    times = pr.read_json('out', 'docx', 'watermarks.json', default={})
    times.update({path.relative_to(outdir).as_posix(): stamp for _, path in files if path.suffix == '.docx'})
    files.append((json.dumps(times, ensure_ascii=False), outdir / 'watermarks.json'))
    _publish_documents(files, retired)
    return file


def _write_pending(pr, ol, chapters):
    # 待补信息清单
    titles = {c['id']: c['title'] for v in ol['volumes'] for c in v['chapters']}
    holes, left_blank = set(), set()
    for cid, chapter in chapters.items():
        for slots in chapter.slots.values():
            for slot in slots:
                if not (slot.pending or slot.blank):
                    continue
                label = slot.field
                if slot.key in chapter.cells:
                    _, table, row, column, *_ = slot.key.split(':')
                    label = f'{titles.get(cid, cid)} · 表 {table} / 行 {row} / 列 {column} · {slot.field}'
                (left_blank if slot.blank else holes).add(label)
    from .compose import gaps
    authored = gaps(pr)
    pr.write_text('# 待补信息\n\n文中仍为【占位】的内容（在补填页填写后重新合册，或在 Word 里直接修改）：\n\n'
                  + '\n'.join(f'- {h}' for h in sorted(holes)) + '\n'
                  + ('\n## 已标为留空\n\n' + '\n'.join(f'- {h}' for h in sorted(left_blank)) + '\n' if left_blank else '')
                  + ('\n## 没有企业资料依据、由 AI 撰写的节\n\n请重点核对这些节里的做法和承诺：\n\n'
                     + '\n'.join(f'- {g}' for g in authored) + '\n' if authored else ''),
                  'out', 'views', '13-待补信息.md')


def _update_fields():
    el = OxmlElement('w:updateFields')
    el.set(qn('w:val'), 'true')
    return el
