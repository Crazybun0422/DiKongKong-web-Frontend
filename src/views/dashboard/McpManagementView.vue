<script setup>
import { computed, onMounted, ref } from 'vue'
import { message, Modal } from 'ant-design-vue'
import http from '../../services/http'

const snapshot = ref(null)
const draft = ref(null)
const busy = ref(false)
const error = ref('')
const search = ref('')
const filter = ref('all')
const tab = ref('members')
const endpoint = '/admin/mcp'
const selectedOwner = ref(null)
const maxMinute = 20
const maxDay = 1000
const tools = {
  query_airspace: '综合空域查询',
  query_sky_glow: '火烧云分布与指数',
  query_temporary_zones: '临时禁飞通告',
  geocode_address: '地址转坐标',
  reverse_geocode: '坐标转地址',
}
const statuses = { connected: '已授权', idle: '未授权', expired: '已到期', blocked: '已暂停', ineligible: '无资格' }
const labels = { MAP: '地图', UOM: '适飞区', DJI: '大疆', TEMP: '临时管制', GLOW: '火烧云分布图' }
const outcomes = {
  OK: '完整返回', NEEDS_SELECTION: '待选择地点', MAP_UNAVAILABLE: '地图不可用',
  INVALID_INPUT: '输入有误', LOCATION_NOT_FOUND: '地点不明确',
  DATA_UNAVAILABLE: '空域数据不可用', GLOW_UNAVAILABLE: '火烧云预报暂不可用', INTERNAL_ERROR: '服务异常',
}
const sources = [
  ['mapEnabled', '腾讯地图', '地址与坐标互查'],
  ['uomEnabled', 'UOM 适飞区', '本地 KML 瓦片'],
  ['djiEnabled', '大疆飞行限制', '按机型查询'],
  ['temporaryEnabled', '临时禁飞区', '按位置和时段查询'],
]
const memberColumns = [
  { title: '用户 / 低空号', key: 'member', width: 160 },
  { title: '授权状态', key: 'status', width: 100 },
  { title: '客户端 / 回调地址', key: 'client', width: 204 },
  { title: '授权时间 / 到期时间', key: 'granted', width: 180 },
  { title: '最近调用', key: 'last_used', width: 156 },
  { title: '今日 / 累计', key: 'calls', width: 108 },
  { title: '操作', key: 'actions', width: 146 },
]
const metricColumns = [
  { title: '查询工具', key: 'tool', width: 170 },
  { title: '返回结果', key: 'result', width: 250 },
  { title: '今日调用', dataIndex: 'today', width: 100 },
  { title: '本月调用', dataIndex: 'calls', width: 100 },
  { title: '平均耗时', key: 'duration', width: 130 },
]
const status = (member) => {
  if (member.blocked) return 'blocked'
  if (!member.founder) return 'ineligible'
  if (member.connections?.length) return 'connected'
  if (!member.expires) return 'idle'
  return Number(member.expires) > snapshot.value.serverTime ? 'connected' : 'expired'
}
const members = computed(() => (snapshot.value?.members || []).map(user => ({ ...user, status: status(user) })))
const selectedMember = computed(() => members.value.find(u => u.uid === selectedOwner.value && u.connections?.length))
const filtered = computed(() => {
  const q = search.value.trim().toLowerCase()
  return members.value.filter(user =>
    (filter.value === 'all' || user.status === filter.value) &&
    [user.code, user.nickname, user.host, user.client, user.number_label,
      ...(user.connections || []).flatMap(c => [c.clientName, c.host])]
      .some(text => String(text ?? '').toLowerCase().includes(q)))
})
const metrics = computed(() => (snapshot.value?.metrics || []).map(m => ({
  ...m, key: m.tool + '-' + m.outcome,
  label: m.outcome.startsWith('PARTIAL_')
    ? '信息不全 · ' + m.outcome.slice(8).split('_').map(s => labels[s] || s).join('、')
    : outcomes[m.outcome] || m.outcome,
})))
function count(rows, field = 'calls') {
  return rows.reduce((sum, row) => sum + Number(row[field] || 0), 0)
}
const totals = computed(() => {
  const rows = metrics.value
  const calls = count(rows)
  const failed = rows.filter(r => !r.outcome.startsWith('PARTIAL_') && !['OK', 'NEEDS_SELECTION'].includes(r.outcome))
  return [
    ['已授权用户', members.value.filter(u => u.status === 'connected').length],
    ['今日调用', count(rows, 'today')],
    ['本月调用', calls],
    ['本月调用人数', snapshot.value?.activeUsers || 0],
    ['本月信息不全', count(rows.filter(r => r.outcome.startsWith('PARTIAL_')))],
    ['本月失败', count(failed)],
    ['平均耗时', calls ? Math.round(count(rows, 'duration') / calls) + ' ms' : '—'],
  ]
})
const changed = computed(() => draft.value && Object.keys(draft.value).some(k => draft.value[k] !== snapshot.value.settings[k]))
const valid = computed(() => Number.isInteger(draft.value?.minuteLimit) && draft.value.minuteLimit > 0 &&
  draft.value.minuteLimit <= maxMinute && Number.isInteger(draft.value.dayLimit) &&
  draft.value.dayLimit > 0 && draft.value.dayLimit <= maxDay)
