<template>
  <div class="nexus-page">
    <NavBar />

    <Search
      v-model:category="activeTab"
      v-model:query="searchTerm"
      :items="tabs"
      :placeholder="activeTabConfig.placeholder"
      :hint="searchHint"
      :show-all-link="!searchTerm.trim()"
      :showing-all="showAll"
      @search="handleSearch"
      @toggle-all="showAll = !showAll"
    />

    <div v-if="isSearching" class="results-container">
      <!-- Registry switch for container results -->
      <div v-if="activeTab === 'containers' && hasResults" class="results-toolbar">
        <span>{{ resultCount }} {{ resultCount === 1 ? 'container' : 'containers' }}</span>
        <div class="results-toolbar-label">
          <span>Registry</span>
          <div class="toggle-group is-small" role="radiogroup" aria-label="Container registry">
            <button
              v-for="option in registries"
              :key="option.value"
              type="button"
              role="radio"
              class="toggle-button"
              :class="{ 'is-active': registry === option.value }"
              :aria-checked="registry === option.value"
              @click="registry = option.value"
            >
              {{ option.label }}
            </button>
          </div>
        </div>
      </div>

      <!-- No results state -->
      <div v-if="showNoResults" class="no-results">
        <svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" fill="currentColor" viewBox="0 0 16 16">
          <path d="M6.5 1A1.5 1.5 0 0 0 5 2.5V3H1.5A1.5 1.5 0 0 0 0 4.5v8A1.5 1.5 0 0 0 1.5 14h13a1.5 1.5 0 0 0 1.5-1.5v-8A1.5 1.5 0 0 0 14.5 3H11v-.5A1.5 1.5 0 0 0 9.5 1h-3zm0 1h3a.5.5 0 0 1 .5.5V3H6v-.5a.5.5 0 0 1 .5-.5zm1.886 6.914L15 7.151V12.5a.5.5 0 0 1-.5.5h-13a.5.5 0 0 1-.5-.5V7.15l6.614 1.764a1.5 1.5 0 0 0 .772 0zM1.5 4h13a.5.5 0 0 1 .5.5v1.616L8.129 7.948a.5.5 0 0 1-.258 0L1 6.116V4.5a.5.5 0 0 1 .5-.5z"/>
        </svg>
        <h2>No results found</h2>
        <p>Try different search terms or switch to another list</p>
      </div>

      <!-- Container results -->
      <div v-else-if="activeTab === 'containers'" class="results-grid">
        <ContainerResultCard
          v-for="container in containerResults"
          :key="container.name"
          :item="container"
          :registry="registry"
        />
      </div>

      <!-- Training / pipeline results -->
      <div v-else class="results-grid">
        <SearchResultCard
          v-for="result in itemResults"
          :key="`${result.url}|${result.name}`"
          :item="result"
        />
      </div>
    </div>

    <Footer />
  </div>
</template>

<script lang="ts" setup>
import containersFile from '~/data/containers.json'
import type { ContainerItem } from '~/components/ContainerResultCard.vue'

// ============================================================================
// Types
// ============================================================================

type TabValue = 'trainings' | 'pipelines' | 'containers'
type Registry = 'dockerhub' | 'quay'

interface SearchResultItem {
  name: string
  url: string
  description: string
  category: string
  language?: string
  ownership?: string
  date?: string
  audience?: string
  keywords?: string[]
}

interface PipelineRawData {
  pipeline_name: string
  pipeline_url: string
  pipeline_description: string
  pipeline_language: string
  pipeline_ownership: string
  pipeline_keywords: string | string[]
}

interface TrainingRawData {
  training_name: string
  training_url: string
  training_description?: string
  training_topic?: string
  training_subtopic?: string
  training_level?: string
  training_audience?: string
  training_provider?: string
  training_date?: string
  training_tool?: string
  training_pathogen?: string
  training_duration?: string
  training_modality?: string
  training_tracks?: string
}

// ============================================================================
// Tabs
// ============================================================================

const tabs: { label: string; value: TabValue; placeholder: string; noun: string }[] = [
  { label: 'Trainings', value: 'trainings', placeholder: 'Search trainings', noun: 'trainings' },
  { label: 'Pipelines and Tools', value: 'pipelines', placeholder: 'Search pipelines and tools', noun: 'pipelines and tools' },
  { label: 'Containers', value: 'containers', placeholder: 'Search StaPH-B containers (e.g. spades, kraken2)', noun: 'containers' }
]

const registries: { label: string; value: Registry }[] = [
  { label: 'Docker Hub', value: 'dockerhub' },
  { label: 'quay.io', value: 'quay' }
]

const activeTab = ref<TabValue>('trainings')
const registry = ref<Registry>('dockerhub')
const activeTabConfig = computed(() => tabs.find(t => t.value === activeTab.value)!)

// ============================================================================
// Data Loading (one separate list per tab)
// ============================================================================

const { data: pipelinesData } = await useAsyncData('pipelines', () => queryCollection('pipelines').all())
const { data: trainingsData } = await useAsyncData('trainings', () => queryCollection('trainings').all())

