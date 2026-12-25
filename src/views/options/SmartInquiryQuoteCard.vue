<script setup>
import { computed, onUnmounted, ref, watch } from 'vue'
import { Clock, RefreshRight } from '@element-plus/icons-vue'
import OutlineActionButton from '../../components/OutlineActionButton.vue'
import InquiryFeedbackState from './InquiryFeedbackState.vue'
import { inquiryLimits } from './inquiryModel.js'
import { feedbackRows, formatInquiryValue, inquiryColumns } from './inquiryTable.js'

const props = defineProps({
  itemIds: { type: Array, required: true },
  items: { type: Array, required: true },
  paused: Boolean,
})
const emit = defineEmits(['reinquire', 'modify', 'progress'])

const now = ref(Date.now())
const cardItems = computed(() => props.itemIds
  .map(id => props.items.find(item => item.id === id)).filter(Boolean))
const cards = computed(() => cardItems.value.flatMap(feedbackRows))
const labels = Object.fromEntries(inquiryColumns.map(({ key, label }) => [key, label]))
const metrics = ['structure', 'tenor', 'currency', 'rate', 'feedback', 'size']
const details = ['rules', 'remark', 'inquiryNo']
const returnedCount = computed(() => cardItems.value.filter(item => item.status !== 'pending').length)
const allReturned = computed(() => cardItems.value.length > 0 && returnedCount.value >= cardItems.value.length)
const resultTitle = computed(() => {
  if (!allReturned.value) return '询价进度'
  const states = new Set(cards.value.map(row => row.reply))
  return states.size === 1 && !states.has('已反馈') ? cards.value[0].reply : '报价完成'
})
watch(returnedCount, () => emit('progress'))
const expiresAt = computed(() => {
  const times = cardItems.value.filter(item => item.status === 'quoted' && item.expiresAt)
    .map(item => new Date(item.expiresAt).getTime())
  return times.length ? Math.min(...times) : null
})
let timer
watch(expiresAt, value => {
  clearInterval(timer)
  now.value = Date.now()
  if (value) timer = setInterval(() => { now.value = Date.now() }, 1000)
}, { immediate: true })
onUnmounted(() => clearInterval(timer))
const remainingMs = computed(() => expiresAt.value == null ? null : Math.max(0, expiresAt.value - now.value))
const countdown = computed(() => {
  if (remainingMs.value == null) return ''
  const seconds = Math.ceil(remainingMs.value / 1000)
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
})
const steps = computed(() => [
  { label: '提交询价', state: 'done' },
  { label: '向交易商询价中', state: returnedCount.value === 0 ? 'active' : 'done' },
  { label: `报价返回中 ${returnedCount.value}/${cardItems.value.length} 个组合`, state: allReturned.value ? 'done' : returnedCount.value > 0 ? 'active' : 'todo' },
  { label: '报价完成', state: allReturned.value ? 'done' : 'todo' },
])
</script>

<template>
  <section class="smart-quote-card" aria-label="询价报价">
    <header class="smart-quote-head">
      <strong>{{ resultTitle }} · {{ cardItems.length }} 个组合</strong>
      <span v-if="allReturned && countdown" class="smart-countdown" :class="{ warning: remainingMs <= inquiryLimits.warningMs }">
        <el-icon><Clock /></el-icon>有效期 {{ countdown }}
      </span>
    </header>

    <ol v-if="!allReturned" class="smart-steps" aria-label="询价进度">
      <li v-for="step in steps" :key="step.label" :class="`is-${step.state}`">
        <span class="smart-step-dot" aria-hidden="true" />
        <span>{{ step.label }}</span>
      </li>
    </ol>
    <div class="smart-quote-list">
      <article v-for="row in cards" :key="row.id" class="smart-quote-item">
        <header class="smart-instrument">
          <strong>{{ row.item.name }}（{{ row.item.code }}.{{ row.item.market }}）</strong>
          <span class="smart-reply">{{ labels.reply }} <InquiryFeedbackState :row="row" /></span>
          <el-button type="primary" size="small" :disabled="paused || !allReturned"
            @click="emit('reinquire', [row.item])">重询</el-button>
        </header>
        <dl class="smart-quote-main">
          <div v-for="key in metrics" :key="key">
            <dt>{{ labels[key] }}</dt>
            <dd :class="key" :title="key === 'rate' && row.quote?.isBest ? '最优报价' : undefined">
              {{ formatInquiryValue(row, key) }}
            </dd>
          </div>
        </dl>
        <dl class="smart-quote-details">
          <div v-for="key in details" :key="key">
            <dt>{{ labels[key] }}</dt>
            <dd>{{ formatInquiryValue(row, key) }}</dd>
          </div>
        </dl>
      </article>
    </div>
    <p class="smart-quote-done">模拟报价仅供参考</p>
    <footer class="smart-quote-actions">
      <OutlineActionButton v-if="cardItems.length > 1" :disabled="paused || !allReturned" @click="emit('reinquire', cardItems)">
        <el-icon><RefreshRight /></el-icon>全部重询
      </OutlineActionButton>
      <el-button class="smart-secondary" :disabled="paused || !allReturned" @click="emit('modify')">改参数再询</el-button>
    </footer>
  </section>
