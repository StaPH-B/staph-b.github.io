#!/usr/bin/env node
/**
 * Builds app/data/containers.json from a local checkout of
 * https://github.com/StaPH-B/docker-builds
 *
 * Usage:
 *   node scripts/update-containers.mjs <path-to-docker-builds> [output.json]
 *
 * For every tool folder in build-files/<tool>/<version>/Dockerfile it records
 * the available versions and reads the LABELs (software, description, website,
 * license) from the newest version's Dockerfile. Run by
 * .github/workflows/update-containers.yml on a schedule.
 */
import { readFileSync, readdirSync, existsSync, writeFileSync, statSync } from 'node:fs'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoDir = resolve(process.argv[2] || 'docker-builds')
const outFile = resolve(
  process.argv[3] || join(dirname(fileURLToPath(import.meta.url)), '..', 'app', 'data', 'containers.json')
)
const buildDir = join(repoDir, 'build-files')

if (!existsSync(buildDir)) {
  console.error(`No build-files directory found in ${repoDir}`)
  process.exit(1)
}

const isDir = (p) => statSync(p).isDirectory()

// Natural sort so 1.10.0 > 1.9.0 and 3.15.5 > 3.8.2
const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })
const compareVersions = (a, b) => collator.compare(a, b)

/** Pick the newest "plain" version, preferring tags without suffixes like -light or -tutorial */
const pickLatest = (versions) => {
  const plain = versions.filter((v) => /^v?\d+(\.\d+)*$/.test(v))
  const pool = plain.length ? plain : versions
  return [...pool].sort(compareVersions).at(-1)
}

/** Parse LABEL key="value" lines out of a Dockerfile */
const readLabels = (dockerfile) => {
  const labels = {}
  if (!existsSync(dockerfile)) return labels
  const text = readFileSync(dockerfile, 'utf8')
  const re = /^\s*LABEL\s+([\w.\-]+)\s*=\s*"([^"]*)"/gim
  let m
  while ((m = re.exec(text))) {
    if (!(m[1] in labels)) labels[m[1]] = m[2].trim()
  }
  return labels
}

const containers = []

for (const tool of readdirSync(buildDir).sort(collator.compare)) {
  const toolDir = join(buildDir, tool)
  if (!isDir(toolDir)) continue

  const versions = readdirSync(toolDir)
    .filter((v) => isDir(join(toolDir, v)) && existsSync(join(toolDir, v, 'Dockerfile')))
    .sort(compareVersions)
  if (!versions.length) continue

  const latest = pickLatest(versions)
  const labels = readLabels(join(toolDir, latest, 'Dockerfile'))
  const isTemplated = (s) => !s || s.includes('${')

  containers.push({
    name: tool,
    software: isTemplated(labels.software) ? tool : labels.software,
    description: labels.description || '',
    website: labels.website || '',
    license: labels.license || '',
    latest,
    versions: [...versions].reverse(),
    dockerfile: `https://github.com/StaPH-B/docker-builds/tree/master/build-files/${tool}/${latest}`,
  })
}

const output = {
  source: 'https://github.com/StaPH-B/docker-builds',
  count: containers.length,
  containers,
}

writeFileSync(outFile, JSON.stringify(output, null, 2) + '\n')
console.log(`Wrote ${containers.length} containers to ${outFile}`)
