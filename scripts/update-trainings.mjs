#!/usr/bin/env node
/**
 * Builds content/trainings/trainings.csv from the APHL AMD Trainings Directory
 * on Airtable (shared view: https://airtable.com/app65N2kkVrPrK0WL/shrxVCutYeCiC8B4y).
 *
 * Three ways to get the records, picked in this order:
 *   1. --csv <file>   a CSV exported from the shared view
 *   2. Airtable API   when AIRTABLE_TOKEN and AIRTABLE_TABLE are set (needs access to the base)
 *   3. Shared view    default: opens the public shared link in headless Chromium and reads
 *                     the data the page loads. This uses Airtable's internal, undocumented
 *                     page data, so it can break if Airtable changes its site. Needs
 *                     Playwright + Chromium (see loadPlaywright below).
 *
 * Environment:
 *   AIRTABLE_SHARED_VIEW  (optional) shared view URL, defaults to the one above
 *   AIRTABLE_TOKEN        (API mode) personal access token with data.records:read on the base
 *   AIRTABLE_BASE         (API mode, optional) base id, defaults to app65N2kkVrPrK0WL
 *   AIRTABLE_TABLE        (API mode) table name or id (tbl...)
 *   AIRTABLE_VIEW         (API mode, optional) view name or id (viw...)
 *
 * Usage:
 *   node scripts/update-trainings.mjs [output.csv]
 *   node scripts/update-trainings.mjs --csv ~/Downloads/export.csv [output.csv]
 *   AIRTABLE_TOKEN=... AIRTABLE_TABLE=... node scripts/update-trainings.mjs [output.csv]
 *
 * Run by .github/workflows/update-nexus-data.yml on a schedule.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const args = process.argv.slice(2)
const csvFlag = args.indexOf('--csv')
const csvInput = csvFlag >= 0 ? args.splice(csvFlag, 2)[1] : process.env.AIRTABLE_CSV

const sharedViewUrl =
  process.env.AIRTABLE_SHARED_VIEW || 'https://airtable.com/app65N2kkVrPrK0WL/shrxVCutYeCiC8B4y'
const token = process.env.AIRTABLE_TOKEN
const base = process.env.AIRTABLE_BASE || 'app65N2kkVrPrK0WL'
const table = process.env.AIRTABLE_TABLE
const view = process.env.AIRTABLE_VIEW
const outFile = resolve(
  args[0] || join(dirname(fileURLToPath(import.meta.url)), '..', 'content', 'trainings', 'trainings.csv')
)

/**
 * Airtable column -> trainings.csv column. Edit if the Airtable columns are renamed.
 * Lists are fallbacks: the first column found on a record wins (case-insensitive).
 */
const FIELD_MAP = {
  training_name: ['Title', 'Trainings', 'Training', 'Name'],
  training_url: ['Link', 'URL'],
  training_description: ['Description'],
  training_topic: ['Topic'],
  training_subtopic: ['Subtopic'],
  training_level: ['Level of Instruction', 'Level'],
  training_audience: ['Target Audience', 'Audience'],
  training_provider: ['Sponsoring Organization', 'Organization'],
  training_date: ['Date'],
  training_tool: ['Tool/Workflow', 'Tool'],
  training_pathogen: ['Pathogen Specific', 'Pathogen'],
  training_duration: ['Duration'],
  training_modality: ['Modality'],
  training_tracks: ['Tracks'],
}

const fetchAll = async () => {
  const records = []
  let offset
  do {
    const url = new URL(`https://api.airtable.com/v0/${base}/${encodeURIComponent(table)}`)
    url.searchParams.set('pageSize', '100')
    if (view) url.searchParams.set('view', view)
    if (offset) url.searchParams.set('offset', offset)
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } })
    if (!res.ok) throw new Error(`Airtable ${res.status}: ${await res.text()}`)
    const page = await res.json()
    records.push(...page.records)
    offset = page.offset
  } while (offset)
  return records
}

/**
 * Reads the rows of a public shared view the way a browser does: load the page,
 * capture its readForSharedPages response (asking for JSON instead of msgpack),
 * then turn column/select ids back into names.
 */
const fetchSharedView = async (url) => {
  const { chromium } = await loadPlaywright()
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage()
    await page.route(/readForSharedPages/, (route) =>
      route.continue({
        url: route.request().url().replace('%22allowMsgpackOfResultIfEnabled%22%3Atrue', '%22allowMsgpackOfResultIfEnabled%22%3Afalse'),
      })
    )
    const responsePromise = page.waitForResponse((r) => /readForSharedPages/.test(r.url()), { timeout: 60000 })
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 })
    const response = await responsePromise
    const payload = await response.json().catch(() => null)
    if (!payload?.data) throw new Error(`Unexpected shared view response (${response.status()}); Airtable may have changed its page`)
    return parseSharedViewData(payload.data)
  } finally {
    await browser.close()
  }
}

/**
 * Playwright is kept out of the site's dependencies. It's found either in
 * node_modules or in .tools/ (where the workflow installs it):
 *   npm install --prefix .tools playwright && npx --prefix .tools playwright install chromium
 */
const loadPlaywright = async () => {
  try {
    return await import('playwright')
  } catch {}
  try {
    return createRequire(join(process.cwd(), '.tools', 'package.json'))('playwright')
  } catch {}
  throw new Error(
    'Shared view mode needs Playwright. Run: npm install --prefix .tools playwright && npx --prefix .tools playwright install chromium'
  )
}

