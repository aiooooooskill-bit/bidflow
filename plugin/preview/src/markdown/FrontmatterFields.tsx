/**
 * 复制自 DSH 官方 ui-sidebar-documentpreview/src/client/markdown/frontmatter-fields.tsx（MIT，commit da0d984）。
 * Markdown 开头的 YAML 元信息渲染成“键 · 值”字段表；不是键值映射或 YAML 有误时显示原文。
 * 改动：CSS Module 换成 bf-pv- 前缀的普通类名；官方懒加载改为直接引入（插件为单文件打包）。
 */
import { useMemo, type ReactNode } from 'react'
import { isMap, isNode, isScalar, parseDocument } from 'yaml'

interface FrontmatterField {
  key: string
  value: string
  block: boolean
}

function parseFields(source: string): readonly FrontmatterField[] | undefined {
  const parsed = parseDocument(source)
  if (parsed.errors.length > 0) return undefined
  if (parsed.contents === null) return []
  if (!isMap(parsed.contents)) return undefined
  return parsed.contents.items.map(({ key, value }) => ({
    key: nodeText(source, key),
    value: nodeText(source, value),
    block: isNode(value) && !isScalar(value),
  }))
}

// 字符串显示解析后的值；其他节点保留原写法（如 1.0 不变成 1，别名不展开），与官方一致。
function nodeText(source: string, node: unknown): string {
  if (isScalar(node) && typeof node.value === 'string') return node.value.trimEnd()
  if (!isNode(node)) return ''
  const [start, end] = node.range ?? [0, 0]
  const indent = start - source.lastIndexOf('\n', start - 1) - 1
  return source.slice(start, end).replace(new RegExp(`\\n {0,${indent}}`, 'gu'), '\n').trimEnd()
}

export function FrontmatterFields({ source }: { source: string }): ReactNode {
  const fields = useMemo(() => parseFields(source), [source])
  if (fields === undefined) return <pre className="bf-pv-md-frontmatter-source">{source}</pre>
  if (fields.length === 0) return null
  return (
    <dl className="bf-pv-md-fields">
      {fields.map((field, index) => (
        <div key={index} className="bf-pv-md-field">
          <dt className="bf-pv-md-field-key">{field.key}</dt>
          <dd className={field.block ? 'bf-pv-md-field-block' : 'bf-pv-md-field-value'}>{field.value}</dd>
        </div>
      ))}
    </dl>
  )
}