const parseKeywords = (keywords: string | string[]): string[] => {
  if (typeof keywords === 'string') {
    return keywords.split(',').map(k => k.trim()).filter(Boolean)
  }
  return Array.isArray(keywords) ? keywords : []
}

const csvRows = <T,>(collection: any[] | null | undefined): T[] =>
  (collection?.[0]?.meta?.body as T[] | undefined) ?? []

const pipelineList = computed<SearchResultItem[]>(() =>
  csvRows<PipelineRawData>(pipelinesData.value).map(row => ({
    name: row.pipeline_name || '',
    url: row.pipeline_url || '',
    description: row.pipeline_description || '',
    category: 'Pipelines and Tools',
    language: row.pipeline_language || '',
    ownership: row.pipeline_ownership || '',
    keywords: parseKeywords(row.pipeline_keywords)
  }))
)

// "Pathogen Specific" holds Yes/No or a pathogen name; only show it when it says something
const pathogenTags = (value?: string): string[] =>
  parseKeywords(value || '')
    .filter(v => v.toLowerCase() !== 'no')
    .map(v => (v.toLowerCase() === 'yes' ? 'Pathogen specific' : v))

const trainingList = computed<SearchResultItem[]>(() =>
  csvRows<TrainingRawData>(trainingsData.value).map(row => ({
    name: row.training_name || '',
    url: row.training_url || '',
    description: row.training_description || '',
    category: 'Trainings',
    ownership: row.training_provider || '',
    date: row.training_date || '',
    audience: row.training_audience || '',
    keywords: [
      row.training_level,
      row.training_modality,
      row.training_duration,
      ...parseKeywords(row.training_topic || ''),
      ...parseKeywords(row.training_subtopic || ''),
      ...parseKeywords(row.training_tool || ''),
      ...pathogenTags(row.training_pathogen),
      ...parseKeywords(row.training_tracks || '')
    ].filter((k): k is string => !!k)
  }))
)

const containerList = (containersFile.containers ?? []) as ContainerItem[]

const listSizes = computed<Record<TabValue, number>>(() => ({
  trainings: trainingList.value.length,
  pipelines: pipelineList.value.length,
  containers: containerList.length
}))

// ============================================================================
// Search
// ============================================================================

const searchTerm = ref('')
// "Show all" lists every item of the active tab without a search term
const showAll = ref(false)
const isSearching = computed(() => !!searchTerm.value.trim() || showAll.value)

const matches = (fields: (string | undefined)[], query: string) =>
  fields.join(' ').toLowerCase().includes(query)

const itemResults = computed<SearchResultItem[]>(() => {
  const query = searchTerm.value.trim().toLowerCase()
  if (!isSearching.value || activeTab.value === 'containers') return []
  const list = activeTab.value === 'trainings' ? trainingList.value : pipelineList.value
  return list.filter(item =>
    matches([item.name, item.description, item.language, item.ownership, item.audience, item.date, ...(item.keywords || [])], query)
  )
})

const containerResults = computed<ContainerItem[]>(() => {
  const query = searchTerm.value.trim().toLowerCase()
  if (!isSearching.value || activeTab.value !== 'containers') return []
  const hits = containerList.filter(c => matches([c.name, c.software, c.description, c.website], query))
  // Exact or prefix name matches first
  const rank = (c: ContainerItem) => (c.name === query ? 0 : c.name.startsWith(query) ? 1 : 2)
  return hits.sort((a, b) => rank(a) - rank(b))
})

const resultCount = computed(() =>
  activeTab.value === 'containers' ? containerResults.value.length : itemResults.value.length
)
const hasResults = computed(() => resultCount.value > 0)
const showNoResults = computed(() => isSearching.value && !hasResults.value)

const searchHint = computed(() => {
  if (searchTerm.value.trim()) return ''
  const n = listSizes.value[activeTab.value]
  return `${showAll.value ? 'Showing all' : 'Search'} ${n} ${activeTabConfig.value.noun}`
})

const handleSearch = (query: string, category: string) => {
  // Typing (or clearing) the search ends "show all"; switching tabs keeps it
  if (query !== searchTerm.value) showAll.value = false
  searchTerm.value = query
  activeTab.value = category as TabValue
}

// ============================================================================
// URL state: /nexus?tab=<trainings|pipelines|containers>&q=<query>&all=1
// Read after mount so the prerendered (query-less) HTML hydrates cleanly.
// ============================================================================

const route = useRoute()
const router = useRouter()
const isTab = (value: unknown): value is TabValue => tabs.some(t => t.value === value)

onMounted(() => {
  const { tab, q, all } = route.query
  if (isTab(tab)) activeTab.value = tab
  if (typeof q === 'string') searchTerm.value = q
  if (all === '1') showAll.value = true

  // Keep the URL in sync so searches can be shared and survive reloads
  watch([activeTab, searchTerm, showAll], ([tab, q, all]) => {
    const query = { ...route.query, tab, q: q.trim() || undefined, all: all ? '1' : undefined }
    router.replace({ query })
  })
})
</script>
