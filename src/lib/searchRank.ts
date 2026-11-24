import type { SearchResult } from '../types'

function normalize(text: string) {
  return text
    .toLowerCase()
    .replace(/[\s\u3000]+/g, '')
    .replace(/[《》「」『』【】\[\]（）()：:，,。.!！?？\-—_·]/g, '')
}

function subsequenceScore(needle: string, haystack: string) {
  if (!needle) return 0
  let hi = 0
  let matched = 0
  for (const ch of needle) {
    const idx = haystack.indexOf(ch, hi)
    if (idx === -1) continue
    matched++
    hi = idx + 1
  }
  return matched === needle.length ? 1 : matched / needle.length
}

function bigramCoverage(needle: string, haystack: string) {
  if (needle.length < 2) return 0
  let hit = 0
  let total = 0
  for (let i = 0; i < needle.length - 1; i++) {
    total++
    if (haystack.includes(needle.slice(i, i + 2))) hit++
  }
  return total ? hit / total : 0
}

export function relevanceScore(result: SearchResult, keyword: string) {
  const q = normalize(keyword)
  if (!q) return 0
  const title = normalize(result.name || '')
  const author = normalize(result.author || '')
  const kind = normalize(result.kind || '')
  const intro = normalize(result.intro || '')
  const last = normalize(result.lastChapter || '')
  let score = 0

  if (title === q) {
    score += 1000
  } else if (title.startsWith(q)) {
    score += 840 - Math.min(140, (title.length - q.length) * 7)
  } else {
    const idx = title.indexOf(q)
    if (idx >= 0) {
      score += 690 - idx * 12 - Math.min(120, (title.length - q.length) * 2)
    } else {
      const coverage = bigramCoverage(q, title)
      const sub = subsequenceScore(q, title)
      if (coverage >= 0.5) score += 300 + coverage * 180
      else if (sub >= 0.66) score += 120 + sub * 80
      else score -= 60
    }
  }

  if (author === q) score += 320
  else if (author.includes(q)) score += 150
  if (kind.includes(q)) score += 55
  if (last.includes(q)) score += 25
  if (intro.includes(q)) score += 35

  // 同等匹配时，短标题、更完整的书名优先
  score -= Math.min(90, Math.max(0, title.length - q.length) * 1.6)
  if (!title.includes(q) && !author.includes(q)) score -= 40
  return score
}

export function rankResults(results: SearchResult[], keyword: string) {
  return results
    .map((r, i) => ({ r, i, score: relevanceScore(r, keyword) }))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score
      const lenDiff = a.r.name.length - b.r.name.length
      if (lenDiff !== 0) return lenDiff
      return a.i - b.i
    })
    .map((x) => x.r)
}
