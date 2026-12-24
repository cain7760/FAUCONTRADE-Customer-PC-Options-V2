<script setup>
import { computed, onUnmounted, ref, watch } from 'vue'
import { Clock, RefreshRight } from '@element-plus/icons-vue'
import OutlineActionButton from '../../components/OutlineActionButton.vue'
import { inquiryLimits, inquiryRuleFields, quoteIsBest } from './inquiryModel.js'

const props = defineProps({
  itemIds: { type: Array, required: true },
  items: { type: Array, required: true },
  paused: Boolean,
  requoting: Boolean,
})
const emit = defineEmits(['reinquire', 'modify', 'progress'])

const now = ref(Date.now())
const cardItems = computed(() => props.itemIds
  .map(id => props.items.find(item => item.id === id)).filter(Boolean))
const formatAmount = value => Number(value).toLocaleString('en-US', { maximumFractionDigits: 2 })
const cards = computed(() => cardItems.value.flatMap(item =>
  item.quotes.length ? item.quotes.map(quote => ({ item, quote })) : [{ item }]))
const returnedCount = computed(() => cardItems.value.filter(item => item.status !== 'pending').length)
const allReturned = computed(() => cardItems.value.length > 0 && returnedCount.value >= cardItems.value.length)
const anyQuoted = computed(() => cardItems.value.some(item => item.status === 'quoted'))
const emptyCount = computed(() => cardItems.value.filter(item => item.status === 'empty').length)
const allExpired = computed(() => allReturned.value && !anyQuoted.value && emptyCount.value < cardItems.value.length)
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
      <strong>{{ allExpired ? '报价已失效' : allReturned ? (anyQuoted ? '报价完成' : '暂无报价') : '询价进度' }} · {{ cardItems.length }} 个组合</strong>
      <span v-if="allReturned && anyQuoted && countdown" class="smart-countdown" :class="{ warning: remainingMs <= inquiryLimits.warningMs }">
        <el-icon><Clock /></el-icon>有效期 {{ countdown }}
      </span>
    </header>

    <ol v-if="!allReturned" class="smart-steps" aria-label="询价进度">
      <li v-for="step in steps" :key="step.label" :class="`is-${step.state}`">
        <span class="smart-step-dot" aria-hidden="true" />
        <span>{{ step.label }}</span>
      </li>
    </ol>
    <p v-else-if="allExpired" class="smart-quote-done">本轮报价已失效，可按原参数重询或修改参数。</p>
    <p v-else-if="emptyCount" class="smart-quote-done">{{ emptyCount === cardItems.length ? '本轮暂无报价' : `其中 ${emptyCount} 个组合暂无报价` }}，可稍后重询。</p>
    <div class="smart-quote-list">
      <article v-for="{ item, quote } in cards" :key="quote?.id ?? item.id" class="smart-quote-item">
        <header class="smart-instrument">
          <div class="symbol-tags">
            <strong>{{ item.name }}（{{ item.code }}）</strong>
            <span title="结算币种">{{ item.currency }}</span>
          </div>
          <span v-if="quote">参考名义本金 {{ formatAmount(quote.capacity) }}万</span>
        </header>
        <dl class="smart-quote-main">
          <div>
            <dt>结构 / 期限</dt>
            <dd>{{ item.strike }}{{ item.direction === 'call' ? 'C' : 'P' }} {{ item.tenor }}</dd>
          </div>
          <div>
            <dt>询价规模</dt>
            <dd>{{ formatAmount(item.size) }}万</dd>
          </div>
          <div v-if="quote">
            <dt>报价(%)</dt>
            <dd :class="{ 'smart-best': quoteIsBest(item, quote) }">
              <template v-if="item.status === 'expired'">
                <s>{{ quote.rate.toFixed(2) }}%</s>
              </template>
              <template v-else>{{ quote.rate.toFixed(2) }}%</template>
              <span v-if="quoteIsBest(item, quote)" class="option-best" aria-label="最优报价">优</span>
            </dd>
            <span v-if="item.status === 'expired'" class="smart-quote-expired">报价已失效</span>
          </div>
          <div v-else class="smart-quote-state" :class="{ pending: item.status === 'pending' }">
            <dt v-if="item.status === 'pending'">询价中</dt>
            <dt v-else>{{ item.status === 'empty' ? '暂无报价' : '报价已失效' }}</dt>
          </div>
        </dl>
        <dl v-if="quote" class="smart-quote-rules">
          <div v-for="rule in inquiryRuleFields" :key="rule.key">
            <dt>{{ rule.label }}</dt>
            <dd>{{ quote[rule.key] }}</dd>
          </div>
        </dl>
      </article>
    </div>
    <p class="smart-quote-done">模拟报价仅供参考</p>
    <footer class="smart-quote-actions">
      <OutlineActionButton :disabled="paused || requoting || !allReturned" @click="emit('reinquire', itemIds)">
        <el-icon><RefreshRight /></el-icon>重询
      </OutlineActionButton>
      <el-button class="smart-secondary" :disabled="paused || requoting || !allReturned" @click="emit('modify')">改参数再询</el-button>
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
.smart-instrument{display:flex;align-items:center;flex-wrap:wrap;justify-content:space-between;gap:4px 8px}
.smart-instrument strong{font-size:13px}
.smart-instrument .symbol-tags{margin:0}
.smart-instrument .symbol-tags>span{padding-block:0;font-size:12px;line-height:20px}
.smart-instrument>span,.smart-quote-item dt,.smart-quote-expired,.smart-quote-main s{color:var(--el-text-color-secondary)}
.smart-quote-main,.smart-quote-rules{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;overflow-wrap:anywhere}
.smart-quote-main{padding:10px 0}
.smart-quote-main>div{display:grid;align-content:start;gap:3px}
.smart-quote-main>div:nth-child(2){justify-items:center}
.smart-quote-main>div:last-child{justify-items:end}
.smart-quote-main dd{display:flex;align-items:center;gap:4px;font-size:15px;line-height:20px;font-weight:600}
.smart-best{color:#e3c269}
.option-best{padding:0 3px;border-radius:3px;background:#b15b6a;color:#fff;font-size:11px;font-weight:400;line-height:16px}
.smart-quote-state.pending dt{color:#8cb6c7}
.smart-quote-rules{padding-top:9px;border-top:1px solid var(--el-border-color-light)}
.smart-quote-rules dd{padding-top:3px}
.smart-quote-rules>div:nth-child(2){text-align:center}
.smart-quote-rules>div:last-child{text-align:right}
.smart-quote-actions{display:flex;gap:8px;padding:10px;border-top:1px solid var(--el-border-color-lighter)}
.smart-quote-actions .el-button{margin:0;font-size:12px}
.smart-quote-actions :deep(.ft-outline-action){height:32px;padding:0 14px}
</style>
