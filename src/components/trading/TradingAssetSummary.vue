<script setup>
import { ref, useId } from 'vue'
import { ArrowDownBold, View, Hide, InfoFilled } from '@element-plus/icons-vue'
defineProps({ assetsVisible:Boolean, assetsCollapsed:Boolean, realtimeAvailable:Number, referenceNav:Number, portfolioMarketValue:Number, portfolioFloatingPnl:Number, portfolioDailyRealizedPnl:Number, floatingPnlClass:String, assetAmountParts:Function })
const emit = defineEmits(['toggle-visibility','update:collapsed'])
const showRealizedPnl = ref(false)
const realizedPnlId = useId()
const money = value => Number(value).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})
const signedMoney = value => `${Number(value)>0?'+':''}${money(value)}`
function toggleAssetsVisible() { emit('toggle-visibility') }
</script>
<template>
<section class="compact-assets ticket-assets is-portfolio-summary" :class="{ 'is-collapsed': assetsCollapsed, 'shows-realized-pnl': showRealizedPnl, 'has-asset-summary-footer': !assetsCollapsed && portfolioDailyRealizedPnl != null }" aria-label="账户资金"><div class="asset-summary-heading"><span>资产账户概要</span><button class="asset-visibility" type="button" :aria-label="assetsVisible ? '隐藏资金数值' : '查看资金数值'" @click="toggleAssetsVisible"><el-icon><View v-if="assetsVisible" /><Hide v-else /></el-icon></button>
  <button class="asset-collapse" type="button" :aria-label="assetsCollapsed ? '展开资产账户概要' : '收起资产账户概要'" @click="emit('update:collapsed', !assetsCollapsed)"><el-icon><ArrowDownBold /></el-icon></button></div><div v-show="!assetsCollapsed" class="asset-summary-grid"><slot name="metrics"><div class="asset-metric asset-available"><span>大账户实时可用</span><el-tooltip v-if="assetsVisible" placement="top" popper-class="asset-value-popper"><template #content><span class="asset-large-value"><template v-for="part in assetAmountParts(realtimeAvailable)" :key="`${part.value}${part.unit}`"><b>{{ part.value }}</b><i v-if="part.unit">{{ part.unit }}</i></template></span></template><b class="asset-number">{{ money(realtimeAvailable) }}</b></el-tooltip><b v-else class="asset-number">••••••••</b><small>CNY</small></div>
  <div v-if="referenceNav !== undefined" class="asset-metric">
    <span class="reference-nav-label">
      参考NAV
      <el-tooltip content="此字段仅供参考，参考NAV = 账户资金余额 + 当前持仓浮动盈亏" :trigger="['hover', 'focus']" placement="top" popper-class="order-help-popper">
        <button type="button" class="total-help" aria-label="参考NAV说明"><el-icon><InfoFilled /></el-icon></button>
      </el-tooltip>
    </span>
    <el-tooltip v-if="assetsVisible && referenceNav !== null" placement="top" popper-class="asset-value-popper">
      <template #content>
        <span class="asset-large-value">
          <template v-for="part in assetAmountParts(referenceNav)" :key="`${part.value}${part.unit}`">
            <b>{{ part.value }}</b><i v-if="part.unit">{{ part.unit }}</i>
          </template>
        </span>
      </template>
      <b class="asset-number">{{ money(referenceNav) }}</b>
    </el-tooltip>
    <b v-else class="asset-number">{{ assetsVisible ? '--' : '••••••••' }}</b>
    <small>CNY</small>
  </div>
  <div class="asset-metric"><span>持仓市值</span><el-tooltip v-if="assetsVisible" placement="top" popper-class="asset-value-popper"><template #content><span class="asset-large-value"><template v-for="part in assetAmountParts(portfolioMarketValue)" :key="`${part.value}${part.unit}`"><b>{{ part.value }}</b><i v-if="part.unit">{{ part.unit }}</i></template></span></template><b class="asset-number">{{ money(portfolioMarketValue) }}</b></el-tooltip><b v-else class="asset-number">••••••••</b><small>CNY</small></div>
  <div v-if="showRealizedPnl && portfolioDailyRealizedPnl != null" :id="realizedPnlId" class="asset-metric">
    <span>日内实现盈亏(总)</span>
    <el-tooltip v-if="assetsVisible" placement="top" popper-class="asset-value-popper">
      <template #content>
        <span class="asset-large-value">
          <template v-for="part in assetAmountParts(portfolioDailyRealizedPnl, true)" :key="`${part.value}${part.unit}`">
            <b>{{ part.value }}</b><i v-if="part.unit">{{ part.unit }}</i>
          </template>
        </span>
      </template>
      <b class="asset-number" :class="{ 'is-positive': portfolioDailyRealizedPnl > 0, 'is-negative': portfolioDailyRealizedPnl < 0 }">{{ signedMoney(portfolioDailyRealizedPnl) }}</b>
    </el-tooltip>
    <b v-else class="asset-number">••••••••</b>
    <small>CNY</small>
  </div>
  <div class="asset-metric"><span>浮动盈亏</span><el-tooltip v-if="assetsVisible" placement="top" popper-class="asset-value-popper"><template #content><span class="asset-large-value"><template v-for="part in assetAmountParts(portfolioFloatingPnl, true)" :key="`${part.value}${part.unit}`"><b>{{ part.value }}</b><i v-if="part.unit">{{ part.unit }}</i></template></span></template><b class="asset-number" :class="floatingPnlClass">{{ signedMoney(portfolioFloatingPnl) }}</b></el-tooltip><b v-else class="asset-number">••••••••</b><small>CNY</small></div></slot></div>
  <footer v-if="!assetsCollapsed && portfolioDailyRealizedPnl != null" class="asset-summary-footer">
    <button type="button" class="asset-summary-more" :aria-expanded="showRealizedPnl" :aria-controls="showRealizedPnl ? realizedPnlId : undefined" @click="showRealizedPnl = !showRealizedPnl">{{ showRealizedPnl ? '收起' : '更多' }}</button>
  </footer>
</section>
</template>

<style scoped>
.reference-nav-label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.reference-nav-label .total-help {
  flex: none;
}
</style>
