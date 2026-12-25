"""只在输出边界合成水印。PDF 按页栅格化，原件不写回。"""
from datetime import datetime
from io import BytesIO
from pathlib import Path
import math

from PIL import Image, ImageDraw, ImageFont, ImageOps, PngImagePlugin
import pypdfium2 as pdfium

from . import library


def now():
    return datetime.now().strftime('%Y-%m-%d %H:%M')


def label(stamp):
    return '仅限招投标使用 ' + stamp


def source(path):
    path = Path(path).resolve()
    if path.is_relative_to(library.LIBRARY):
        return path.relative_to(library.LIBRARY).parts[0]
    return ''


def protected(path):
    return source(path) in ('资质', '财务', '人员', '业绩', '代表证件', '授权代表', '人员待归')


def raster(path, page=1):
    if path.suffix.lower() == '.pdf':
        with pdfium.PdfDocument(path) as document:
            return document[page-1].render(scale=2.2).to_pil().convert('RGB')
    with Image.open(path) as raw:
        image = ImageOps.exif_transpose(raw).convert('RGBA')
        paper = Image.new('RGB', image.size, 'white')
        paper.paste(image, mask=image.getchannel('A'))
        return paper


def paint(image, stamp):
    width, height = image.size
    size = max(1, min(width // 44, height // 18))
    font = ImageFont.truetype('/System/Library/Fonts/STHeiti Light.ttc', size)
    text = label(stamp)
    side = math.ceil(math.hypot(width, height))
    mask = Image.new('L', (side, side))
    draw = ImageDraw.Draw(mask)
    step = math.ceil(font.getlength(text)) + size * 4
    for i, y in enumerate(range(side // 2 % (size * 6), side, size * 6)):
        start = side // 2 - (i % 2) * step // 2
        for x in range(start % step - step, side + step, step):
            draw.text((x, y), text, font=font, anchor='mm', fill=43)
    left, top = (side - width) // 2, (side - height) // 2
    mask = mask.rotate(28, Image.Resampling.BICUBIC).crop((left, top, left + width, top + height))
    image.paste((66, 76, 90), mask=mask)
    return image


def png(image, stamp):
    buffer = BytesIO()
    meta = PngImagePlugin.PngInfo()
    meta.add_itxt('Watermark', label(stamp))
    image.save(buffer, 'PNG', pnginfo=meta)
    buffer.seek(0)
    return buffer


def word_image(path, number, stamp):
    if not protected(path):
        return str(path)
    return png(paint(raster(path, number), stamp), stamp)


def download(path, output, thumbnail=False):
    stamp = now()
    if not protected(path):
        raise ValueError('请选择资料库扫描件。')
    if thumbnail or path.suffix.lower() != '.pdf':
        image = raster(path)
        if thumbnail:
            image.thumbnail((460, 460))
        output.write_bytes(png(paint(image, stamp), stamp).getvalue())
        return dict(mime='image/png', ext='.png')
    with pdfium.PdfDocument(path) as doc:
        for i, page in enumerate(doc):
            image = paint(page.render(scale=2.2).to_pil().convert('RGB'), stamp)
            image.save(output, 'PDF', append=i > 0, resolution=158.4, quality=94)
    return dict(mime='application/pdf', ext='.pdf')
