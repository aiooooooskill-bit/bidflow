import { useMemo } from 'react'
import { parseGfm } from './parse.ts'
import { renderMarkdown } from './render.tsx'
import { splitFrontmatter } from './frontmatter.ts'
import { FrontmatterFields } from './FrontmatterFields.tsx'

export function MarkdownBody({ data }) {
  const content = useMemo(() => {
    const text = new TextDecoder().decode(data)
    const frontmatter = splitFrontmatter(text)
    return { frontmatter, body: renderMarkdown(parseGfm(frontmatter?.body ?? text)) }
  }, [data])
  return <article className="bf-pv-markdown">
    {content.frontmatter?.source !== undefined && <div className="bf-pv-md-frontmatter" data-document-frontmatter>
      <FrontmatterFields source={content.frontmatter.source} />
    </div>}
    {content.body}
  </article>
}
