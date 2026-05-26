import securityDesignMd from '../../../docs/kanlite-security-design-2026-05-22.md?raw'
import useGuideMd from '../../../docs/kanlite-simple-use-guide-2026-05-26.md?raw'

const securitySlug = 'kanlite-security-design-2026-05-22'
const useGuideSlug = 'kanlite-simple-use-guide-2026-05-26'

function escapeHtml(value) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

function inlineMarkdown(value) {
  let text = escapeHtml(value)
  text = text.replace(/`([^`]+)`/g, '<code>$1</code>')
  text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  return text
}

export function markdownToHtml(markdown) {
  const lines = markdown.split('\n')
  const html = []
  let paragraph = []
  let listType = null
  let inCode = false
  let codeLang = ''
  let codeLines = []

  const closeParagraph = () => {
    if (!paragraph.length) return
    html.push(`<p>${inlineMarkdown(paragraph.join(' '))}</p>`)
    paragraph = []
  }

  const closeList = () => {
    if (!listType) return
    html.push(`</${listType}>`)
    listType = null
  }

  const openList = (type) => {
    if (listType === type) return
    closeList()
    listType = type
    html.push(`<${type}>`)
  }

  for (const rawLine of lines) {
    const line = rawLine.trimEnd()

    if (line.startsWith('```')) {
      closeParagraph()
      closeList()
      if (inCode) {
        html.push(`<pre><code class="language-${escapeHtml(codeLang)}">${escapeHtml(codeLines.join('\n'))}</code></pre>`)
        inCode = false
        codeLang = ''
        codeLines = []
      } else {
        inCode = true
        codeLang = line.slice(3).trim()
      }
      continue
    }

    if (inCode) {
      codeLines.push(rawLine)
      continue
    }

    if (!line.trim()) {
      closeParagraph()
      closeList()
      continue
    }

    if (line === '---') {
      closeParagraph()
      closeList()
      html.push('<hr>')
      continue
    }

    const image = line.match(/^!\[([^\]]*)\]\(([^)]+)\)$/)
    if (image) {
      closeParagraph()
      closeList()
      html.push(`<figure class="article-image"><img src="${escapeHtml(image[2])}" alt="${escapeHtml(image[1])}" loading="lazy"></figure>`)
      continue
    }

    const heading = line.match(/^(#{1,3})\s+(.+)$/)
    if (heading) {
      closeParagraph()
      closeList()
      const level = heading[1].length
      html.push(`<h${level}>${inlineMarkdown(heading[2])}</h${level}>`)
      continue
    }

    if (line.startsWith('> ')) {
      closeParagraph()
      closeList()
      html.push(`<blockquote>${inlineMarkdown(line.slice(2))}</blockquote>`)
      continue
    }

    const bullet = line.match(/^-\s+(.+)$/)
    if (bullet) {
      closeParagraph()
      openList('ul')
      html.push(`<li>${inlineMarkdown(bullet[1])}</li>`)
      continue
    }

    const ordered = line.match(/^\d+\.\s+(.+)$/)
    if (ordered) {
      closeParagraph()
      openList('ol')
      html.push(`<li>${inlineMarkdown(ordered[1])}</li>`)
      continue
    }

    paragraph.push(line.trim())
  }

  closeParagraph()
  closeList()

  return html.join('\n')
}

export const blogPosts = [
  {
    slug: useGuideSlug,
    title: 'KanLite 简单使用教程',
    date: '2026-05-26',
    category: '使用教程',
    readingMinutes: 5,
    cover: '/blog/kanlite-use-guide/board-columns.png',
    excerpt: '第一次使用 KanLite？从创建项目、添加任务卡片、编辑详情，到开启第一个 Sprint，快速建立自己的推进节奏。',
    tags: ['入门教程', '看板', '任务管理', 'Sprint'],
    content: useGuideMd
  },
  {
    slug: securitySlug,
    title: 'KanLite 安全设计方案：把隐私保护放在产品架构的第一层',
    date: '2026-05-22',
    category: '安全设计',
    readingMinutes: 12,
    cover: '/blog/kanlite-security-cover.svg',
    excerpt: '从密码哈希、一人一库、SQLCipher 加密、JWT 鉴权到验证码限流，拆解 KanLite 如何把隐私保护变成默认能力。',
    tags: ['隐私保护', 'SQLCipher', '一人一库', 'JWT'],
    content: securityDesignMd
  }
]