const time = (epoch) => !epoch ? '—' : new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
}).format(new Date(epoch * 1000))

function report(e) {
  error.value = e.response?.data?.error_description || '无法更新 MCP 服务信息，请稍后重试。'
}
async function load() {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    const { data } = await http.get(endpoint)
    const keepDraft = changed.value
    snapshot.value = data
    if (!keepDraft) draft.value = { ...data.settings }
  } catch (e) { report(e) }
  finally { busy.value = false }
}
async function save() {
  if (!valid.value || !changed.value || busy.value) return
  busy.value = true
  error.value = ''
  try {
    const { data } = await http.put(endpoint, draft.value)
    snapshot.value.settings = data
    draft.value = { ...data }
    message.success('服务设置已保存')
  } catch (e) { report(e) }
  finally { busy.value = false }
}
function manage(member, action, connection) {
  const title = { suspend: '暂停此账号', resume: '恢复使用资格', revoke: '解除授权', revokeAll: '解除全部授权' }[action]
  const detail = {
    suspend: '此账号所有客户端的授权会立即失效，恢复资格后需重新连接。',
    resume: '恢复后，用户可以在小程序重新确认授权。',
    revoke: connection
      ? '确认解除 ' + connection.clientName + '（' + connection.host + '）的授权？其他客户端不受影响。'
      : '解除后，原客户端将无法继续查询，用户可以重新授权。',
    revokeAll: '该会员全部客户端的授权将立即失效。恢复使用时需分别重新授权。',
  }[action]
  Modal.confirm({
    title: title + ' · ' + member.code, content: detail, okText: title, cancelText: '取消',
    okType: action === 'resume' ? 'primary' : 'danger',
    async onOk() {
      if (busy.value) return
      busy.value = true
      error.value = ''
      try {
        await http.post(endpoint + '/' + member.uid + '/' + action, null,
          connection ? { params: { connectionId: connection.connectionId } } : undefined)
        message.success('已更新用户授权状态')
      } catch (e) { report(e); return }
      finally { busy.value = false }
      await load()
      if (!selectedMember.value) selectedOwner.value = null
    },
  })
}
onMounted(load)
</script>

