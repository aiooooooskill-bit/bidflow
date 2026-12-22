"""Word 招标文件 → 条款单元。

只依据文档自身的结构信息（大纲级别、标题样式、自动编号、表格），
不依据任何具体标题或关键词。
"""
from __future__ import annotations

import re
from io import BytesIO
from zipfile import ZipFile
from . import office
from docx import Document
from docx.oxml.ns import qn

W = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
MC = '{http://schemas.openxmlformats.org/markup-compatibility/2006}'


# ---------- 自动编号 ----------

_CN = '零一二三四五六七八九'


def _cn(n: int) -> str:
    if n < 10:
        return _CN[n]
    if n < 20:
        return '十' + (_CN[n % 10] if n % 10 else '')
    if n < 100:
        return _CN[n // 10] + '十' + (_CN[n % 10] if n % 10 else '')
    return str(n)


def _roman(n: int) -> str:
    vals = [(1000, 'm'), (900, 'cm'), (500, 'd'), (400, 'cd'), (100, 'c'), (90, 'xc'),
            (50, 'l'), (40, 'xl'), (10, 'x'), (9, 'ix'), (5, 'v'), (4, 'iv'), (1, 'i')]
    out = ''
    for v, s in vals:
        while n >= v:
            out += s
            n -= v
    return out


def _fmt(n: int, kind: str) -> str:
    if kind in ('chineseCounting', 'chineseCountingThousand', 'chineseLegalSimplified', 'ideographDigital'):
        return _cn(n)
    if kind == 'ideographTraditional':
        return '甲乙丙丁戊己庚辛壬癸'[(n - 1) % 10]
    if kind == 'lowerLetter':
        return chr(96 + (n - 1) % 26 + 1)
    if kind == 'upperLetter':
        return chr(64 + (n - 1) % 26 + 1)
    if kind == 'lowerRoman':
        return _roman(n)
    if kind == 'upperRoman':
        return _roman(n).upper()
    if kind == 'decimalEnclosedCircle' or kind == 'decimalEnclosedCircleChinese':
        return chr(0x2460 + n - 1) if 1 <= n <= 20 else str(n)
    if kind == 'decimalFullWidth':
        return ''.join(chr(ord(c) + 0xFEE0) for c in str(n))
    if kind == 'decimalZero':
        return f'{n:02d}'
    if kind in ('bullet', 'none'):
        return ''
    return str(n)


class Numbering:
    def __init__(self, doc):
        self.levels = {}   # numId -> {ilvl: (start, fmt, text)}
        self.lists = {}    # numId -> abstractNumId，同一抽象列表的各实例连续编号
        self.restarts = set()   # 尚未生效的 (numId, ilvl) 重新起编
        self.counters = {}
        try:
            root = doc.part.numbering_part.element
        except Exception:
            return
        abstract = {}
        for a in root.findall(W + 'abstractNum'):
            lv = {}
            for l in a.findall(W + 'lvl'):
                i = int(l.get(W + 'ilvl'))
                start = l.find(W + 'start')
                fmt = l.find(W + 'numFmt')
                txt = l.find(W + 'lvlText')
                lv[i] = (int(start.get(W + 'val')) if start is not None else 1,
                         fmt.get(W + 'val') if fmt is not None else 'decimal',
                         txt.get(W + 'val') if txt is not None else '')
            abstract[a.get(W + 'abstractNumId')] = lv
        for n in root.findall(W + 'num'):
            ref = n.find(W + 'abstractNumId')
            lv = dict(abstract.get(ref.get(W + 'val'), {})) if ref is not None else {}
            for o in n.findall(W + 'lvlOverride'):
                i = int(o.get(W + 'ilvl'))
                so = o.find(W + 'startOverride')
                if so is not None and i in lv:
                    s, f, t = lv[i]
                    lv[i] = (int(so.get(W + 'val')), f, t)
                    self.restarts.add((n.get(W + 'numId'), i))
            self.levels[n.get(W + 'numId')] = lv
            self.lists[n.get(W + 'numId')] = ref.get(W + 'val') if ref is not None else None

    def label(self, num_id: str, ilvl: int) -> str:
        lv = self.levels.get(num_id)
        if not lv or ilvl not in lv:
            return ''
        cnt = self.counters.setdefault(self.lists[num_id], {})
        start, fmt, text = lv[ilvl]
        if (num_id, ilvl) in self.restarts:
            self.restarts.remove((num_id, ilvl))
            cnt.pop(ilvl, None)
        cnt[ilvl] = cnt.get(ilvl, start - 1) + 1
        for deeper in [k for k in cnt if k > ilvl]:
            del cnt[deeper]
        if fmt == 'bullet' or not text:
            return ''

        def sub(m):
            i = int(m.group(1)) - 1
            if i not in lv:
                return ''
            s, f, _ = lv[i]
            return _fmt(cnt.get(i, s), f)
        return re.sub(r'%(\d)', sub, text)


# ---------- 样式继承 ----------

def _style_attr(style, getter):
    seen = 0
    while style is not None and seen < 20:
        v = getter(style.element)
        if v is not None:
            return v
        style = style.base_style
        seen += 1
    return None


def _outline_from_ppr(el):
    ppr = el.find(W + 'pPr')
    if ppr is None:
        return None
    o = ppr.find(W + 'outlineLvl')
    return int(o.get(W + 'val')) if o is not None else None


def _numpr_from_ppr(el):
    ppr = el.find(W + 'pPr')
    if ppr is None:
        return None
    np_ = ppr.find(W + 'numPr')
    if np_ is None:
        return None
    nid = np_.find(W + 'numId')
    il = np_.find(W + 'ilvl')
    if nid is None:
        return None
    return nid.get(W + 'val'), int(il.get(W + 'val')) if il is not None else 0


def _para_text(p_el) -> str:
    out = []
    for node in p_el.iter():
        tag = node.tag
        if tag == W + 't':
            out.append(node.text or '')
        elif tag == W + 'tab':
            out.append(' ')
        elif tag in (W + 'br', W + 'cr'):
            out.append(' ')
    return re.sub(r'[ 　\t]+', ' ', ''.join(out)).strip()


# ---------- 主流程 ----------

_BLIP = '{http://schemas.openxmlformats.org/drawingml/2006/main}blip'
_REMBED = '{http://schemas.openxmlformats.org/officeDocument/2006/relationships}embed'


_OLE = '{urn:schemas-microsoft-com:office:office}OLEObject'


def _select_content(body):
    """同一个 Word 对象的不同表示只展开一次，保留各个独立文本框。"""
    for group in reversed(list(body.iter(MC + 'AlternateContent'))):
        branches = [b for b in group if b.tag in (MC + 'Choice', MC + 'Fallback')]
        if not branches:
            continue
        branch = next((b for b in branches if next(b.iter(W + 't', _BLIP, _OLE), None) is not None), branches[0])
        parent = group.getparent()
        index = parent.index(group)
        parent[index:index + 1] = list(branch)


def _cell_paragraphs(node):
    # 外层段落已读取嵌入文本框中的文字。
    for child in node:
        if child.tag == W + 'p':
            yield child
        else:
            yield from _cell_paragraphs(child)


def _table_children(node, tag):
    """表格的行或单元格，包括放在内容控件里的。"""
    for child in node:
        if child.tag == tag:
            yield child
        elif child.tag in (W + 'sdt', W + 'sdtContent', W + 'customXml'):
            yield from _table_children(child, tag)


def parse(path: str, images_dir=None, *, embedded_dir=None, prefix='') -> list[dict]:
    """images_dir 为空时只出文字和表格（招标文件解析用）；给了目录时，正文里的图片另存到该目录，
    并在原位置插入 kind='img' 的单元（企业资料入库用）。"""
    with ZipFile(path) as archive:
        office.check_archive(archive)
    return _parse_document(Document(path), images_dir, embedded_dir, prefix, [0])


def _parse_document(doc, images_dir, embedded_dir, prefix, counter, depth=0):
    _select_content(doc.element.body)
    saved = {}

    def object_rows(obj):
        """外链、空对象及损坏对象都占据原来的位置。"""
        error = {'kind': 'p', 'level': None, 'text': '嵌入对象无法读取，请打开原文核对。'}
        part = doc.part.related_parts.get(obj.get(qn('r:id')))
        if not part or depth >= 4:
            return [error]
        try:
            kind, ext, data = office.unpack(part.blob)
            counter[0] += 1
            filename = f'{prefix}嵌入{counter[0]:03d}.{ext}'
            stream = BytesIO(data)
            rows = (office.xlsx(stream) if kind == 'Excel' else
                    _parse_document(Document(stream), None, embedded_dir, prefix, counter, depth + 1))
            if not rows:
                return [error]
            if embedded_dir:
                embedded_dir.mkdir(exist_ok=True, parents=True)
                target = embedded_dir / filename
                if target.is_symlink():
                    raise ValueError('嵌入件不能是符号链接。')
                target.write_bytes(data)
            for row in rows:
                row.setdefault('source', {'embedded': kind, 'asset': filename})
            return rows
        except Exception:
            # 单个对象损坏时保留出处，后续正文仍要解析。
            return [error]

    def is_object(node):
        return node.tag == _OLE or node.tag == W + 'object' and node.find('.//' + _OLE) is None

    def objects(el):
        for node in el.iter(W + 'object', _OLE):
            if is_object(node):
                yield from object_rows(node)

    def paragraph(el):
        # 行内对象两侧的文字分开保留，避免读完下文才插入嵌入件。
        text = []
        for node in el.iter(W + 't', W + 'tab', W + 'br', W + 'cr', W + 'object', _OLE):
            if node.tag == W + 'object' and not is_object(node):
                continue
            if is_object(node):
                yield ''.join(text)
                text.clear()
                yield object_rows(node)
            else:
                text.append((node.text or '') if node.tag == W + 't' else ' ')
        yield ''.join(text)

    def images(p_el):
        out = []
        for b in p_el.iter(_BLIP):
            rid = b.get(_REMBED)
            part = doc.part.related_parts.get(rid) if rid else None
            if part is None:
                continue
            if rid not in saved:
                ext = part.partname.ext or 'png'
                name = f'img{len(saved) + 1:03d}.{ext}'
                (images_dir / name).write_bytes(part.blob)
                saved[rid] = name
            out.append({'kind': 'img', 'text': '', 'level': None, 'file': saved[rid]})
        return out

    numbering = Numbering(doc)
    styles = {s.style_id: s for s in doc.styles if hasattr(s, 'style_id')}
    units: list[dict] = []
    table_no = 0

    def para_info(p_el):
        ppr = p_el.find(W + 'pPr')
        sid = None
        if ppr is not None and ppr.find(W + 'pStyle') is not None:
            sid = ppr.find(W + 'pStyle').get(W + 'val')
        style = styles.get(sid) if sid else None
        name = style.name if style is not None else ''
        level = _outline_from_ppr(p_el)
        if level is None and style is not None:
            level = _style_attr(style, _outline_from_ppr)
            if level is None:
                m = re.match(r'(?i)heading (\d)$', name)
                if m:
                    level = int(m.group(1)) - 1
        if level is not None and level >= 9:
            level = None
        num = _numpr_from_ppr(p_el)
        if num is None and style is not None:
            num = _style_attr(style, _numpr_from_ppr)
        return name, level, num

    def walk(parent):
        nonlocal table_no
        for el in parent.iterchildren():
            if el.tag == W + 'sdt':
                c = el.find(W + 'sdtContent')
                if c is not None:
                    walk(c)
            elif el.tag == W + 'p':
                name, level, num = para_info(el)
                label = numbering.label(*num) if num and num[0] != '0' else ''
                if name.lower().startswith('toc'):
                    continue
                for piece in paragraph(el):
                    if isinstance(piece, list):
                        units.extend(piece)
                        continue
                    text = re.sub(r'[ 　\t]+', ' ', piece).strip()
                    if not text:
                        continue
                    if label and not text.startswith(label):
                        text = f'{label} {text}' if not label.endswith(('、', '.', '．', '）', ')')) else label + text
                    unit = {'kind': 'p', 'text': text, 'level': level}
                    boxes = [_para_text(box) for box in el.iter(W + 'txbxContent')]
                    # 只记录独立成段的并列框。段内另有正文时保留完整段落。
                    if len(boxes) > 1 and all(boxes) and ''.join(boxes) == text:
                        unit['boxes'] = boxes
                    units.append(unit)
                    level, label = None, ''
                if images_dir is not None:
                    units.extend(images(el))
            elif el.tag == W + 'tbl':
                table_no += 1
                rows = _table_children(el, W + 'tr')
                header = None
                for ri, tr in enumerate(rows):
                    cells = []
                    for tc in _table_children(tr, W + 'tc'):
                        t = ' '.join(filter(None, (_para_text(p) for p in _cell_paragraphs(tc))))
                        cells.append(t)
                    if not any(cells):
                        units.extend(objects(tr))
                        continue
                    text = ' | '.join(c if c else '·' for c in cells)
                    if header is None:
                        header = text
                        units.append({'kind': 'row', 'text': text, 'level': None, 'table': table_no, 'row': ri + 1, 'header_row': True})
                    else:
                        units.append({'kind': 'row', 'text': text, 'level': None, 'table': table_no, 'row': ri + 1, 'header': header})
                    units.extend(objects(tr))
                # 图片排在整张表之后，避免把一张表拆成几段。
                if images_dir is not None:
                    units.extend(images(el))

    walk(doc.element.body)
    return units


def structure(units: list[dict], max_chapter: int = 150) -> list[dict]:
    """给单元编号、标题路径、承接句，并按结构切出章（附上下文的单位）。"""
    stack: list[tuple[int, str]] = []
    lead = None
    for i, u in enumerate(units, 1):
        u['id'] = f'U{i:04d}'
        if u['level'] is not None:
            while stack and stack[-1][0] >= u['level']:
                stack.pop()
            u['path'] = [t for _, t in stack]
            stack.append((u['level'], u['text'][:60]))
            lead = None
        else:
            u['path'] = [t for _, t in stack]
            if lead and u['kind'] == 'p':
                u['lead'] = lead
            if u['kind'] == 'p' and re.search(r'[：:]$', u['text']):
                lead = u['text'][:120]
    levels = sorted({u['level'] for u in units if u['level'] is not None})

    def split(seg: list[dict], depth: int) -> list[list[dict]]:
        """按最浅一级标题切；过大的块再按下一级切；过大且无标题可切时按长度切。"""
        if len(seg) <= max_chapter:
            return [seg]
        for L in levels[depth:]:
            parts, cur = [], []
            for u in seg:
                if u['level'] is not None and u['level'] <= L and cur:
                    parts.append(cur)
                    cur = []
                cur.append(u)
            parts.append(cur)
            if len(parts) > 1:
                out = []
                for p in parts:
                    out.extend(split(p, levels.index(L) + 1))
                return out
        return [seg[i:i + max_chapter] for i in range(0, len(seg), max_chapter)]

    pieces = split(units, 0)
    # 相邻的小块合并，直到接近上限，减少只有几段的“章”
    def top(u):
        if levels and u['level'] == levels[0]:
            return u['text'][:60]
        return u['path'][0] if u['path'] else '文首'

    merged: list[list[dict]] = []
    for p in pieces:
        if merged and len(merged[-1]) + len(p) <= max_chapter and top(merged[-1][-1]) == top(p[0]):
            merged[-1].extend(p)
        else:
            merged.append(list(p))
    chapters: list[dict] = []
    for no, seg in enumerate(merged, 1):
        first = seg[0]
        t = top(first)
        title = t if first['text'][:60] == t else f"{t} · {first['text'][:40]}"
        chapters.append({'no': no, 'title': title, 'units': [u['id'] for u in seg]})
        for u in seg:
            u['chapter'] = no
    return chapters
