<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { message } from 'ant-design-vue'
import http from '../services/http'
import { buildDownloadUrl } from '../services/files'

const endpoint = '/community-passphrases/admin/circles'
const saved = ref(null), error = ref(''), loading = ref(false), saving = ref(false), open = ref(false)
const useDefault = ref(true), selected = ref([]), defaults = ref([]), options = ref([])
const selectionReady = ref(false)
const keyword = ref(''), page = ref(1), total = ref(0)
const size = 30
let version = 0, timer
const errorText = e => e?.response?.data?.message?.zh || e?.message || '加载失败，请重试'
const pagination = computed(() => ({ current: page.value, pageSize: size, total: total.value, showSizeChanger: false, showTotal: n => `共 ${n} 个群` }))
const rowSelection = computed(() => ({
  selectedRowKeys: useDefault.value ? defaults.value : selected.value,
  preserveSelectedRowKeys: true,
  getCheckboxProps: () => ({ disabled: loading.value || saving.value }),
  onChange: keys => { selected.value = keys; useDefault.value = false },
}))
const count = computed(() => (useDefault.value ? defaults.value : selected.value).length)
async function load(resetSelection = false) {
  const current = ++version
  loading.value = true; error.value = ''
  try {
    const { data } = await http.get(endpoint, { params: { keyword: keyword.value.trim(), page: page.value - 1, size } })
    if (current !== version) return
    if (!data?.success) throw new Error(data?.message?.zh || '排名群加载失败')
    const value = data.data
    options.value = value.items; total.value = value.total; defaults.value = value.defaultCircleIds
    if (resetSelection || !selectionReady.value) {
      saved.value = value; useDefault.value = value.useDefault; selected.value = [...value.circleIds]
      selectionReady.value = true
    }
  } catch (e) { if (current === version) error.value = errorText(e) }
  finally { if (current === version) loading.value = false }
}
function edit() {
  keyword.value = ''; page.value = 1; selectionReady.value = false; open.value = true
  load(true)
}
function search() {
  clearTimeout(timer); version++; page.value = 1; loading.value = true
  timer = setTimeout(() => load(), 300)
}
function changeMode(event) {
  if (event.target.value === false) selected.value = [...defaults.value]
}
function close() { clearTimeout(timer); version++; loading.value = false; open.value = false }
async function save() {
  if (loading.value || saving.value || error.value || !selectionReady.value) return
  saving.value = true
  try {
    const { data } = await http.put(endpoint, { useDefault: useDefault.value, circleIds: useDefault.value ? [] : selected.value })
    if (!data?.success) throw new Error(data?.message?.zh || '保存失败')
    saved.value = data.data; close(); message.success('排名群已保存')
  } catch (e) { message.error(errorText(e)) }
  finally { saving.value = false }
}
onMounted(() => load(true))
onBeforeUnmount(() => { clearTimeout(timer); version++ })
</script>

<template>
  <div class="ranking-settings">
    <h3>城市飞友圈排名</h3>
    <p>选择参与排名的社群，用户搜索和绑定使用同一范围。默认选择名称以「低空星球#」开头的已上架社群。</p>
    <div class="ranking-config-summary">
      <span v-if="saved">{{ saved.useDefault ? '默认城市群' : '自定义社群' }} · {{ saved.circleIds.length }} 个群</span>
      <span v-else-if="loading">加载中…</span>
      <a-button :loading="loading && !open" @click="edit">选择排名群</a-button>
    </div>
    <a-alert v-if="error && !open" type="error" show-icon :message="error" />
    <a-modal :open="open" title="选择排名群" :width="680" ok-text="保存配置" cancel-text="取消" :confirm-loading="saving"
      :ok-button-props="{ disabled: loading || !!error || !selectionReady }" :cancel-button-props="{ disabled: saving }"
      :closable="!saving" :mask-closable="!saving" :keyboard="!saving" @ok="save" @cancel="close">
      <a-radio-group v-model:value="useDefault" :disabled="loading || saving" @change="changeMode">
        <a-radio :value="true">默认城市群</a-radio><a-radio :value="false">自定义选择</a-radio>
      </a-radio-group>
      <p class="ranking-mode-hint">{{ useDefault ? '自动纳入已上架的「低空星球#」社群，新城市群上架后也会参与。' : '勾选的社群参与排名；跨页和搜索后，已选项会保留。' }}</p>
      <a-input-search v-model:value="keyword" placeholder="搜索群名称" allow-clear :maxlength="80" :disabled="saving || !selectionReady" @change="search" @search="search" />
      <div class="ranking-selection-count">已选择 {{ count }} 个群</div>
      <a-alert v-if="error" type="error" :message="error" show-icon><template #action><a-button @click="load()">重试</a-button></template></a-alert>
      <a-table class="ranking-options" :data-source="options" row-key="id" :loading="loading" :pagination="pagination"
        :row-selection="rowSelection" size="small" @change="value => { page = value.current; load() }">
        <a-table-column key="name" title="社群" data-index="name">
          <template #default="{ record }"><div class="ranking-option">
            <a-avatar :size="36" :src="buildDownloadUrl(record.avatar)">{{ record.name?.slice(0, 1) }}</a-avatar>
            <div><span>{{ record.name }}</span><small v-if="record.regionLabel">{{ record.regionLabel }}</small></div>
          </div></template>
        </a-table-column>
      </a-table>
      <p v-if="!useDefault && !selected.length" class="ranking-empty-hint">未选择社群，保存后排行榜和绑定列表将为空。</p>
    </a-modal>
  </div>
</template>

<style scoped>
h3{font-size:16px;margin:0 0 10px}p{color:var(--admin-muted);font-size:13px;line-height:1.7}
.ranking-config-summary{display:flex;align-items:center;gap:16px;flex-wrap:wrap;margin:16px 0}
.ranking-mode-hint{min-height:22px;margin:12px 0 16px}.ranking-selection-count{margin:12px 0;color:var(--admin-muted);font-size:13px}
.ranking-option{display:flex;align-items:center;gap:12px;min-width:0}.ranking-option .ant-avatar{flex-shrink:0}
.ranking-option>div{min-width:0;overflow-wrap:anywhere}.ranking-option small{display:block;margin-top:4px;color:var(--admin-muted)}
.ranking-options :deep(.ant-table-tbody>tr.ant-table-row-selected>td){background:transparent}
.ranking-empty-hint{color:#b77921}
</style>
