<template>
<section data-photo-history class="sticker-border">
 <strong>{{ $t('tinix.ui.stickerBorder.title') }}</strong>
 <p class="hint">{{ $t('tinix.ui.stickerBorder.hint') }}</p>
 <p v-if="sample" class="hint">{{ $t('tinix.ui.stickerBorder.prepared_sample') }}</p>
 <fieldset :disabled="busy">
  <label class="row">{{ $t('tinix.ui.stickerBorder.style') }}
   <select :value="preset.style" @change="changeStyle">
    <option value="none">{{ $t('tinix.ui.stickerBorder.none') }}</option>
    <option value="solid">{{ $t('tinix.ui.stickerBorder.solid') }}</option>
    <option value="cotton">{{ $t('tinix.ui.stickerBorder.cotton') }}</option>
   </select>
  </label>
  <template v-if="preset.style !== 'none'">
   <label class="color">{{ $t('tinix.ui.stickerBorder.color') }}
    <input v-model="preset.color" type="color" @change="apply">
   </label>
   <label class="row"><span>{{ $t('tinix.ui.stickerBorder.mm') }} <small>{{ preset.mm }} mm</small></span>
    <input v-model.number="preset.mm" type="range" min="0.5" :max="MAX_STICKER_MM" step="0.5" @change="apply">
   </label>
   <button v-if="image.templateRole === 'subject' && !sample && !image.stickerBorder" type="button" @click="apply">{{ $t('tinix.ui.stickerBorder.apply') }}</button>
  </template>
 </fieldset>
 <p v-if="busy" class="hint" role="status">{{ $t('tinix.ui.stickerBorder.busy') }}</p>
 <p v-if="error" class="err" role="alert">{{ error }}</p>
</section>
</template>
<script setup lang="ts">
// [TINIX] One control for the rendered border and the SUBJECT replacement preset.
import { computed, ref, watchEffect } from 'vue'
import i18n from '@/languages'
import { useCanvasStore } from '@/store'
import { editImageBorder, isPreparedSubjectSample } from '@/utils/tinix/subject-fill'
import { DEFAULT_STICKER_COLOR, MAX_STICKER_MM, imageStickerPreset, stickerPreset, type StickerStyle } from '@/utils/tinix/sticker-style'

const props = defineProps<{ image: any }>()
const canvas = useCanvasStore()
const sample = computed(() => isPreparedSubjectSample(props.image, canvas.dPage))
const preset = ref(stickerPreset())
const busy = ref(false)
const error = ref('')
watchEffect(() => {
  if (!busy.value) preset.value = imageStickerPreset(props.image)
})

function changeStyle(event: Event) {
  const style = (event.target as HTMLSelectElement).value as StickerStyle
  preset.value = {
    style,
    color: DEFAULT_STICKER_COLOR[style],
    mm: style === 'none' ? 0 : preset.value.mm || 1,
  }
  void apply()
}

async function apply() {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    const saved = await editImageBorder(props.image.uuid, preset.value)
    if (!saved) error.value = i18n.global.t('tinix.ui.stickerBorder.layer_busy')
  } catch (e: any) {
    error.value = e?.message || String(e)
  } finally {
    busy.value = false
  }
}
</script>
<style scoped>
.sticker-border{display:flex;flex-direction:column;gap:6px;margin:12px 0;padding:10px 12px;background:#f4f7fa;border-radius:8px;font-size:13px}
fieldset{display:grid;gap:8px;margin:0;padding:0;border:0;min-width:0}
.row{display:flex;flex-direction:column;gap:4px}
.color{display:flex;align-items:center;justify-content:space-between}
.hint{margin:0;color:#8a8f99;font-size:12px;line-height:1.4}
.err{margin:0;color:#c0392b;font-size:12px}
</style>
