<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { fetchAdminUsers } from '../services/adminUsers'
import { buildDownloadUrl } from '../services/files'

const props = defineProps({ modelValue: { type: Array, default: () => [] }, users: { type: Array, default: () => [] }, disabled: Boolean })
const emit = defineEmits(['update:modelValue'])
const searching = ref(false), options = ref([])
const dropdownOpen = ref(false)
let timer, sequence = 0
const rows = computed(() => {
  const known = new Map([...props.users, ...options.value].map(user => [user.featureCode, user]))
  return [...new Set([...props.modelValue, ...options.value.map(user => user.featureCode)])].map(code => {
    const user = known.get(code) || { featureCode: code, nickname: code }
    return { ...user, name: user.nickname || user.username || code }
  })
})
function update(codes) {
  if (codes.length > 50) message.warning('最多选择 50 位鸣谢用户')
  emit('update:modelValue', codes.slice(0, 50))
}
function search(keyword = '') {
  clearTimeout(timer)
  const request = ++sequence
  searching.value = true
  timer = setTimeout(async () => {
    try {
      const result = await fetchAdminUsers({ keyword, size: 20 })
      if (request === sequence) options.value = [...options.value.filter(user => props.modelValue.includes(user.featureCode)), ...result.content]
    } catch (error) { if (request === sequence) message.error('用户搜索失败，请重试') }
    finally { if (request === sequence) searching.value = false }
  }, 250)
}
watch(() => props.disabled, disabled => { if (disabled) { clearTimeout(timer); sequence++; searching.value = false; dropdownOpen.value = false } })
onBeforeUnmount(() => { clearTimeout(timer); sequence++ })
</script>

<template>
  <a-select mode="multiple" :value="modelValue" :disabled="disabled" show-search :filter-option="false" option-label-prop="label"
    :loading="searching" :open="dropdownOpen" :max-tag-count="'responsive'" placeholder="搜索昵称或低空号，选择鸣谢用户" style="width:100%"
    @update:value="update" @search="search" @focus="search('')" @dropdown-visible-change="dropdownOpen = $event" @keydown.esc.capture.stop="dropdownOpen = false">
    <a-select-option v-for="user in rows" :key="user.featureCode" :value="user.featureCode" :label="user.name">
      <span class="release-user-option"><a-avatar :size="24" :src="buildDownloadUrl(user.avatarUrl)">{{ user.name.slice(0, 1) }}</a-avatar><span>{{ user.name }}</span><small>{{ user.featureCode }}</small></span>
    </a-select-option>
  </a-select>
</template>

<style scoped>
.release-user-option{display:flex;align-items:center;gap:8px;min-width:0}.release-user-option small{color:var(--admin-muted);font-size:12px;margin-left:auto}.release-user-option>span:nth-child(2){overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
</style>
