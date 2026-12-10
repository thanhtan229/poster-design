import { computed, onBeforeUnmount, ref, shallowRef } from 'vue'

type Category = { cate: string | number; name: string }
type Page = { cate?: string | number; search: string; page: number; pageSize: number }
type Result<T> = { list: T[]; total: number }

/** [TINIX] One paging session per submitted query and category. */
export function useLibrarySearch<T>(fetchPage: (options: Page) => Promise<Result<T>>) {
  const category = ref<Category | null>(null)
  const keyword = ref('')
  const query = ref('')
  const items = shallowRef<T[]>([])
  const loading = ref(false)
  const done = ref(false)
  const failed = ref(false)
  const showingResults = computed(() => !!category.value || !!query.value)
  const session = ref(0)
  let page = 0

  async function load() {
    if (!showingResults.value || loading.value || done.value || failed.value) return
    const request = session.value
    loading.value = true
    const pageSize = 20
    try {
      const result = await fetchPage({ cate: category.value?.cate, search: query.value, page: page + 1, pageSize })
      if (request !== session.value) return
      if (!Array.isArray(result?.list)) throw new Error('Invalid library page')
      items.value = items.value.concat(result.list)
      page += 1
      done.value = result.list.length < pageSize || items.value.length >= result.total
    } catch {
      if (request === session.value) failed.value = true
    } finally {
      if (request === session.value) loading.value = false
    }
  }

  function reset() {
    session.value += 1
    page = 0
    items.value = []
    done.value = false
    failed.value = false
    loading.value = false
    return load()
  }

  function search(value: string) {
    keyword.value = value
    query.value = value.trim().replace(/\s+/g, ' ')
    return reset()
  }

  function selectCategory(value: Category | null) {
    category.value = value
    return reset()
  }

  function retry() {
    failed.value = false
    return load()
  }

  onBeforeUnmount(() => { session.value += 1 })

  return { category, keyword, query, items, loading, done, failed, showingResults, session, load, reset, search, selectCategory, retry }
}

export function assetDisplayName(item: { title?: string; name?: string }): string {
  const title = typeof item.title === 'string' ? item.title.trim() : ''
  return title || (typeof item.name === 'string' ? item.name.trim() : '')
}

/** Discard async drag preparation if a click has already ended. */
export async function prepareLibraryDrag<T>(preparation: Promise<T>): Promise<T | undefined> {
  const controller = new AbortController()
  const onRelease = () => controller.abort()
  window.addEventListener('mouseup', onRelease, { capture: true, once: true, signal: controller.signal })
  window.addEventListener('blur', onRelease, { once: true, signal: controller.signal })
  try {
    const result = await preparation
    return controller.signal.aborted ? undefined : result
  } finally {
    controller.abort()
  }
}
