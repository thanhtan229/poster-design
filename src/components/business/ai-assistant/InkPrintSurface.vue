<template>
  <section v-if="ink && active" class="ink-surface" data-photo-history>
    <label for="ink-print-surface">{{ t('tinix.ui.inkPrint.title') }}</label>
    <select id="ink-print-surface" v-model="manual">
      <option v-if="!current.id" value="">{{ current.label }} · {{ t('tinix.ui.inkPrint.current') }}</option>
      <option v-for="surface in surfaces" :key="surface.id" :value="surface.id">
        {{ label(surface) }}{{ surface.id === current.id ? ' · ' + t('tinix.ui.inkPrint.current') : '' }}
      </option>
    </select>
    <el-button :disabled="!manual || sameCurrentGroup(manual)" @click="() => apply(manual)">
      {{ t('tinix.ui.inkPrint.apply') }}
    </el-button>
  </section>
  <el-dialog v-if="suggested" :model-value="true" :title="t('tinix.ui.inkPrint.title')"
    append-to-body width="min(520px, 94vw)" @close="dismissInkPrintSuggestion">
    <div class="ink-surface" data-photo-history>
      <p>{{ t('tinix.ui.inkPrint.drop', { name: label(suggested.surfaces[0]) }) }}</p>
      <el-button type="primary" @click="() => apply(suggested!.surfaces[0].id)">
        {{ t('tinix.ui.inkPrint.move', { name: label(suggested.surfaces[0]) }) }}
      </el-button>
      <el-button @click="showChoices = !showChoices">{{ t('tinix.ui.inkPrint.choose') }}</el-button>
      <template v-if="showChoices">
        <select v-model="alternate" :aria-label="t('tinix.ui.inkPrint.choose')">
          <option value="" disabled>{{ t('tinix.ui.inkPrint.choose') }}</option>
          <optgroup :label="t('tinix.ui.inkPrint.underInk')">
            <option v-for="surface in suggested.surfaces" :key="surface.id" :value="surface.id">{{ label(surface) }}</option>
          </optgroup>
          <optgroup v-if="otherSurfaces.length" :label="t('tinix.ui.inkPrint.other')">
            <option v-for="surface in otherSurfaces" :key="surface.id" :value="surface.id">{{ label(surface) }}</option>
          </optgroup>
        </select>
        <el-button :disabled="!alternate || sameCurrentGroup(alternate)" @click="() => apply(alternate)">
          {{ t('tinix.ui.inkPrint.apply') }}
        </el-button>
      </template>
      <el-button @click="dismissInkPrintSuggestion">{{ t('tinix.ui.inkPrint.keep', { name: label(current) }) }}</el-button>
    </div>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useCanvasStore, useWidgetStore } from '@/store'
import {
  currentPrintSurface, dismissInkPrintSuggestion, handDrawnRoot, inkPrintSuggestion,
  printSurfaces, setInkPrintSurface, type PrintSurface,
} from '@/utils/tinix/hand-drawn-print-surface'

defineProps<{ active: boolean }>()
const { t } = useI18n()
const store = useWidgetStore()
const canvas = useCanvasStore()
const ink = computed(() => handDrawnRoot(store.dWidgets, store.dActiveElement?.uuid))
const surfaces = computed(() => ink.value ? printSurfaces(store.dWidgets, ink.value) : [])
const current = computed(() => ink.value ? currentPrintSurface(ink.value, surfaces.value) : { id: '', role: 'base', label: '' } as PrintSurface)
const suggested = computed(() => inkPrintSuggestion.value?.id === ink.value?.uuid ? inkPrintSuggestion.value : undefined)
const otherSurfaces = computed(() => surfaces.value.filter(surface => !suggested.value?.surfaces.some(candidate => candidate.id === surface.id)))
const manual = ref('')
const alternate = ref('')
const showChoices = ref(false)
watch(() => [ink.value?.uuid, current.value.id], () => { manual.value = current.value.id }, { immediate: true })
watch(suggested, () => { showChoices.value = false; alternate.value = '' })
watch(() => canvas.dPage, dismissInkPrintSuggestion)

function label(surface: PrintSurface) {
  if (surface.id === 'page') return t('tinix.ui.inkPrint.page')
  const name = surface.label.replaceAll('_', ' ')
  if (/-photo$/i.test(name)) return t('tinix.ui.inkPrint.photo', { name: name.replace(/-photo$/i, '') })
  if (/-rim$/i.test(name)) return t('tinix.ui.inkPrint.rim', { name: name.replace(/-rim$/i, '') })
  return name
}
function sameCurrentGroup(id: string) {
  const surface = surfaces.value.find(item => item.id === id)
  return surface?.group === current.value.group && surface?.role === current.value.role
}
function apply(surfaceId: string) {
  if (ink.value) setInkPrintSurface(ink.value.uuid, surfaceId)
  dismissInkPrintSuggestion()
}
</script>

<style scoped>
.ink-surface { display: grid; gap: 8px; margin: 12px 0; }
.ink-surface label { font-weight: 600; }
.ink-surface select { min-width: 0; width: 100%; padding: 6px; }
.ink-surface :deep(.el-button) { height: auto; min-height: 32px; margin: 0; white-space: normal; }
</style>
