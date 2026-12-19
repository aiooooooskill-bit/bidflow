type TextItem = { str: string; transform?: number[] }
type PageContent = { items: readonly (TextItem | object)[]; view?: readonly number[] }
type ReadPage = (page: number) => Promise<PageContent>
export type Match = { index: number; length: number }

// 跨文字块和换行匹配，保留每个归一化字符在文字层中的位置。
function mappedText(chunks: readonly string[]) {
  let text = ''
  const positions: { chunk: number; from: number; to: number }[] = []
  chunks.forEach((chunk, index) => {
    let offset = 0
    for (const character of chunk) {
      const normalized = character.normalize('NFKC').replace(/[\s\u00ad\u200b-\u200d\ufeff]/gu, '')
      text += normalized
      for (let i = 0; i < normalized.length; i++) {
        positions.push({ chunk: index, from: offset, to: offset + character.length })
      }
      offset += character.length
    }
  })
  return { text, positions }
}

function paragraphText(text: string) {
  // 原文台账给表格单元格加了分隔符和空单元格占位，PDF 文字层没有这些符号。
  return mappedText([text.split(' | ').filter(cell => cell.trim() !== '·').join('')]).text
}

async function pageText(read: ReadPage, page: number, signal: AbortSignal) {
  signal.throwIfAborted()
  const { items, view } = await read(page)
  signal.throwIfAborted()
  const words = items.filter((item): item is TextItem => 'str' in item && typeof item.str === 'string')
  const first = words.findIndex(item => item.str.trim())
  const label = words[first]
  let skipped = 0
  // PDF 文字流可能先输出页脚的页码，再继续上一页的正文。
  if (view && label?.transform && /^\d+$/u.test(label.str.trim())) {
    const bottom = view[1]!
    const margin = bottom + (view[3]! - bottom) * 0.1
    const next = words.slice(first + 1).find(item => item.str.trim())
    if (label.transform[5]! < margin && (next?.transform?.[5] ?? 0) > margin) {
      skipped = label.str.trim().length
      words.splice(first, 1)
    }
  }
  return { text: mappedText(words.map(item => item.str)).text, skipped }
}

export async function locateParagraph(
  count: number, read: (page: number) => Promise<PageContent['items']>, text: string, signal: AbortSignal,
) {
  return locatePassage(count, async page => ({ items: await read(page) }), [text], signal)
}

function matchPages(offsets: number[], skipped: number[], start: number, end: number) {
  const matches: Record<number, Match> = {}
  let page = 0
  for (let i = 1; i < offsets.length; i++) {
    const from = Math.max(start, offsets[i - 1]!)
    const to = Math.min(end, offsets[i]!)
    if (to <= from) continue
    if (!page) page = i
    matches[i] = { index: from - offsets[i - 1]! + skipped[i - 1]!, length: to - from }
  }
  return { page, matches }
}

function tableAnchors(text: string) {
  if (!text.includes(' | ')) return []
  return text.split(/ \| |(?<=[：:])\s+/u).map(paragraphText).filter(part => part.length > 2)
}

const pageGap = 120

function matchPassage(document: string, needles: string[], paragraphs: string[]) {
  const first = needles[0]!
  const anchors = paragraphs.map((text, i) => {
    const parts = tableAnchors(text)
    // 长单元格可能被页码和重复表头切开，取首尾两小段保留边界。
    return (parts.length ? parts : [needles[i]!]).flatMap(part =>
      part.length > 48 ? [part.slice(0, 24), part.slice(-24)] : [part])
  })
  const opening = anchors[0]![0]!
  let best: { start: number; end: number; hits: number } | undefined
  for (let start = document.indexOf(opening); start !== -1; start = document.indexOf(opening, start + 1)) {
    const full = document.startsWith(first, start)
    let end = start + (full ? first.length : opening.length)
    let allowance = pageGap + (full ? 0 : first.length)
    let hits = 1
    if (needles.length === 1) {
      const tail = anchors[0]!.at(-1)!
      const tailAt = document.indexOf(tail, end)
      if (tail !== opening && tailAt >= 0 && tailAt <= end + allowance) {
        return { start, end: tailAt + tail.length }
      }
    }
    for (let i = 1; i < needles.length; i++) {
      const needle = needles[i]!
      let found = document.indexOf(needle, end)
      let length = needle.length
      const last = i === needles.length - 1
      if (found === -1 || found > end + allowance) {
        const [head, ...rest] = anchors[i]!
        found = document.indexOf(head!, end)
        length = head!.length
        if (last && rest.length && found >= 0 && found <= end + allowance) {
          const tail = rest.at(-1)!
          const tailAt = document.indexOf(tail, found + length)
          if (tailAt < 0 || tailAt > found + needle.length + pageGap) break
          length = tailAt - found + tail.length
        }
      }
      if (found < 0 || found > end + allowance) {
        allowance += needle.length
        if (last) break
        continue
      }
      hits++
      end = found + length
      allowance = pageGap + (length < needle.length ? needle.length : 0)
      if (!last) continue
      if (!full && !anchors[0]!.slice(1).some(part => document.slice(start + opening.length, end).includes(part))) continue
      if (!best || hits > best.hits || (hits === best.hits && end - start < best.end - best.start)) {
        best = { start, end, hits }
      }
    }
  }
  if (!best) return null
  const { start, end } = best
  let finish = end
  // 跨页表格有时在最后一行之后输出前一行的剩余单元格。
  for (const paragraph of paragraphs) {
    for (const part of tableAnchors(paragraph)) {
      if (document.slice(start, end).includes(part)) continue
      const offset = document.slice(end, end + pageGap + part.length).indexOf(part)
      if (offset >= 0 && offset <= pageGap) finish = Math.max(finish, end + offset + part.length)
    }
  }
  return { start, end: finish }
}

export async function locatePassage(count: number, read: ReadPage, paragraphs: readonly string[], signal: AbortSignal) {
  const visible: string[] = []
  const needles: string[] = []
  for (const paragraph of paragraphs) {
    const needle = paragraphText(paragraph)
    if (!needle) continue
    visible.push(paragraph)
    needles.push(needle)
  }
  if (!needles.length) return null
  const needle = needles.join('')
  const offsets = [0]
  const skipped: number[] = []
  let document = ''
  for (let page = 1; page <= count; page++) {
    const previousEnd = document.length
    const current = await pageText(read, page, signal)
    document += current.text
    skipped.push(current.skipped)
    offsets.push(document.length)
    const index = document.indexOf(needle, Math.max(0, previousEnd - needle.length + 1))
    if (index !== -1) return matchPages(offsets, skipped, index, index + needle.length)
  }
  // 页码、重复表头和跨页单元格会打断连续字符，按段落顺序重新寻找整处范围。
  const span = matchPassage(document, needles, visible)
  return span ? matchPages(offsets, skipped, span.start, span.end) : null
}

export function rangesForMatch(layer: HTMLElement, match: Match): Range[] {
  const walker = layer.ownerDocument.createTreeWalker(layer, NodeFilter.SHOW_TEXT)
  const nodes: Node[] = []
  while (walker.nextNode()) nodes.push(walker.currentNode)
  const { positions } = mappedText(nodes.map(node => node.textContent ?? ''))
  const start = positions[match.index]
  const end = positions[match.index + match.length - 1]
  if (!start || !end) return []
  const range = layer.ownerDocument.createRange()
  range.setStart(nodes[start.chunk]!, start.from)
  range.setEnd(nodes[end.chunk]!, end.to)
  return [range]
}
