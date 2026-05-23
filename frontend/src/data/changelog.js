import changelogMd from '../../../CHANGELOG.md?raw'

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
  text = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer">$1</a>')
  return text
}

function markdownToHtml(markdown) {
  const lines = markdown.split('\n')
  const html = []
  let paragraph = []
  let listOpen = false
  let inCode = false
  let codeLines = []
  let tableRows = []

  const closeParagraph = () => {
    if (!paragraph.length) return
    html.push(`<p>${inlineMarkdown(paragraph.join(' '))}</p>`)
    paragraph = []
  }

  const closeList = () => {
    if (!listOpen) return
    html.push('</ul>')
    listOpen = false
  }

  const closeTable = () => {
    if (!tableRows.length) return
    const rows = tableRows
      .filter(row => !/^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(row))
      .map(row => row.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(cell => cell.trim()))
    if (rows.length) {
      const [head, ...body] = rows
      html.push('<div class="changelog-table"><table>')
      html.push(`<thead><tr>${head.map(cell => `<th>${inlineMarkdown(cell)}</th>`).join('')}</tr></thead>`)
      html.push(`<tbody>${body.map(row => `<tr>${row.map(cell => `<td>${inlineMarkdown(cell)}</td>`).join('')}</tr>`).join('')}</tbody>`)
      html.push('</table></div>')
    }
    tableRows = []
  }

  for (const rawLine of lines) {
    const line = rawLine.trimEnd()

    if (line.startsWith('```')) {
      closeParagraph()
      closeList()
      closeTable()
      if (inCode) {
        html.push(`<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`)
        inCode = false
        codeLines = []
      } else {
        inCode = true
      }
      continue
    }

    if (inCode) {
      codeLines.push(rawLine)
      continue
    }

    if (!line.trim() || line.trim() === '---') {
      closeParagraph()
      closeList()
      closeTable()
      continue
    }

    if (line.includes('|') && /^\s*\|?.+\|.+\|?\s*$/.test(line)) {
      closeParagraph()
      closeList()
      tableRows.push(line)
      continue
    }

    closeTable()

    const heading = line.match(/^###\s+(.+)$/)
    if (heading) {
      closeParagraph()
      closeList()
      html.push(`<h3>${inlineMarkdown(heading[1])}</h3>`)
      continue
    }

    const bullet = line.match(/^\s*-\s+(.+)$/)
    if (bullet) {
      closeParagraph()
      if (!listOpen) {
        html.push('<ul>')
        listOpen = true
      }
      html.push(`<li>${inlineMarkdown(bullet[1])}</li>`)
      continue
    }

    paragraph.push(line.trim())
  }

  closeParagraph()
  closeList()
  closeTable()
  return html.join('\n')
}

function parseChangelog(markdown) {
  const versionPattern = /^## \[([^\]]+)\] - ([^\n]+)$/gm
  const matches = [...markdown.matchAll(versionPattern)]
  return matches.map((match, index) => {
    const start = match.index + match[0].length
    const end = matches[index + 1]?.index ?? markdown.length
    const body = markdown.slice(start, end).trim()
    return {
      version: match[1],
      date: match[2].replace(/\s+🔒\s+重大更新/, ''),
      badge: match[2].includes('重大更新') ? '重大更新' : '',
      body,
      html: markdownToHtml(body),
      summary: body
        .split('\n')
        .find(line => line.trim().startsWith('- '))
        ?.replace(/^\s*-\s+/, '')
        ?.replace(/\*\*/g, '')
        ?.replace(/`/g, '') || '版本功能更新与体验改进'
    }
  })
}

export const changelogVersions = parseChangelog(changelogMd)