<template>
  <div class="mcp-admin">
    <header>
      <div>
        <h1>MCP 服务管理</h1>
        <p>创世星民通过微信小程序授权，每个账号最多连接 {{ snapshot?.maxConnections || 4 }} 台客户端，所有客户端共享调用额度。</p>
      </div>
      <a-button :loading="busy" @click="load">刷新</a-button>
    </header>
    <a-alert v-if="error" type="error" show-icon :message="error" />
    <template v-if="snapshot">
      <div class="summary">
        <div v-for="[title, value] of totals" :key="title"><span>{{ title }}</span><strong>{{ value }}</strong></div>
      </div>
      <div class="endpoint">
        <a-tag :color="snapshot.settings.enabled ? 'green' : 'default'">{{ snapshot.settings.enabled ? '服务已开启' : '服务已关闭' }}</a-tag>
        <code>{{ snapshot.resource }}</code>
        <small>{{ time(snapshot.serverTime) }} 更新 · 北京时间</small>
      </div>
      <a-tabs v-model:activeKey="tab">
        <a-tab-pane key="members" tab="用户授权">
          <div class="controls">
            <a-input v-model:value="search" allow-clear placeholder="搜索低空号、昵称、星民编号或客户端" aria-label="搜索用户授权" />
            <a-select v-model:value="filter" aria-label="授权状态">
              <a-select-option value="all">全部状态</a-select-option>
              <a-select-option v-for="(label, value) of statuses" :key="value" :value="value">{{ label }}</a-select-option>
            </a-select>
          </div>
          <a-table row-key="uid" :columns="memberColumns" :data-source="filtered" :scroll="{ x: 1054 }"
            :pagination="{ pageSize: 10, showSizeChanger: false, showTotal: n => '共 ' + n + ' 人' }" size="small">
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'member'">
                <strong>{{ record.nickname || '低空用户' }}</strong>
                <small>{{ record.code }}{{ record.number_label ? ' · NO. ' + record.number_label : '' }}</small>
              </template>
              <a-tag v-else-if="column.key === 'status'" :color="record.status === 'connected' ? 'green' : record.blocked ? 'red' : 'default'">{{ statuses[record.status] }}</a-tag>
              <template v-else-if="column.key === 'client'">
                {{ record.client || '—' }}<small>{{ record.host }}</small>
                <small v-if="record.connections?.length > 1">共 {{ record.connections.length }} 台，显示最近授权的一台</small>
              </template>
              <template v-else-if="column.key === 'granted'">{{ time(record.granted) }}<small v-if="record.expires">{{ time(record.expires) }}</small></template>
              <template v-else-if="column.key === 'last_used'">{{ time(record.last_used) }}</template>
              <template v-else-if="column.key === 'calls'">{{ record.today }} / {{ record.total }}</template>
              <a-space v-else-if="column.key === 'actions'" :size="8">
                <a-button v-if="record.connections?.length > 1" type="link" size="small" :disabled="busy" @click="selectedOwner = record.uid">管理 {{ record.connections.length }} 台</a-button>
                <a-button v-else-if="record.status === 'connected'" type="link" size="small" :disabled="busy" @click="manage(record, 'revoke', record.connections?.[0])">解除授权</a-button>
                <a-button v-if="record.founder" type="link" size="small" :disabled="busy" @click="manage(record, record.blocked ? 'resume' : 'suspend')">{{ record.blocked ? '恢复' : '暂停' }}</a-button>
              </a-space>
            </template>
          </a-table>
        </a-tab-pane>
        <a-tab-pane key="usage" tab="调用统计">
          <p class="hint">本月按工具和返回结果汇总。缺少部分数据时单独统计。连接、列出工具与超额拦截不消耗查询额度。</p>
          <a-table row-key="key" :columns="metricColumns" :data-source="metrics" :scroll="{ x: 750 }" :pagination="false" size="small">
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'tool'">{{ tools[record.tool] }}<small>{{ record.tool }}</small></template>
              <template v-else-if="column.key === 'result'">{{ record.label }}</template>
              <template v-else-if="column.key === 'duration'">{{ Math.round(record.duration / record.calls) }} ms</template>
            </template>
          </a-table>
        </a-tab-pane>
        <a-tab-pane key="settings" tab="服务设置">
          <div class="panel">
            <div class="setting">
              <div><strong>开放空域查询 MCP</strong><small>关闭后暂停授权和查询，已授权的有效期继续计算。</small></div>
              <a-switch v-model:checked="draft.enabled" aria-label="开放空域查询 MCP" :disabled="busy" />
            </div>
            <p class="hint">按账号合并计数，每分钟最多 {{ maxMinute }} 次，每天最多 {{ maxDay }} 次。每日额度在北京时间零点恢复。</p>
            <div class="limits">
              <label>每人每分钟上限<a-input-number v-model:value="draft.minuteLimit" :min="1" :max="maxMinute" :precision="0" :disabled="busy" /></label>
              <label>每人每日上限<a-input-number v-model:value="draft.dayLimit" :min="1" :max="maxDay" :precision="0" :disabled="busy" /></label>
            </div>
            <h2>数据来源</h2>
            <div v-for="[field, name, detail] of sources" :key="field" class="setting">
              <div>
                <strong>{{ name }}</strong>
                <small>{{ detail }}{{ field === 'uomEnabled' ? ' · 版本 ' + (snapshot.uomVersion || '未指定') : '' }}</small>
                <small v-if="field === 'mapEnabled' && !snapshot.mapReady" class="warning">地图服务尚未就绪，请先在设置中配置。</small>
              </div>
              <a-switch v-model:checked="draft[field]" :aria-label="name" :disabled="busy" />
            </div>
            <p class="hint">关闭的数据源将标记为不可用。仅保留调用统计，不在 MCP 统计表保存地址、坐标和查询原文。</p>
            <div class="actions">
              <a-button type="primary" :disabled="!changed || !valid" :loading="busy" @click="save">保存设置</a-button>
              <a-button :disabled="busy || !changed" @click="draft = { ...snapshot.settings }">还原</a-button>
            </div>
          </div>
          <div class="panel">
            <h2>允许的回调地址</h2>
            <p>桌面客户端可使用本机回环地址。托管客户端需要在服务器 MCP_HTTPS_CALLBACKS 中配置完整的 HTTPS 回调地址。</p>
            <code v-for="uri of snapshot.callbacks" :key="uri">{{ uri }}</code>
            <small v-if="!snapshot.callbacks.length">当前仅允许本机回调。</small>
          </div>
        </a-tab-pane>
      </a-tabs>
      <a-modal v-if="selectedMember" :open="true" :title="'客户端授权 · ' + selectedMember.code"
        :footer="null" @cancel="selectedOwner = null">
        <div v-for="client in selectedMember.connections" :key="client.connectionId" class="mcp-device">
          <div>
            <strong>{{ client.clientName }}</strong>
            <div>{{ client.host }}</div>
            <div>授权时间 {{ time(client.grantedAt) }}</div>
            <div>到期时间 {{ time(client.expiresAt) }}</div>
            <div>最近调用 {{ time(client.lastUsedAt) }}</div>
          </div>
          <a-button danger size="small" :disabled="busy" @click="manage(selectedMember, 'revoke', client)">解除授权</a-button>
        </div>
        <a-button v-if="selectedMember.connections.length > 1" danger :disabled="busy" @click="manage(selectedMember, 'revokeAll')">解除全部授权</a-button>
      </a-modal>
    </template>
  </div>
