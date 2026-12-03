<template>
  <section class="home-nexus-section" aria-labelledby="home-nexus-title">
    <div class="container">
      <h2 id="home-nexus-title" class="section-title home-nexus-title">Search the Nexus</h2>
      <p class="home-nexus-description">
        Find public health bioinformatics trainings, pipelines and tools, and StaPH-B containers in one place.
      </p>
    </div>

    <Search
      v-model:category="activeTab"
      :items="tabs"
      :placeholder="activeTabConfig.placeholder"
      :hint="searchHint"
      show-all-link
      @search="handleSearch"
      @toggle-all="navigateTo({ path: '/nexus', query: { tab: activeTab, all: '1' } })"
    />

    <div v-if="query" class="home-nexus-results">
      <p v-if="resultCount === 0" class="home-nexus-empty">
        No {{ activeTabConfig.noun }} match "{{ searchTerm.trim() }}". Try other words or switch lists.
      </p>

      <div v-else-if="activeTab === 'containers'" class="results-grid">
        <ContainerResultCard
          v-for="container in containerResults.slice(0, previewCount)"
          :key="container.name"
          :item="container"
          registry="dockerhub"
        />
      </div>

      <div v-else class="results-grid">
        <SearchResultCard
          v-for="result in itemResults.slice(0, previewCount)"
          :key="`${result.url}|${result.name}`"
          :item="result"
        />
      </div>

      <div class="home-nexus-more">
        <NuxtLink :to="nexusLink" class="home-nexus-more-link">
          {{ resultCount > previewCount ? `See all ${resultCount} results in the Nexus` : 'Open the Nexus' }}
        </NuxtLink>
      </div>
    </div>
  </section>
</template>

<script lang="ts" setup>
// Homepage preview of the Nexus search. Uses the same lists and cards as /nexus
// (pages/nexus.vue) and shows the first few hits, linking to the full page.
import '~/assets/css/home-nexus-search.css'
import containersFile from '~/data/containers.json'
import type { ContainerItem } from '~/components/ContainerResultCard.vue'

type TabValue = 'trainings' | 'pipelines' | 'containers'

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

const previewCount = 3

const tabs: { label: string; value: TabValue; placeholder: string; noun: string }[] = [
  { label: 'Trainings', value: 'trainings', placeholder: 'Search trainings', noun: 'trainings' },
  { label: 'Pipelines and Tools', value: 'pipelines', placeholder: 'Search pipelines and tools', noun: 'pipelines and tools' },
  { label: 'Containers', value: 'containers', placeholder: 'Search StaPH-B containers (e.g. spades, kraken2)', noun: 'containers' }
]

const activeTab = ref<TabValue>('trainings')
const activeTabConfig = computed(() => tabs.find(t => t.value === activeTab.value)!)

// Same keys as the Nexus page, so the data is shared rather than fetched twice
const { data: pipelinesData } = await useAsyncData('pipelines', () => queryCollection('pipelines').all())
const { data: trainingsData } = await useAsyncData('trainings', () => queryCollection('trainings').all())

const toList = (value?: string | string[]): string[] =>
  Array.isArray(value) ? value : (value || '').split(',').map(v => v.trim()).filter(Boolean)

const csvRows = (collection: any[] | null | undefined): Record<string, any>[] =>
  collection?.[0]?.meta?.body ?? []

const pipelineList = computed<SearchResultItem[]>(() =>
  csvRows(pipelinesData.value).map(row => ({
    name: row.pipeline_name || '',
    url: row.pipeline_url || '',
    description: row.pipeline_description || '',
    category: 'Pipelines and Tools',
    language: row.pipeline_language || '',
    ownership: row.pipeline_ownership || '',
    keywords: toList(row.pipeline_keywords)
  }))
)

const pathogenTags = (value?: string) =>
  toList(value)
    .filter(v => v.toLowerCase() !== 'no')
    .map(v => (v.toLowerCase() === 'yes' ? 'Pathogen specific' : v))

const trainingList = computed<SearchResultItem[]>(() =>
  csvRows(trainingsData.value).map(row => ({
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
      ...toList(row.training_topic),
      ...toList(row.training_subtopic),
      ...toList(row.training_tool),
      ...pathogenTags(row.training_pathogen),
      ...toList(row.training_tracks)
    ].filter((k): k is string => !!k)
  }))
)

const containerList = (containersFile.containers ?? []) as ContainerItem[]

const searchTerm = ref('')
const query = computed(() => searchTerm.value.trim().toLowerCase())

const matches = (fields: (string | undefined)[]) =>
  fields.join(' ').toLowerCase().includes(query.value)

const itemResults = computed<SearchResultItem[]>(() => {
  if (!query.value || activeTab.value === 'containers') return []
  const list = activeTab.value === 'trainings' ? trainingList.value : pipelineList.value
  return list.filter(item =>
    matches([item.name, item.description, item.language, item.ownership, item.audience, item.date, ...(item.keywords || [])])
  )
})

const containerResults = computed<ContainerItem[]>(() => {
  if (!query.value || activeTab.value !== 'containers') return []
  const rank = (c: ContainerItem) => (c.name === query.value ? 0 : c.name.startsWith(query.value) ? 1 : 2)
  return containerList
    .filter(c => matches([c.name, c.software, c.description, c.website]))
    .sort((a, b) => rank(a) - rank(b))
})

const resultCount = computed(() =>
  activeTab.value === 'containers' ? containerResults.value.length : itemResults.value.length
)

const searchHint = computed(() => {
  if (query.value) return ''
  const sizes: Record<TabValue, number> = {
    trainings: trainingList.value.length,
    pipelines: pipelineList.value.length,
    containers: containerList.length
  }
  return `Search ${sizes[activeTab.value]} ${activeTabConfig.value.noun}`
})

const nexusLink = computed(() => ({
  path: '/nexus',
  query: { tab: activeTab.value, q: searchTerm.value.trim() || undefined }
}))

const handleSearch = (value: string, category: string) => {
  searchTerm.value = value
  activeTab.value = category as TabValue
}
</script>