const parseSharedViewData = (data) => {
  const results = data.preloadPageQueryResults
  const slice = results?.querySlices?.[0]
  const schema = data.tableSchemas?.find((t) => t.id === slice?.tableId)
  const rowsById = results?.tableDataById?.[slice?.tableId]?.partialRowById
  if (!slice || !schema || !rowsById) throw new Error('Shared view data not found in page; Airtable may have changed its page')

  const columns = Object.fromEntries(schema.columns.map((c) => [c.id, c]))
  const cellValue = (column, value) => {
    const choices = column?.typeOptions?.choices
    if (choices && (column.type === 'select' || column.type === 'multiSelect')) {
      const ids = Array.isArray(value) ? value : [value]
      return ids.map((id) => choices[id]?.name ?? '').filter(Boolean)
    }
    return value
  }

  // slice.rowIds is in the view's sort order
  return slice.rowIds
    .map((id) => rowsById[id])
    .filter(Boolean)
    .map((row) => ({
      fields: Object.fromEntries(
        Object.entries(row.cellValuesByColumnId || {}).map(([colId, value]) => [
          columns[colId]?.name ?? colId,
          cellValue(columns[colId], value),
        ])
      ),
    }))
}

/** Minimal RFC 4180 CSV parser (quoted fields, escaped quotes, newlines in quotes) */
const parseCsv = (text) => {
  const rows = []
  let row = []
  let field = ''
  let inQuotes = false
  text = text.replace(/^\uFEFF/, '')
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

/** Read an exported view CSV into the same { fields } shape the API returns */
const readCsvRecords = (file) => {
  const [header, ...lines] = parseCsv(readFileSync(file, 'utf8'))
  if (!header) return []
  return lines.map((cells) => ({
    fields: Object.fromEntries(header.map((h, i) => [h.trim(), cells[i] ?? ''])),
  }))
}

/** Flatten any Airtable cell value (text, list, linked record, attachment, button) into text */
const toText = (value) => {
  if (value == null) return ''
  if (Array.isArray(value)) return value.map(toText).filter(Boolean).join(', ')
  if (typeof value === 'object') return value.url || value.label || value.name || value.text || ''
  const text = String(value).trim()
  return /^[-–—]+$/.test(text) ? '' : text
}

/**
 * Normalise dates to YYYY-MM-DD where the day is known. Handles ISO, MM/DD/YYYY,
 * "March 4, 2021" and "23-Oct-24"; anything else (a bare year, "Jan-21") is kept as written.
 */
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const toIsoDate = (text) => {
  if (/^n\/?a$/i.test(text)) return ''
  const pad = (n) => String(n).padStart(2, '0')
  const iso = text.match(/^(\d{4}-\d{2}-\d{2})/)
  if (iso) return iso[1]
  const us = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (us) return `${us[3]}-${pad(us[1])}-${pad(us[2])}`
  const long = text.match(/^([A-Za-z]{3})[a-z]*\.? (\d{1,2}),? (\d{4})$/)
  if (long && MONTHS.includes(long[1].toLowerCase())) {
    return `${long[3]}-${pad(MONTHS.indexOf(long[1].toLowerCase()) + 1)}-${pad(long[2])}`
  }
  const dmy = text.match(/^(\d{1,2})-([A-Za-z]{3})-(\d{2})$/)
  if (dmy && MONTHS.includes(dmy[2].toLowerCase())) {
    return `20${dmy[3]}-${pad(MONTHS.indexOf(dmy[2].toLowerCase()) + 1)}-${pad(dmy[1])}`
  }
  return text
}

const pick = (fields, candidates) => {
  const lower = Object.fromEntries(Object.entries(fields).map(([k, v]) => [k.toLowerCase(), v]))
  for (const name of candidates) {
    const v = toText(lower[name.toLowerCase()])
    if (v) return v
  }
  return ''
}

const csvCell = (s) => (/[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s)

const records = csvInput
  ? readCsvRecords(csvInput)
  : token && table
    ? await fetchAll()
    : await fetchSharedView(sharedViewUrl)
const columns = Object.keys(FIELD_MAP)
const rows = []
let skipped = 0

for (const { fields } of records) {
  const row = Object.fromEntries(columns.map((c) => [c, pick(fields, FIELD_MAP[c])]))
  // The content schema requires a name and a valid URL
  if (!row.training_name || !/^https?:\/\//i.test(row.training_url)) {
    skipped++
    continue
  }
  for (const c of columns) row[c] = row[c].replace(/\s+/g, ' ').trim()
  row.training_date = toIsoDate(row.training_date)
  rows.push(row)
}

// Newest first, undated last, then by name
const sortKey = (date) => {
  if (/^\d{4}(-\d{2}-\d{2})?$/.test(date)) return date
  const first = date.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})(?!\d)/) // e.g. start of a date range
  return first ? `${first[3]}-${first[1].padStart(2, '0')}-${first[2].padStart(2, '0')}` : ''
}
rows.sort((a, b) => sortKey(b.training_date).localeCompare(sortKey(a.training_date)) || a.training_name.localeCompare(b.training_name))

const csv = [columns.join(','), ...rows.map((r) => columns.map((c) => csvCell(r[c])).join(','))].join('\n') + '\n'
writeFileSync(outFile, csv)

if (records.length) {
  console.log('Airtable columns seen:', [...new Set(records.flatMap((r) => Object.keys(r.fields)))].join(', '))
}
console.log(`Wrote ${rows.length} trainings to ${outFile} (${skipped} skipped: missing name or URL)`)
if (!rows.length) {
  console.error('No trainings written. Check AIRTABLE_TABLE / AIRTABLE_VIEW and FIELD_MAP.')
  process.exit(1)
}
