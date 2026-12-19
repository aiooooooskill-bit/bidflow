"""同一次交付内的原件位置。收齐标题、表格和页次后才决定插图与引用。"""
from dataclasses import dataclass

from docx.oxml import OxmlElement
from docx.oxml.ns import qn

from . import intake, library


def _ordered_images(images):
    """合并增量页后去重。合同按识别清单的文件次序和文件内页号排列，随后才是发票。"""
    groups = {}
    for path, page in dict.fromkeys(images):
        # 其他资料逐页保持原位，特别是分格粘贴的证件正反面。
        group = path.parent if path.parent.parent == library.LIBRARY / '业绩' else (path, page)
        groups.setdefault(group, []).append((path, page))
    for group, pages in groups.items():
        if len(pages) > 1:
            case = intake._case(group.name)
            files = [*case['recognition']['files'], *case['invoices']]
            order = {item['file']: i for i, item in enumerate(files)}
            pages.sort(key=lambda pair: (order[pair[0].name], pair[1]))
        yield from pages


@dataclass
class Place:
    anchor: object
    heading: object
    images: list
    priority: int | None
    width: float


class References:
    def __init__(self):
        self.books = []
        self.places = []
        self.tables = {}
        self.links = []

    def add(self, paragraph, heading, images, priority, width=15):
        # 在行内预留位置，后面可能还有其他文字或另一个原件格。
        self.places.append(Place(paragraph.add_run(), heading, images, priority, width))

    def repeated_table(self, doc, heading, rows, following):
        if not heading or len(rows) < 2 or any(
                '【' in s or '\x00' in s or '___' in s for row in rows for s in row):
            return False
        key = tuple(tuple(s.strip() for s in row) for row in rows)
        if not any(s for row in key[1:] for s in row):
            return False
        first = self.tables.setdefault((key, tuple(following)), heading)
        if first is heading:
            return False
        self.links.append((doc.add_paragraph().add_run(), [first]))
        return True

    def _headings(self):
        # 与 assemble._heading_numbering 的九级十进制列表相同。纸册各自从 1 起算。
        index = {}
        for doc, title in self.books:
            counters = []
            for p in doc.paragraphs:
                style = p.style.style_id
                if not style.startswith('Heading') or not style[7:].isdigit():
                    continue
                level = int(style[7:])
                while len(counters) < level - 1:
                    counters.append(1)
                counters[level-1:] = [counters[level-1] + 1 if len(counters) >= level else 1]
                index[p._p] = (doc.part, title, '.'.join(map(str, counters)))
        return index

    def finish(self, stamp):
        from .assemble import _picture, _field
        # 稳定排序保留同一优先级内的招标文件顺序。原件和发票按实际文件及页次独立处理。
        owners = {}
        documents = {}
        for place in sorted((p for p in self.places if p.priority is not None), key=lambda p: p.priority):
            for image in list(place.images):
                # 原位分格的身份证正反面按页定位。其他独立附件的增量页归到首放处。
                first = place if place.priority == 0 else documents.setdefault(image[0], place)
                if image not in owners and first is not place:
                    first.images.append(image)
                owners.setdefault(image, first)
        for place in self.places:
            targets = {}
            anchor = place.anchor
            p = anchor._parent
            count = 0
            for path, page in _ordered_images(place.images):
                first = owners[path, page] if place.priority is not None else place
                if first is not place:
                    if first.heading._p is not place.heading._p:
                        targets[first.heading._p] = first.heading
                    continue
                if not path.is_file():
                    continue
                if count:
                    br = p.add_run()
                    br.add_break()
                    anchor._r.addprevious(br._r)
                _picture(p.part.document, (path, page), stamp, paragraph=p, width=place.width)
                anchor._r.addprevious(p.runs[-1]._r)
                count += 1
            if targets:
                if count:
                    anchor.add_break()
                self.links.append((anchor, list(targets.values())))
        if not self.links:
            return
        numbers = self._headings()
        bookmarks = {}
        for anchor, targets in self.links:
            p = anchor._parent
            anchor.add_text('详见 ')
            for i, target in enumerate(targets):
                part, volume, number = numbers[target._p]
                if i:
                    anchor.add_text('、')
                if p.part is not part:
                    anchor.add_text(f'《{volume}》{number}')
                else:
                    if target._p not in bookmarks:
                        bid = str(len(bookmarks) + 1)
                        name = 'BidProof' + bid
                        bookmarks[target._p] = name
                        start = OxmlElement('w:bookmarkStart')
                        start.set(qn('w:id'), bid)
                        start.set(qn('w:name'), name)
                        target._p.insert(1, start)
                        end = OxmlElement('w:bookmarkEnd')
                        end.set(qn('w:id'), bid)
                        target._p.append(end)
                    _field(p, f" REF {bookmarks[target._p]} \\w \\h ", number, run=anchor)
                anchor.add_text(' ' + target.text)
            anchor.add_text('。')
