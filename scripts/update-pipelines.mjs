#!/usr/bin/env node
/**
 * Builds content/pipelines/piplines.csv from a list of pipeline URLs in
 * sources/pipelines.csv by scraping each URL. (It lives outside content/ so
 * Nuxt Content doesn't treat it as part of the pipelines collection.)
 *
 * sources/pipelines.csv columns (only `url` is required, the rest override what's scraped):
 *   url, name, description, language, ownership, keywords
 * `keywords` are added to the scraped GitHub topics rather than replacing them.
 *
 * GitHub repos are read through the GitHub REST API: repo description, topics,
 * primary language, the owner's display name, and the README's first heading.
 * Any other URL is fetched as HTML and read from its title / meta description /
 * og:site_name tags.
 *
 * If a URL can't be fetched, its row from the current piplines.csv is kept.
 *
 * Environment:
 *   GITHUB_TOKEN  (optional, recommended) raises the GitHub API rate limit from 60 to 5,000/hour
 *
 * Usage:
 *   node scripts/update-pipelines.mjs [sources.csv] [output.csv]
 *
 * Run by .github/workflows/update-nexus-data.yml on a schedule.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const sourcesFile = resolve(process.argv[2] || join(root, 'sources', 'pipelines.csv'))
const outFile = resolve(process.argv[3] || join(root, 'content', 'pipelines', 'piplines.csv'))
const token = process.env.GITHUB_TOKEN

const COLUMNS = [
  'pipeline_name',
  'pipeline_url',
  'pipeline_description',
  'pipeline_language',
  'pipeline_ownership',
  'pipeline_keywords',
]

// ---------------------------------------------------------------------------
// CSV helpers
// ---------------------------------------------------------------------------

const parseCsv = (text) => {
  const rows = []
  let row = []
  let field = ''
  let inQuotes = false
  text = text.replace(/^﻿/, '')
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++ }
      else if (ch === '"') inQuotes = false
      else field += ch
    } else if (ch === '"') inQuotes = true
    else if (ch === ',') { row.push(field); field = '' }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(field); rows.push(row); row = []; field = ''
    } else field += ch
  }
  if (field || row.length) { row.push(field); rows.push(row) }
  return rows.filter((r) => r.some((c) => c.trim()))
}

const readCsvObjects = (file) => {
  if (!existsSync(file)) return []
  const [header, ...lines] = parseCsv(readFileSync(file, 'utf8'))
  if (!header) return []
  const keys = header.map((h) => h.trim().toLowerCase())
  return lines.map((cells) => Object.fromEntries(keys.map((k, i) => [k, (cells[i] ?? '').trim()])))
}

const csvCell = (s = '') => (/[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s)

const splitList = (s = '') => s.split(',').map((k) => k.trim()).filter(Boolean)

const clean = (s = '') => s.replace(/\s+/g, ' ').trim()

// ---------------------------------------------------------------------------
// Scrapers
// ---------------------------------------------------------------------------

const ghHeaders = {
  Accept: 'application/vnd.github+json',
  'User-Agent': 'staphb-nexus-pipelines',
  ...(token ? { Authorization: `Bearer ${token}` } : {}),
}

const gh = async (path, accept) => {
  const res = await fetch(`https://api.github.com${path}`, {
    headers: accept ? { ...ghHeaders, Accept: accept } : ghHeaders,
  })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`GitHub ${res.status} for ${path}: ${(await res.text()).slice(0, 200)}`)
  return accept?.includes('raw') ? res.text() : res.json()
}

/** First "# Heading" of a README when it's plain, short text (skips logo/badge headings) */
const readmeTitle = (markdown = '') => {
  const m = markdown.match(/^#\s+(.+)$/m)
  if (!m) return ''
  const title = clean(m[1].replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`]/g, ''))
  return title && title.length <= 60 && !/[!<>]/.test(title) ? title : ''
}

const scrapeGitHub = async (owner, repo) => {
  const data = await gh(`/repos/${owner}/${repo}`)
  if (!data) throw new Error(`GitHub repo ${owner}/${repo} not found`)
  const [ownerInfo, readme] = await Promise.all([
    gh(`/users/${data.owner.login}`).catch(() => null),
    gh(`/repos/${owner}/${repo}/readme`, 'application/vnd.github.raw+json').catch(() => ''),
  ])
  return {
    name: readmeTitle(readme || '') || data.name,
    description: data.description || '',
    language: data.language || '',
    ownership: ownerInfo?.name || data.owner.login,
    keywords: data.topics || [],
  }
}

const decodeEntities = (s = '') =>
  s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))

const metaTag = (html, attr, name) => {
  const re = new RegExp(`<meta[^>]+${attr}=["']${name}["'][^>]*>`, 'i')
  const tag = html.match(re)?.[0]
  return tag ? decodeEntities(tag.match(/content=["']([^"']*)["']/i)?.[1] || '') : ''
}

const scrapeHtml = async (url) => {
  const res = await fetch(url, { headers: { 'User-Agent': 'staphb-nexus-pipelines' }, redirect: 'follow' })
  if (!res.ok) throw new Error(`${res.status} for ${url}`)
  const html = await res.text()
  return {
    name: metaTag(html, 'property', 'og:title') || decodeEntities(html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] || ''),
    description: metaTag(html, 'property', 'og:description') || metaTag(html, 'name', 'description'),
    language: '',
    ownership: metaTag(html, 'property', 'og:site_name'),
    keywords: splitList(metaTag(html, 'name', 'keywords')),
  }
}

const scrape = (url) => {
  const m = url.match(/^https?:\/\/(?:www\.)?github\.com\/([^/\s]+)\/([^/\s#?]+)/i)
  return m ? scrapeGitHub(m[1], m[2].replace(/\.git$/, '')) : scrapeHtml(url)
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

const sources = readCsvObjects(sourcesFile).filter((s) => /^https?:\/\//i.test(s.url))
if (!sources.length) {
  console.error(`No URLs found in ${sourcesFile}`)
  process.exit(1)
}

const previous = new Map(readCsvObjects(outFile).map((r) => [r.pipeline_url, r]))
const rows = []
let failed = 0

for (const source of sources) {
  let row
  try {
    const s = await scrape(source.url)
    // Curated keywords first, then scraped topics; skip case-insensitive duplicates
    const seen = new Set()
    const keywords = [...splitList(source.keywords), ...s.keywords].map(clean).filter((k) => {
      const key = k.toLowerCase()
      return k && !seen.has(key) && seen.add(key)
    })
    row = {
      pipeline_name: clean(source.name || s.name),
      pipeline_url: source.url,
      pipeline_description: clean(source.description || s.description),
      pipeline_language: clean(source.language || s.language),
      pipeline_ownership: clean(source.ownership || s.ownership),
      pipeline_keywords: keywords.join(', '),
    }
    console.log(`ok    ${source.url}`)
  } catch (err) {
    failed++
    row = previous.get(source.url)
    console.warn(`fail  ${source.url}: ${err.message}${row ? ' (kept previous row)' : ' (skipped)'}`)
  }
  if (row) rows.push(row)
}

// The content schema needs every column to be text and the URL to be valid
const csv =
  [COLUMNS.join(','), ...rows.map((r) => COLUMNS.map((c) => csvCell(r[c] || '')).join(','))].join('\n') + '\n'
writeFileSync(outFile, csv)
console.log(`Wrote ${rows.length} pipelines to ${outFile} (${failed} failed)`)
if (failed === sources.length) process.exit(1)
