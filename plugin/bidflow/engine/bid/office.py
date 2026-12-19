"""读取 Office 文件中的复合文档流和工作表，不执行公式或外部链接。"""
from __future__ import annotations

import posixpath
import re
import struct
from io import BytesIO
from xml.etree import ElementTree as ET
from zipfile import ZipFile

MAX_EXPANDED = 256 * 1024 * 1024
END = 0xfffffffe


def check_archive(archive):
    if sum(item.file_size for item in archive.infolist()) > MAX_EXPANDED:
        raise ValueError('文档解压后过大，请拆分文件。')


def package(blob):
    """沿 FAT / MiniFAT 读取 Package，不能把物理扇区当成连续的 ZIP。"""
    if blob.startswith(b'PK\x03\x04'):
        return blob
    if not blob.startswith(bytes.fromhex('d0cf11e0a1b11ae1')):
        raise ValueError('不是复合文档')

    def uint(off, data=blob):
        return struct.unpack_from('<I', data, off)[0]

    shift, mini = struct.unpack_from('<HH', blob, 30)
    if shift not in (9, 12) or mini != 6:
        raise ValueError('扇区尺寸无效')
    size = 1 << shift
    count = len(blob) // size - 1

    def sector(i):
        if i >= count:
            raise ValueError('扇区越界')
        return blob[(i + 1) * size:(i + 2) * size]

    def ints(data):
        return [n[0] for n in struct.iter_unpack('<I', data)]

    difat = ints(blob[76:512])
    tail = uint(68)
    seen = set()
    for _ in range(uint(72)):
        if tail in seen:
            raise ValueError('重复扇区')
        seen.add(tail)
        block = ints(sector(tail))
        difat.extend(block[:-1])
        tail = block[-1]
    ids = difat[:uint(44)]
    if len(set(ids)) != len(ids) or len(ids) > 1 + count // (size // 4):
        raise ValueError('分配表无效')
    fat = ints(b''.join(map(sector, ids)))

    def chain(i, length=None, table=fat, read=sector):
        out = bytearray()
        used = set()
        while i != END and (length is None or len(out) < length):
            if i in used or i >= len(table) or len(out) >= MAX_EXPANDED:
                raise ValueError('损坏的复合文档流')
            used.add(i)
            out.extend(read(i))
            i = table[i]
        if length is not None and len(out) < length:
            raise ValueError('复合文档流不完整')
        return bytes(out[:length])

    directory = chain(uint(48))
    streams = {}
    for off in range(0, len(directory), 128):
        row = directory[off:off + 128]
        if row[66] in (2, 5):
            name = row[:64].decode('utf-16le').rstrip('\0')
            streams[name.casefold()] = uint(116, row), uint(120, row)
    start, length = streams['package']
    if length >= uint(56):
        return chain(start, length)
    pool = chain(*streams['root entry'])
    return chain(start, length, ints(chain(uint(60))), lambda i: pool[64*i:64*i+64])


def _coord(ref):
    match = re.fullmatch(r'([A-Z]+)([1-9]\d*)', ref)
    if not match:
        raise ValueError('工作表坐标无效')
    col = 0
    for char in match[1]:
        col = col * 26 + ord(char) - 64
    row = int(match[2])
    if col > 16384 or row > 1048576:
        raise ValueError('工作表坐标超出范围')
    return row, col


def _rich(el):
    return ''.join(node.text or '' for node in el.iterfind('.//{*}t')).strip()


def _rows(sheet, strings):
    cells = {}
    for ri, row in enumerate(sheet.iterfind('{*}sheetData/{*}row'), 1):
        for ci, cell in enumerate(row.findall('{*}c'), 1):
            r, c = _coord(cell.get('r')) if 'r' in cell.attrib else (int(row.get('r', ri)), ci)
            value = cell.findtext('{*}v', '').strip()
            kind = cell.get('t')
            if kind == 's' and value:
                value = strings[int(value)]
            elif kind == 'inlineStr':
                value = _rich(cell)
            elif kind == 'b':
                value = {'1': 'TRUE', '0': 'FALSE'}.get(value, value)
            elif not value and cell.findtext('{*}f'):
                value = '=' + cell.findtext('{*}f')
            if value:
                cells.setdefault(r, {})[c] = value
    # 展开合并区域，让每行在分批送读时也保留所属分类。
    budget = 2_000_000
    for merge in sheet.iterfind('{*}mergeCells/{*}mergeCell'):
        (r, c), (bottom, right) = map(_coord, merge.get('ref').split(':'))
        value = cells.get(r, {}).get(c)
        if value:
            budget -= (bottom-r+1) * (right-c+1)
            if budget < 0:
                raise ValueError('工作表合并范围过大')
            for i in range(r, bottom+1):
                cells.setdefault(i, {}).update(dict.fromkeys(range(c, right+1), value))
    width = max((max(row) for row in cells.values()), default=0)
    if len(cells) * width > 4_000_000:
        raise ValueError('工作表过大，请拆分文件。')
    length = 0
    for index, row in sorted(cells.items()):
        length += sum(map(len, row.values()))
        if length > MAX_EXPANDED:
            raise ValueError('工作表内容过大')
        yield index, ' | '.join(row.get(i, '·') for i in range(1, width+1))


def xlsx(file):
    units = []
    with ZipFile(file) as archive:
        check_archive(archive)

        def xml(name):
            return ET.fromstring(archive.read(name))

        strings = [_rich(item) for item in xml('xl/sharedStrings.xml')] if 'xl/sharedStrings.xml' in archive.namelist() else []
        links = {link.get('Id'): link.get('Target') for link in xml('xl/_rels/workbook.xml.rels')
                 if link.get('TargetMode') != 'External' and link.get('Type', '').endswith('/worksheet')}
        for no, tab in enumerate(xml('xl/workbook.xml').iterfind('{*}sheets/{*}sheet'), 1):
            rid = next((v for k, v in tab.attrib.items() if k.endswith('}id')), None)
            if rid not in links:
                continue
            target = posixpath.normpath(posixpath.join('xl', links[rid])).lstrip('/')
            header = None
            for row, text in _rows(xml(target), strings):
                units.append(dict(kind='row', level=None, table=no, row=row, text=text, sheet=tab.get('name'),
                                  **({'header': header} if header else {'header_row': True})))
                header = header or text
    return units


def unpack(blob):
    data = package(blob)
    with ZipFile(BytesIO(data)) as archive:
        check_archive(archive)
        if 'xl/workbook.xml' in archive.namelist():
            return 'Excel', 'xlsx', data
        if 'word/document.xml' in archive.namelist():
            return 'Word', 'docx', data
    raise ValueError('暂不支持的嵌入对象')
