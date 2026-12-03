<template>
  <a :href="item.url" target="_blank" rel="noopener noreferrer" class="result-card">
    <div class="result-card-header">
      <h3 class="result-card-title">
        {{ item.name }}
      </h3>
      <span class="result-card-badge">{{ item.category }}</span>
    </div>
    <p class="result-card-description">{{ item.description }}</p>
    <div class="result-card-footer">
      <div v-if="item.language" class="result-card-meta">
        <svg class="icon-code" xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" viewBox="0 0 16 16">
          <path d="M5.854 4.854a.5.5 0 1 0-.708-.708l-3.5 3.5a.5.5 0 0 0 0 .708l3.5 3.5a.5.5 0 0 0 .708-.708L2.707 8l3.147-3.146zm4.292 0a.5.5 0 0 1 .708-.708l3.5 3.5a.5.5 0 0 1 0 .708l-3.5 3.5a.5.5 0 0 1-.708-.708L13.293 8l-3.147-3.146z"/>
        </svg>
        <span>{{ item.language }}</span>
      </div>
      <div v-if="item.ownership" class="result-card-meta">
        <svg class="icon-org" xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" viewBox="0 0 16 16">
          <path d="M7 14s-1 0-1-1 1-4 5-4 5 3 5 4-1 1-1 1H7Zm4-6a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm-5.784 6A2.238 2.238 0 0 1 5 13c0-1.355.68-2.75 1.936-3.72A6.325 6.325 0 0 0 5 9c-4 0-5 3-5 4s1 1 1 1h4.216ZM4.5 8a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z"/>
        </svg>
        <span>{{ item.ownership }}</span>
      </div>
      <div v-if="item.audience" class="result-card-meta">
        <svg class="icon-org" xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" viewBox="0 0 16 16">
          <path d="M8 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm2-3a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm4 8c0 1-1 1-1 1H3s-1 0-1-1 1-4 6-4 6 3 6 4Zm-1-.004c-.001-.246-.154-.986-.832-1.664C11.516 10.68 10.289 10 8 10c-2.29 0-3.516.68-4.168 1.332-.678.678-.83 1.418-.832 1.664h10Z"/>
        </svg>
        <span>{{ item.audience }}</span>
      </div>
      <div v-if="item.date" class="result-card-meta">
        <svg class="icon-org" xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" viewBox="0 0 16 16">
          <path d="M3.5 0a.5.5 0 0 1 .5.5V1h8V.5a.5.5 0 0 1 1 0V1h1a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2V3a2 2 0 0 1 2-2h1V.5a.5.5 0 0 1 .5-.5ZM1 4v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V4H1Z"/>
        </svg>
        <span>{{ formatDate(item.date) }}</span>
      </div>
    </div>
    <div v-if="item.keywords && item.keywords.length > 0" class="result-card-tags">
      <span v-for="keyword in item.keywords" :key="keyword" class="result-card-tag">
        {{ keyword }}
      </span>
    </div>
  </a>
</template>

<script lang="ts" setup>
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

defineProps<{
  item: SearchResultItem
}>()

/** Show YYYY-MM-DD as e.g. "Oct 8, 2025"; leave anything else as written */
const formatDate = (value: string) => {
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) return value
  return new Date(Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!)).toLocaleDateString('en-US', {
    year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC'
  })
}
</script>