</template>

<style scoped>
.smart-quote-card{border:1px solid var(--el-border-color-light);border-radius:5px;background:var(--el-fill-color-light);color:var(--el-text-color-primary);overflow:hidden}
.smart-quote-head{display:flex;align-items:center;justify-content:space-between;padding:9px 10px;border-bottom:1px solid var(--el-border-color-lighter)}
.smart-quote-head strong{font-size:13px}
.smart-countdown{display:inline-flex;align-items:center;gap:4px;color:#e3c269;font-variant-numeric:tabular-nums}
.smart-countdown.warning{color:var(--el-color-warning)}
.smart-steps{display:flex;flex-wrap:wrap;gap:6px 14px;margin:0;padding:10px;list-style:none;color:var(--el-text-color-secondary)}
.smart-steps li{display:inline-flex;align-items:center;gap:6px}
.smart-step-dot{width:8px;height:8px;border-radius:50%;background:#454c57;flex:none}
.smart-steps li.is-done{color:var(--el-text-color-regular)}
.smart-steps li.is-done .smart-step-dot{background:var(--el-color-primary)}
.smart-steps li.is-active{color:#e3c269}
.smart-steps li.is-active .smart-step-dot{background:var(--el-color-primary);animation:smart-pulse 1s ease-in-out infinite}
@keyframes smart-pulse{50%{opacity:.35}}
@media (prefers-reduced-motion:reduce){.smart-steps li.is-active .smart-step-dot{animation:none}}
.smart-quote-done{margin:0;padding:8px 10px;color:var(--el-text-color-secondary)}
.smart-quote-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:10px;padding:4px 10px 0}
.smart-quote-item{min-width:0;padding:10px 12px;border-radius:6px;background:var(--el-fill-color-blank);line-height:18px;font-variant-numeric:tabular-nums}
.smart-quote-item dl,.smart-quote-item dd{margin:0}
.smart-instrument { display:flex; flex-wrap:wrap; align-items:center; gap:4px 10px; }
.smart-instrument strong { margin-right:auto; font-size:13px; overflow-wrap:anywhere; }
.smart-instrument .el-button { width:48px; height:24px; font-weight:600; }
.smart-reply { display:flex; gap:6px; align-items:center; line-height:20px; }
.smart-reply, .smart-quote-item dt { color:var(--el-text-color-secondary); }
.smart-quote-main {
  display:grid;
  grid-template-columns:repeat(3,minmax(0,1fr));
  gap:8px 4px;
  padding:10px 0;
}
.smart-quote-main>div:nth-child(3n+2) { text-align:center; }
.smart-quote-main>div:nth-child(3n) { text-align:right; }
.smart-quote-main dd { padding-top:2px; font-size:14px; font-weight:600; overflow-wrap:anywhere; }
.smart-quote-main .structure { color:#ff3039; }
.smart-quote-main .rate, .smart-quote-main .feedback { color:#429fff; }
.smart-quote-details { display:grid; gap:5px; padding-top:8px; border-top:1px solid var(--el-border-color-light); }
.smart-quote-details>div { display:flex; justify-content:space-between; gap:10px; }
.smart-quote-details dt { flex:none; }
.smart-quote-details dd { overflow-wrap:anywhere; white-space:pre-wrap; text-align:right; }
.smart-quote-actions{display:flex;gap:8px;padding:10px;border-top:1px solid var(--el-border-color-lighter)}
.smart-quote-actions .el-button{margin:0;font-size:12px}
.smart-quote-actions :deep(.ft-outline-action){height:32px;padding:0 14px}
</style>
