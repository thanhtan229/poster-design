<template>
  <div class="library-results-status" role="status">
    <template v-if="loading">{{ $t('common.loadingMore') }}</template>
    <template v-else-if="failed">
      {{ $t('tinix.ui.library.searchFailed') }}
      <button type="button" @click="emit('retry')">{{ $t('tinix.ui.library.retry') }}</button>
    </template>
    <template v-else-if="empty">
      {{ $t('tinix.ui.library.noResults') }}
      <button v-if="canClear" type="button" @click="emit('clear')">{{ $t('tinix.ui.library.clearSearch') }}</button>
    </template>
  </div>
</template>

<script lang="ts" setup>
defineProps<{ loading: boolean; failed: boolean; empty: boolean; canClear: boolean }>()
const emit = defineEmits<{ retry: []; clear: [] }>()
</script>

<style scoped>
.library-results-status {
  padding: 0 12px;
  color: #475569;
  font-size: 13px;
  text-align: center;
}
.library-results-status button {
  margin-left: 4px;
  border: 0;
  background: transparent;
  color: #264eaa;
  text-decoration: underline;
  cursor: pointer;
}
</style>
