"""从 XLSX 首张工作表读取花名册，包括共享字符串与 Excel 日期。"""
from datetime import datetime, timedelta
from pathlib import PurePosixPath
import posixpath
import re
from xml.etree import ElementTree as ET
from zipfile import BadZipFile, ZipFile


def first_sheet(path):
    try:
        with ZipFile(path) as book:
            return _read(book)
    except (KeyError, IndexError, OverflowError, StopIteration, ValueError, ET.ParseError, BadZipFile) as error:
        raise ValueError('请选择有效的 .xlsx 花名册。') from error


def _read(book):
    def xml(name):
        entry = book.getinfo(name)
        if entry.file_size > 20 * 1024 * 1024:
            raise ValueError('工作表体积过大。')
        return ET.fromstring(book.read(entry))

    workbook = xml('xl/workbook.xml')
    sheet = workbook.find('{*}sheets/{*}sheet')
    if sheet is None:
        return []
    link = next((value for key, value in sheet.attrib.items() if key.endswith('}id')), None)
    relations = xml('xl/_rels/workbook.xml.rels')
    target = next(item.get('Target') for item in relations if item.get('Id') == link)
    path = posixpath.normpath(target.lstrip('/') if target.startswith('/') else 'xl/' + target)
    if PurePosixPath(path).parts[0] != 'xl':
        raise ValueError('工作表路径无效。')
    strings = []
    if 'xl/sharedStrings.xml' in book.namelist():
        strings = [''.join(t.text or '' for t in item.iterfind('.//{*}t')) for item in xml('xl/sharedStrings.xml')]
    date_styles = set()
    if 'xl/styles.xml' in book.namelist():
        styles = xml('xl/styles.xml')
        custom = {entry.get('numFmtId') for entry in styles.iterfind('{*}numFmts/{*}numFmt')
                  if re.search(r'(?<![a-z])[yd]', re.sub(r'"[^"]*"|\\.', '', entry.get('formatCode', '')), re.I)}
        date_ids = {str(i) for i in (14, 15, 16, 17, 22, 27, 28, 29, 30, 31, 34, 35, 36, 50, 51, 52, 53, 54, 57, 58)}
        date_styles = {str(i) for i, entry in enumerate(styles.iterfind('{*}cellXfs/{*}xf'))
                       if entry.get('numFmtId') in date_ids | custom}
    properties = workbook.find('{*}workbookPr')
    base = datetime(1904, 1, 1) if properties is not None and properties.get('date1904') in ('1', 'true') else datetime(1899, 12, 30)
    rows = []
    for row in xml(path).iterfind('{*}sheetData/{*}row'):
        values = []
        for cell in row.iterfind('{*}c'):
            coordinate = re.match(r'^[A-Z]{1,3}', cell.get('r', ''))
            col = 0
            for char in coordinate[0] if coordinate else '':
                col = col * 26 + ord(char) - 64
            col = col - 1 if col else len(values)
            value = cell.findtext('{*}v', '')
            kind = cell.get('t')
            if kind == 's':
                value = strings[int(value)]
            elif kind == 'inlineStr':
                value = ''.join(t.text or '' for t in cell.iterfind('{*}is//{*}t'))
            elif value and kind in (None, 'n') and cell.get('s') in date_styles:
                value = (base + timedelta(days=float(value))).strftime('%Y-%m')
            elif value and kind == 'd':
                value = value[:7]
            values += [''] * (col + 1 - len(values))
            values[col] = value
        if any(values):
            rows.append(values)
    return rows
