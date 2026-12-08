<script setup>
import { computed, ref } from 'vue'
import { message, Modal } from 'ant-design-vue'
import { fetchGenesisAllocation, saveGenesisAllocation } from '../services/memberGifts'

const emit = defineEmits(['saved'])
const input = ref('')
const member = ref(null)
const total = ref(1)
const positions = ref([])
const moveFrom = ref(null)
const loading = ref(false)
const saving = ref(false)
const error = ref('')
const location = ref()
const page = ref(1)
const available = computed(() => (member.value?.booths || []).filter(b => b.state !== 'OCCUPIED'))
const byId = computed(() => new Map(available.value.map(b => [b.id,b])))
function label(id) {
  const b = byId.value.get(id)
  if (!b) return ''
  const index = member.value.halls.findIndex(h => h.code === b.hallCode)
  return member.value.halls[index].name + ' · ' + 'ABCD'[Math.floor((b.number-1)/25)] + '区 · ' +
    'ABCDE'[index] + String(b.number).padStart(3,'0')
}
const choices = computed(() => {
  const used = new Set(positions.value.map(p => p.boothId))
  return available.value.filter(b => !used.has(b.id)).map(b => ({value:b.id, label:label(b.id)}))
})
const remaining = computed(() => total.value - positions.value.length)
const canSave = computed(() => member.value && Number.isInteger(total.value) && total.value >= 0 &&
  total.value <= member.value.booths.length && remaining.value >= 0 && !saving.value && moveFrom.value === null)
function display(data) {
  member.value = data
  positions.value = data.booths.filter(b => b.state === 'MINE').map(b => ({fromId:b.id, boothId:b.id}))
  total.value = positions.value.length + (data.founder ? data.remaining : 1)
  location.value = undefined
  moveFrom.value = null
  page.value = 1
}
async function lookup() {
  const code = input.value.trim().toUpperCase()
  if (!/^[A-Z0-9]{6}$/.test(code)) { error.value='请输入 6 位低空号'; return }
  if (loading.value || saving.value) return
  loading.value = true
  member.value = null
  error.value = ''
  try { display(await fetchGenesisAllocation(code)) }
  catch (e) { error.value = e.response?.data?.message?.zh || e.message }
  finally { loading.value = false }
}
function selectPosition(id) {
  const existing = positions.value.find(p => p.boothId === moveFrom.value)
  if (existing) existing.boothId = id
  else positions.value.push({fromId:null, boothId:id})
  total.value = Math.max(total.value || 0, positions.value.length)
  moveFrom.value = null
  location.value = undefined
}
function remove(row) {
  positions.value = positions.value.filter(p => p.boothId !== row.boothId)
  if (moveFrom.value === row.boothId) moveFrom.value = null
  page.value = Math.min(page.value, Math.max(1, Math.ceil(positions.value.length/8)))
}
function confirm() {
  if (!canSave.value) return
  const user = member.value
  const gift = !user.founder
  const payload = {revision:user.revision, total:total.value, positions:positions.value.map(p=>({...p}))}
  const retained = new Set(payload.positions.map(p=>p.fromId))
  const removed = user.booths.filter(b=>b.state==='MINE' && !retained.has(b.id))
  const bound = removed.filter(b=>b.bound).map(b=>label(b.id))
  const releaseNotice = removed.length ? ' 将释放原有展位 ' + removed.length + ' 个。' : ''
  const bindingNotice = bound.length ? ' 同时解除以下展位的商户绑定：' + bound.join('、') + '。' : ''
  Modal.confirm({
    title:gift ? '确认赠送创世星民' : '确认调整展位',
    content:user.username + '（' + user.featureCode + '）配置后共有 ' + total.value +
      ' 个展位，其中指定位置 ' + positions.value.length + ' 个，可自选 ' + remaining.value + ' 个。' + releaseNotice + bindingNotice,
    okText:gift ? '确认赠送' : '保存调整', cancelText:'取消',
    async onOk() {
      if (saving.value) return
      saving.value = true
      error.value = ''
      try {
        display(await saveGenesisAllocation(user.featureCode,payload))
        message.success(gift ? '已赠送创世星民' : '展位已更新')
        emit('saved')
      } catch (e) { error.value=e.response?.data?.message?.zh || e.message }
      finally { saving.value=false }
    }
  })
}
</script>

<template>
  <a-card title="创世星民赠送与展位">
    <a-space direction="vertical" size="middle" class="genesis-form">
      <a-space wrap>
        <a-input v-model:value="input" :maxlength="6" placeholder="输入用户低空号" aria-label="用户低空号"
          :disabled="loading || saving" @input="member=null; error=''" @pressEnter="lookup" />
        <a-button :loading="loading" :disabled="saving" @click="lookup">查询用户</a-button>
      </a-space>
      <a-alert v-if="error" type="error" show-icon :message="error" />
      <template v-if="member">
        <a-space wrap><strong>{{member.username}}（{{member.featureCode}}）</strong>
          <a-tag>{{member.founder ? '已开通创世星民' : '待赠送创世星民'}}</a-tag>
        </a-space>
        <a-space wrap><label for="genesis-total">展位总数</label>
          <a-input-number id="genesis-total" v-model:value="total" :min="0" :max="member.booths.length" :precision="0" :disabled="saving" />
          <span v-if="remaining >= 0">已指定 {{positions.length}} 个，用户可自选 {{remaining}} 个</span>
          <a-typography-text v-else type="danger">请先移除多余的指定位置</a-typography-text>
        </a-space>
        <a-space wrap>
          <a-select v-model:value="location" show-search option-filter-prop="label" :options="choices"
            :placeholder="moveFrom === null ? '搜索并添加展位' : '选择新的展位位置'" aria-label="选择展位位置"
            class="location-select" :disabled="saving" @select="selectPosition" />
          <a-button v-if="moveFrom !== null" @click="moveFrom=null">取消移位</a-button>
        </a-space>
        <a-table v-if="positions.length" :data-source="positions" row-key="boothId" size="small"
          :pagination="positions.length > 8 ? {current:page,pageSize:8,showSizeChanger:false} : false"
          @change="p => page=p.current" :columns="[{title:'指定位置',key:'position'},{title:'操作',key:'actions'}]">
          <template #bodyCell="{column,record}">
            <template v-if="column.key==='position'">{{label(record.boothId)}} <a-tag v-if="byId.get(record.fromId)?.bound">已绑定商户</a-tag></template>
            <a-space v-else wrap>
              <a-button size="small" :disabled="saving" @click="moveFrom=record.boothId">{{moveFrom===record.boothId ? '选择新位置中' : '移位'}}</a-button>
              <a-button size="small" :disabled="saving" @click="remove(record)">移除</a-button>
            </a-space>
          </template>
        </a-table>
        <a-button type="primary" :disabled="!canSave" :loading="saving" @click="confirm">{{member.founder ? '保存展位调整' : '赠送创世星民'}}</a-button>
      </template>
    </a-space>
  </a-card>
</template>

<style scoped>
.genesis-form { width: 100%; }
.location-select { width: min(320px, 70vw); }
</style>
