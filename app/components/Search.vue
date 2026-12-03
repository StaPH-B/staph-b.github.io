<template>
  <div class="search-container">
    <div
      v-if="items && items.length"
      class="toggle-group search-toggle"
      role="tablist"
      aria-label="Search category"
    >
      <button
        v-for="item in items"
        :key="item.value"
        type="button"
        role="tab"
        class="toggle-button"
        :class="{ 'is-active': item.value === selectedCategory }"
        :aria-selected="item.value === selectedCategory"
        @click="selectCategory(item)"
      >
        {{ item.label }}
      </button>
    </div>

    <form class="search-form" role="search" @submit.prevent="emitSearch">
      <div class="search-wrapper">
        <label for="nexus-search" class="sr-only">Search</label>
        <input
          id="nexus-search"
          v-model="searchTerm"
          type="search"
          class="search-input"
          :placeholder="placeholder || 'Search...'"
          @input="onInput"
        >
        <button type="submit" class="search-button">
          <svg class="icon-search" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="none" viewBox="0 0 24 24"><path stroke="currentColor" stroke-linecap="round" stroke-width="2" d="m21 21-3.5-3.5M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z"/></svg>
          <span>Search</span>
        </button>
      </div>
    </form>

    <p v-if="hint" class="search-hint">
      {{ hint }}
      <template v-if="showAllLink">
        &middot;
        <button type="button" class="search-hint-link" @click="emit('toggleAll')">
          {{ showingAll ? 'Hide all' : 'Show all' }}
        </button>
      </template>
    </p>
  </div>
</template>

<script lang="ts" setup>
interface ToggleItem {
  label: string
  value: string
}

const props = defineProps<{
  items?: ToggleItem[]
  placeholder?: string
  hint?: string
  showAllLink?: boolean
  showingAll?: boolean
}>()

const emit = defineEmits<{
  search: [query: string, category: string]
  toggleAll: []
}>()

const selectedCategory = defineModel<string>('category', {
  default: '',
})
if (!selectedCategory.value && props.items?.length) {
  selectedCategory.value = props.items[0]!.value
}

// v-model:query lets a parent prefill the search (e.g. from the URL)
const searchTerm = defineModel<string>('query', { default: '' })

const selectCategory = (item: ToggleItem) => {
  selectedCategory.value = item.value
  // Emit the new value directly: with v-model the local ref only updates after the parent re-renders
  emit('search', searchTerm.value, item.value)
}

const onInput = (event: Event) => {
  // Read the input directly: with v-model the local ref only updates after the parent re-renders
  emit('search', (event.target as HTMLInputElement).value, selectedCategory.value)
}

const emitSearch = () => {
  emit('search', searchTerm.value, selectedCategory.value)
}
</script>