</template>

<style scoped>
.mcp-admin { min-width: 0; color: var(--admin-text); display: grid; gap: 18px; grid-template-columns: minmax(0, 1fr); }
.mcp-device { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px; padding: 14px 0; border-top: 1px solid rgba(127,127,127,.22); font-size: 13px; line-height: 1.75; overflow-wrap: anywhere; }
.mcp-device > div { flex: 1 1 260px; min-width: 0; }
header, .endpoint, .controls, .setting, .actions, .limits { display: flex; align-items: center; gap: 14px; }
header, .setting { justify-content: space-between; }
header :deep(.ant-btn) { flex: none; white-space: nowrap; }
h1 { font-size: 26px; line-height: 1.3; color: var(--admin-text); margin: 0 0 6px; }
h2 { font-size: 16px; line-height: 1.4; color: var(--admin-text); margin: 0 0 8px; }
p, small, .summary span { color: var(--admin-muted); margin: 0; }
small { display: block; line-height: 1.6; margin-top: 3px; font-size: 12px; }
code { display: block; font-size: 13px; user-select: all; overflow-wrap: anywhere; }
.endpoint, .limits { flex-wrap: wrap; }
.endpoint small { margin: 0 0 0 auto; }
.summary, .panel { border: 1px solid var(--admin-line); background: var(--admin-surface); border-radius: 12px; }
.summary { display: grid; grid-template-columns: repeat(auto-fit, minmax(116px, 1fr)); padding: 8px; }
.summary div { padding: 12px; }
.summary span { font-size: 12px; }
.summary strong { font-size: 21px; display: block; margin-top: 5px; font-variant-numeric: tabular-nums; }
.controls, .hint { margin-bottom: 16px; }
.controls :deep(.ant-input-affix-wrapper) { max-width: 418px; }
.controls :deep(.ant-select) { min-width: 120px; }
.mcp-admin :deep(.ant-table-cell) { overflow-wrap: anywhere; }
.mcp-admin :deep(.ant-btn-link) { padding-left: 0; padding-right: 0; }
.panel { padding: 20px; margin: 0 0 14px; max-width: 820px; overflow-wrap: anywhere; }
.setting { border-bottom: 1px solid var(--admin-line); padding: 12px 0; }
.setting:first-child { padding-top: 0; }
.setting :deep(.ant-switch) { flex-shrink: 0; }
.limits { margin: 18px 0 24px; gap: 12px 28px; }
label { display: flex; align-items: center; gap: 10px; }
.panel .hint { margin-top: 14px; }
.panel code { margin-top: 8px; }
.warning { color: var(--admin-lime); }
@media(max-width: 680px){
  .mcp-admin { gap: 12px; }
  h1 { font-size: 21px; }
  header { align-items: flex-start; }
  .summary { grid-template-columns: repeat(2, minmax(0,1fr)); }
  .controls, .endpoint { align-items: stretch; flex-direction: column; gap: 10px; }
  .endpoint { align-items: flex-start; }
  .endpoint small { margin-left: 0; }
  .panel { padding: 14px; }
}
</style>
