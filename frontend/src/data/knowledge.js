const markdownModules = import.meta.glob('../content/scrum/*.md', {
  eager: true,
  query: '?raw',
  import: 'default'
})

const contentBySlug = Object.fromEntries(
  Object.entries(markdownModules).map(([path, content]) => {
    const slug = path.split('/').pop().replace(/\.md$/, '')
    return [slug, content]
  })
)

const coverByCategory = {
  '什么是Scrum？': '/knowledge/scrum-sprint-flow.png',
  Scrum团队: '/knowledge/scrum-master-poster.jpg',
  Scrum事件: '/knowledge/scrum-sprint-flow.png',
  Scrum工件: '/knowledge/scrum-product-backlog.png'
}

const imageMap = {
  'Scrum-Master-Poster.jpg': '/knowledge/scrum-master-poster.jpg',
  'Scrum-Sprint-Review-信息图.png': '/knowledge/scrum-sprint-flow.png',
  'Scrum-Sprint-流程示意图.png': '/knowledge/scrum-sprint-flow.png',
  'Scrum-Daily-Scrum-信息图.png': '/knowledge/scrum-sprint-flow.png',
  'Scrum-Sprint-Planning-信息图.png': '/knowledge/scrum-sprint-flow.png',
  'Scrum-Sprint-Retrospective-信息图.png': '/knowledge/scrum-sprint-flow.png',
  'Scrum-Product-Backlog-示意图.png': '/knowledge/scrum-product-backlog.png',
  'Scrum-Sprint-Backlog-示意图.png': '/knowledge/scrum-sprint-backlog-board.png',
  'Scrum-Sprint-Backlog-看板流程.png': '/knowledge/scrum-sprint-backlog-board.png'
}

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
  text = text.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_, alt, src) => {
    const mapped = imageMap[src] || src
    return `<img src="${escapeHtml(mapped)}" alt="${escapeHtml(alt)}">`
  })
  text = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer">$1</a>')
  text = text.replace(/`([^`]+)`/g, '<code>$1</code>')
  text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  return text
}

function normalizeMarkdown(markdown) {
  return markdown
    .replace(/^---[\s\S]*?---\s*/, '')
    .replace(/^#\s+.+\n+/, '')
    .split('\n')
    .filter(line => !line.trim().startsWith('> 来源'))
    .join('\n')
}

export function markdownToKnowledgeHtml(markdown) {
  const lines = normalizeMarkdown(markdown || '').split('\n')
  const html = []
  let paragraph = []
  let listType = null
  let inCode = false
  let codeLines = []
  let tableRows = []

  const closeParagraph = () => {
    if (!paragraph.length) return
    const text = paragraph.join(' ')
    html.push(`<p>${inlineMarkdown(text)}</p>`)
    paragraph = []
  }

  const closeList = () => {
    if (!listType) return
    html.push(`</${listType}>`)
    listType = null
  }

  const closeTable = () => {
    if (!tableRows.length) return
    const rows = tableRows
      .filter(row => !/^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(row))
      .map(row => row.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(cell => cell.trim()))
    if (rows.length) {
      const [head, ...body] = rows
      html.push('<div class="md-table-wrap"><table>')
      html.push(`<thead><tr>${head.map(cell => `<th>${inlineMarkdown(cell)}</th>`).join('')}</tr></thead>`)
      html.push(`<tbody>${body.map(row => `<tr>${row.map(cell => `<td>${inlineMarkdown(cell)}</td>`).join('')}</tr>`).join('')}</tbody>`)
      html.push('</table></div>')
    }
    tableRows = []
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

    if (!line.trim()) {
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

    if (line === '---') {
      closeParagraph()
      closeList()
      html.push('<hr>')
      continue
    }

    const heading = line.match(/^(#{2,4})\s+(.+)$/)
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
  closeTable()
  return html.join('\n')
}

const articleSummaries = [
  {
    slug: 'what-is-scrum',
    title: '什么是Scrum？',
    category: '什么是Scrum？',
    excerpt: '理解 Scrum 的定义、三大支柱、五大价值观，以及 Scrum 框架的核心构成。',
    readingMinutes: 10
  },
  {
    slug: 'scrum-team',
    title: 'Scrum团队',
    category: 'Scrum团队',
    excerpt: '了解 Scrum 团队的组成、关键特征，以及“责任”与传统“角色”的区别。',
    readingMinutes: 8
  },
  {
    slug: 'product-owner',
    title: '如何定义产品负责人？',
    category: 'Scrum团队',
    excerpt: '产品负责人如何最大化产品价值，如何管理产品目标与产品待办列表。',
    readingMinutes: 7
  },
  {
    slug: 'developers',
    title: '如何定义开发人员？',
    category: 'Scrum团队',
    excerpt: '开发人员在 Scrum 中如何创建产品、管理 Sprint 工作，并对增量负责。',
    readingMinutes: 6
  },
  {
    slug: 'scrum-master',
    title: '如何定义Scrum Master？',
    category: 'Scrum团队',
    excerpt: 'Scrum Master 如何服务团队、产品负责人和组织，并推动 Scrum 有效运作。',
    readingMinutes: 8
  },
  {
    slug: 'sprint',
    title: '什么是 Sprint？',
    category: 'Scrum事件',
    excerpt: 'Sprint 是 Scrum 的工作容器，所有事件和交付都围绕 Sprint 展开。',
    readingMinutes: 6
  },
  {
    slug: 'sprint-planning',
    title: '什么是 Sprint Planning？',
    category: 'Scrum事件',
    excerpt: 'Sprint 计划会如何确定价值、选择待办项，并形成 Sprint 目标与计划。',
    readingMinutes: 6
  },
  {
    slug: 'daily-scrum',
    title: '什么是 Daily Scrum？',
    category: 'Scrum事件',
    excerpt: '每日 Scrum 如何帮助开发人员检视进展，并调整接下来一天的工作计划。',
    readingMinutes: 5
  },
  {
    slug: 'sprint-review',
    title: '什么是 Sprint Review？',
    category: 'Scrum事件',
    excerpt: 'Sprint 评审如何展示成果、收集反馈，并调整产品待办列表。',
    readingMinutes: 6
  },
  {
    slug: 'sprint-retrospective',
    title: '什么是 Sprint Retrospective？',
    category: 'Scrum事件',
    excerpt: 'Sprint 回顾如何帮助团队改进协作方式、流程和完成定义。',
    readingMinutes: 6
  },
  {
    slug: 'scrum-artifacts',
    title: 'Scrum工件',
    category: 'Scrum工件',
    excerpt: '理解 Product Backlog、Sprint Backlog、Increment 以及各自的承诺。',
    readingMinutes: 7
  },
  {
    slug: 'product-backlog',
    title: '什么是 Product Backlog？',
    category: 'Scrum工件',
    excerpt: '产品待办列表如何承载已知工作，并通过精化不断演进。',
    readingMinutes: 8
  },
  {
    slug: 'product-goal',
    title: '什么是产品目标？',
    category: 'Scrum工件',
    excerpt: '产品目标如何为产品待办列表提供长期方向和价值焦点。',
    readingMinutes: 5
  },
  {
    slug: 'sprint-backlog',
    title: '什么是 Sprint Backlog？',
    category: 'Scrum工件',
    excerpt: 'Sprint 待办列表如何组合 Sprint 目标、选定工作和执行计划。',
    readingMinutes: 7
  },
  {
    slug: 'sprint-goal',
    title: '什么是 Sprint 目标？',
    category: 'Scrum工件',
    excerpt: 'Sprint 目标如何帮助团队在短周期内保持共同方向。',
    readingMinutes: 5
  },
  {
    slug: 'increment',
    title: '什么是增量？',
    category: 'Scrum工件',
    excerpt: '增量为什么必须可用，并且必须满足完成的定义。',
    readingMinutes: 5
  },
  {
    slug: 'definition-of-done',
    title: '什么是完成的定义？',
    category: 'Scrum工件',
    excerpt: '完成的定义如何为质量、透明度和可发布性建立共同标准。',
    readingMinutes: 5
  }
]

export const knowledgeGroups = [
  {
    key: 'scrum-intro',
    title: '什么是Scrum？',
    description: '从 Scrum 的定义、支柱、价值观和整体框架建立基础认知。',
    articles: articleSummaries.filter(item => item.category === '什么是Scrum？')
  },
  {
    key: 'scrum-team',
    title: 'Scrum团队',
    description: '理解产品负责人、开发人员和 Scrum Master 的责任边界。',
    articles: articleSummaries.filter(item => item.category === 'Scrum团队')
  },
  {
    key: 'scrum-events',
    title: 'Scrum事件',
    description: '理解 Sprint 以及计划、每日同步、评审、回顾这些固定节奏。',
    articles: articleSummaries.filter(item => item.category === 'Scrum事件')
  },
  {
    key: 'scrum-artifacts',
    title: 'Scrum工件',
    description: '理解产品待办列表、Sprint 待办列表、增量与对应承诺。',
    articles: articleSummaries.filter(item => item.category === 'Scrum工件')
  }
]

export const knowledgeArticles = [
  {
    slug: 'what-is-scrum',
    title: '什么是Scrum？',
    subtitle: '一个更好地协作以及完成复杂工作的轻量级框架',
    category: 'Scrum 入门',
    sourceDate: '2026-05-19',
    readingMinutes: 10,
    cover: '/knowledge/scrum-sprint-flow.png',
    excerpt: '从 Scrum 的定义、三大支柱、五大价值观，到 Scrum 团队、事件和工件，建立一套完整的敏捷协作认知。',
    tags: ['Scrum', '敏捷', '项目管理', 'Sprint'],
    sections: [
      {
        id: 'definition',
        title: 'Scrum 是什么',
        body: [
          'Scrum 是一种轻量级框架，帮助人们、团队和组织通过适应性解决方案为复杂问题生成价值。',
          '它建立在经验主义和精益思维之上。经验主义强调知识来源于经验和基于观察的决策，精益思维强调减少浪费、聚焦核心价值。',
          'Scrum 的核心不是一套繁重流程，而是让团队以短周期、小步迭代的方式完成工作，并通过持续反馈不断学习和改进。'
        ],
        callout: '一句话理解：Scrum 让团队在不确定环境中，用透明的目标、短周期交付和持续反馈，把复杂工作一步步推进成可用价值。'
      },
      {
        id: 'pillars',
        title: 'Scrum 的三大支柱',
        cards: [
          {
            title: '透明',
            text: '过程和工作状态必须对执行者和接收者可见。透明度越低，决策风险越高。'
          },
          {
            title: '检视',
            text: '团队需要频繁检查 Scrum 工件和目标进展，及时发现偏差、风险和新的信息。'
          },
          {
            title: '适应',
            text: '当过程或结果偏离可接受范围时，团队应尽快调整计划、材料或协作方式。'
          }
        ]
      },
      {
        id: 'values',
        title: 'Scrum 的五大价值观',
        body: [
          'Scrum 能否有效运行，不只取决于会议是否开齐，更取决于团队是否真正践行五个价值观。'
        ],
        chips: [
          '承诺：团队承诺实现目标并相互支持',
          '专注：专注于 Sprint 工作和 Sprint 目标',
          '开放：对工作、问题和挑战保持开放',
          '尊重：尊重每个人的能力与贡献',
          '勇气：有勇气做正确的事并处理困难问题'
        ]
      },
      {
        id: 'team',
        title: 'Scrum 团队',
        body: [
          'Scrum 团队通常不超过 10 人，是一个跨职能、自管理、非层级化的小型团队。团队整体负责在每个 Sprint 中创造有价值、可用的产品增量。',
          'Scrum 框架更强调“责任”而不是传统职位。产品负责人、开发人员和 Scrum Master 分别承担不同的责任，但共同对价值交付负责。'
        ],
        image: {
          src: '/knowledge/scrum-master-poster.jpg',
          alt: 'Scrum Master 角色海报'
        },
        cards: [
          {
            title: '产品负责人',
            text: '负责最大化产品价值，制定并传达产品目标，管理产品待办列表，确保列表透明、可见、易理解。'
          },
          {
            title: '开发人员',
            text: '负责创建产品，规划 Sprint 中如何完成工作，并交付符合完成定义的可用增量。'
          },
          {
            title: 'Scrum Master',
            text: '负责团队效率，帮助团队理解 Scrum 理论、事件和工件，移除阻碍并推动组织改进。'
          }
        ]
      },
      {
        id: 'events',
        title: 'Scrum 事件',
        body: [
          'Scrum 事件为透明、检视和适应提供固定节奏，减少额外会议，让团队持续围绕 Sprint 目标和产品目标对齐。',
          '所有 Scrum 工作都发生在 Sprint 中。Sprint 连续进行，一个 Sprint 结束后下一个立即开始，每个 Sprint 最长不超过一个月。'
        ],
        image: {
          src: '/knowledge/scrum-sprint-flow.png',
          alt: 'Scrum Sprint 流程示意图'
        },
        timeline: [
          {
            title: 'Sprint',
            text: '短周期工作容器，最长不超过一个月，通常为两周。'
          },
          {
            title: 'Sprint Planning',
            text: '团队确定本轮 Sprint 要创造什么价值、选择哪些待办项，以及如何完成。'
          },
          {
            title: 'Daily Scrum',
            text: '开发人员每天 15 分钟检视 Sprint 目标进展，并调整接下来一天的计划。'
          },
          {
            title: 'Sprint Review',
            text: 'Sprint 结束时与利益相关者展示成果、获取反馈，并调整产品待办列表。'
          },
          {
            title: 'Sprint Retrospective',
            text: '团队回顾过程、协作和完成定义，制定下一轮可执行改进。'
          }
        ]
      },
      {
        id: 'artifacts',
        title: 'Scrum 工件',
        body: [
          'Scrum 工件承载产品开发过程中最重要的信息：正在开发什么、为什么开发、接下来怎么做，以及什么才算完成。',
          '每个工件都有一个承诺，用来提升透明度，并为检视与适应提供共同标准。'
        ],
        image: {
          src: '/knowledge/scrum-product-backlog.png',
          alt: 'Scrum Product Backlog 示意图'
        },
        table: [
          ['工件', '承诺', '作用'],
          ['Product Backlog', '产品目标', '代表交付产品所需完成的所有已知工作，由产品负责人管理并持续精化。'],
          ['Sprint Backlog', 'Sprint 目标', '由 Sprint 目标、选定待办项和执行计划组成，是开发人员在 Sprint 中的实时计划。'],
          ['Increment', '完成的定义', '符合完成定义的产品最新版本，必须可用，并在已有增量上叠加价值。']
        ]
      },
      {
        id: 'workflow',
        title: '在 KanLite 中如何理解 Scrum',
        body: [
          'KanLite 的 Sprint、任务、子卡片、计划完成时间、优先级和标签，可以对应 Scrum 中从 Product Backlog 到 Sprint Backlog 的工作流。',
          '你可以把产品待办列表看作需求池，把 Sprint 看作一段明确目标的短周期，把子卡片看作任务拆解后的执行步骤。这样既保留 Scrum 的节奏，也不会让工具变得沉重。'
        ],
        image: {
          src: '/knowledge/scrum-sprint-backlog-board.png',
          alt: 'Scrum Sprint Backlog 看板流程'
        }
      }
    ]
  }
]

export function getKnowledgeArticle(slug) {
  const summary = getKnowledgeSummary(slug)
  const content = contentBySlug[slug]
  if (summary && content) {
    return {
      ...summary,
      subtitle: summary.excerpt,
      sourceDate: '2026-05-19',
      cover: coverByCategory[summary.category] || '/knowledge/scrum-sprint-flow.png',
      content,
      html: markdownToKnowledgeHtml(content)
    }
  }
  return knowledgeArticles.find(item => item.slug === slug) || null
}

export function getKnowledgeSummary(slug) {
  return articleSummaries.find(item => item.slug === slug) || null
}
