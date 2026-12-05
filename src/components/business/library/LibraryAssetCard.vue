<template>
  <div class="tinix-lib-cell asset-card">
    <button
      type="button"
      class="asset-card__select"
      :title="name"
      draggable="false"
      @click.stop="emit('select')"
      @mousedown="emit('start', $event)"
      @mousemove="emit('move', $event)"
      @mouseup="emit('stop', $event)"
      @dragstart="emit('start', $event)"
    >
      <el-image
        class="asset-card__thumb"
        :class="{ 'asset-card__thumb--mask': mask }"
        :src="thumb"
        fit="contain"
        loading="lazy"
      />
      <span class="asset-card__name">{{ name }}</span>
      <span v-if="textEditability" class="asset-card__status" :data-status="textEditability">
        {{ $t('tinix.ui.library.' + textEditability) }}
      </span>
    </button>
    <slot />
  </div>
</template>

<script lang="ts" setup>
defineProps<{
  thumb: string
  name: string
  mask?: boolean
  textEditability?: 'editable' | 'fixed' | 'partial' | 'unknown'
}>()
const emit = defineEmits<{
  select: []
  start: [event: MouseEvent]
  move: [event: MouseEvent]
  stop: [event: MouseEvent]
}>()
</script>

<style lang="less" scoped>
.asset-card {
  min-width: 0;
  border: 1px solid #e2e6ec;
  border-radius: 6px;
  background: #f8fafc;
}
.asset-card__select {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  width: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  color: #242f3e;
  text-align: left;
  cursor: grab;
}
.asset-card__select:focus-visible {
  outline: 2px solid #325bb5;
  outline-offset: 2px;
}
.asset-card__thumb {
  box-sizing: border-box;
  width: 100%;
  aspect-ratio: 1;
  padding: 6px;
  border-radius: 5px 5px 0 0;
  pointer-events: none;
}
.asset-card__thumb--mask {
  background: #687482;
  padding: 10px;
}
.asset-card__name {
  pointer-events: none;
  overflow-wrap: anywhere;
  min-height: 2.6em;
  margin: 5px 6px;
  font-size: 12px;
  line-height: 1.3;
}
.asset-card__status {
  pointer-events: none;
  align-self: flex-start;
  margin: 0 5px 5px;
  padding: 3px 5px;
  border-radius: 4px;
  background: #e7ebf0;
  color: #354457;
  font-size: 11px;
  line-height: 1.25;
}
.asset-card__status[data-status='editable'] {
  background: #deefe6;
  color: #1e5135;
}
.asset-card__status[data-status='partial'] {
  background: #f3ead4;
  color: #624a17;
}
</style>
