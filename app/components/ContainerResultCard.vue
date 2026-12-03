<template>
  <article class="result-card container-card">
    <div class="result-card-header">
      <h3 class="result-card-title">{{ item.software }}</h3>
      <span class="result-card-badge">Container</span>
    </div>

    <p v-if="item.description" class="result-card-description">{{ item.description }}</p>

    <div class="container-card-controls">
      <label class="container-version">
        <span>Version</span>
        <select v-model="version" class="container-version-select">
          <option v-for="v in item.versions" :key="v" :value="v">
            {{ v }}{{ v === item.latest ? ' (latest)' : '' }}
          </option>
        </select>
      </label>
      <span class="container-image-name">{{ image }}</span>
    </div>

    <div class="container-commands">
      <div v-for="cmd in commands" :key="cmd.label" class="container-command">
        <span class="container-command-label">{{ cmd.label }}</span>
        <div class="container-command-row">
          <code class="container-command-code">{{ cmd.text }}</code>
          <button
            type="button"
            class="container-copy-button"
            :aria-label="`Copy ${cmd.label.toLowerCase()} command`"
            @click="copy(cmd)"
          >
            {{ copied === cmd.label ? 'Copied' : 'Copy' }}
          </button>
        </div>
      </div>
    </div>

    <div class="result-card-tags container-card-links">
      <a :href="registryUrl" target="_blank" rel="noopener noreferrer" class="result-card-tag">
        {{ registry === 'quay' ? 'quay.io' : 'Docker Hub' }}
      </a>
      <a :href="dockerfileUrl" target="_blank" rel="noopener noreferrer" class="result-card-tag">Dockerfile</a>
      <a v-if="item.website" :href="item.website" target="_blank" rel="noopener noreferrer" class="result-card-tag">Project website</a>
    </div>
  </article>
</template>

<script lang="ts" setup>
export interface ContainerItem {
  name: string
  software: string
  description: string
  website: string
  license: string
  latest: string
  versions: string[]
  dockerfile: string
}

const props = defineProps<{
  item: ContainerItem
  registry: 'dockerhub' | 'quay'
}>()

const version = ref(props.item.latest)
const copied = ref('')

const image = computed(() => {
  const repo = props.registry === 'quay' ? `quay.io/staphb/${props.item.name}` : `staphb/${props.item.name}`
  return `${repo}:${version.value}`
})

const commands = computed(() => [
  { label: 'Pull', text: `docker pull ${image.value}` },
  { label: 'Run', text: `docker run --rm -it -v "$PWD":/data ${image.value} bash` },
])

const registryUrl = computed(() =>
  props.registry === 'quay'
    ? `https://quay.io/repository/staphb/${props.item.name}?tab=tags`
    : `https://hub.docker.com/r/staphb/${props.item.name}/tags`
)

const dockerfileUrl = computed(
  () => `https://github.com/StaPH-B/docker-builds/tree/master/build-files/${props.item.name}/${version.value}`
)

let resetTimer: ReturnType<typeof setTimeout> | undefined
const copy = async (cmd: { label: string; text: string }) => {
  try {
    await navigator.clipboard.writeText(cmd.text)
    copied.value = cmd.label
    clearTimeout(resetTimer)
    resetTimer = setTimeout(() => (copied.value = ''), 1500)
  } catch {
    // Clipboard can be blocked (insecure context); the command is still selectable.
  }
}
</script>
