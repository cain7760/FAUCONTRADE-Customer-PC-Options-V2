<script setup>
import { withoutShareUnit } from '../../../utils/tableQuantity.js'
import { inject } from 'vue'
import { InfoFilled, Search, Refresh } from '@element-plus/icons-vue'
import { money, signedMoney, price as formatPrice } from '../variantData'
import { chaseActionsVisible, tradingContextKey } from '../tradingContext'
import SortHeader from '../../../components/trading/SortHeader.vue'
import TradingOperationColumn from '../../../components/trading/TradingOperationColumn.vue'
import TradingTable from '../../../components/trading/TradingTable.vue'
const { assetUrl, systemRunning, query, positionType, table, tableRefreshKey, sortState, visibleColumnKeys, columnOptions, positionColumnDefaults, filtered, allRows, sortedRows, applyFilters, clearFilters, confirmExport, refreshTable, toggleSort, accountLabel, openChaseOrder, openClosePosition, copyableIdentifierCellClass, handleTableCellDoubleClick, handlePositionRowDoubleClick, sharesWithUnit } = inject(tradingContextKey)
const dailyRealizedProfitHint = '仅展示当日该持仓券平仓参考盈亏，不含手续费、佣金等费用；当日实现盈亏 =（平仓价 − 持仓均价）× 平仓股数；持仓均价按建仓先进先出规则计算，展示币种为标的对应的交易币种。'
</script>

<template>
          <div class="position-filters"><el-input v-model="query" :prefix-icon="Search" placeholder="代码 / 名称" aria-label="搜索持仓" clearable /><el-select v-model="positionType" placeholder="多空方向" aria-label="多空方向筛选" popper-class="variant-popper" :offset="2"><el-option label="全部" value="ALL"/><el-option label="多头" value="多"/><el-option label="空头" value="空"/></el-select><el-button class="filter-query" @click="applyFilters">查询</el-button><el-button link @click="clearFilters">重置</el-button><div class="table-toolbar-actions"><el-tooltip content="刷新当前表格" placement="top"><button class="refresh-table" aria-label="刷新持仓" @click="refreshTable"><el-icon><Refresh /></el-icon></button></el-tooltip><button class="export-positions" aria-label="导出持仓" title="导出当前持仓表格数据" @click="confirmExport('positions')"><el-icon><svg class="export-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3m0 0L7.5 7.5M12 3l4.5 4.5M4 11v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/></svg></el-icon></button></div></div>
          <TradingTable :key="`positions-${tableRefreshKey}`" ref="table" class="original-fields" :data="sortedRows" height="100%" :fit="false" row-key="id" empty-text="无匹配持仓，请调整或重置筛选" :cell-class-name="copyableIdentifierCellClass" @cell-dblclick="handleTableCellDoubleClick" @row-dblclick="handlePositionRowDoubleClick">
            <el-table-column type="index" fixed="left" label="序号" width="44" align="center" header-align="center" class-name="order-index-column" label-class-name="order-index-column" />
            <template v-for="columnKey in visibleColumnKeys" :key="columnKey">
              <el-table-column v-if="columnKey === 'direction'" prop="direction" label="多空方向" width="66" align="center" header-align="center" class-name="direction-column" label-class-name="direction-column"><template #default="{row}"><span class="direction-chip" :class="row.direction === '多' ? 'long' : 'short'"><img :src="assetUrl(row.direction === '多' ? 'direction-long.svg' : 'direction-short.svg')" alt="">{{ row.direction === '多' ? '做多' : '做空' }}</span></template></el-table-column>
              <el-table-column v-else-if="columnKey === 'code'" prop="code" fixed="left" width="80"><template #header><SortHeader label="证券代码" :direction="sortState.prop === 'code' ? sortState.direction : null" @sort="toggleSort('code')" /></template><template #default="{row}">{{ row.code }}.{{ row.market }}</template></el-table-column>
              <el-table-column v-else-if="columnKey === 'name'" prop="name" fixed="left" label="证券名称" width="76" />
              <el-table-column v-else-if="columnKey === 'price'" prop="price" width="126" align="right" header-align="right"><template #header><SortHeader label="持仓均价/最新价" numeric :direction="sortState.prop === 'price' ? sortState.direction : null" @sort="toggleSort('price')" /></template><template #default="{row}"><span class="dim">{{ formatPrice(row.cost, row.market) }}</span> / <span :class="row.change>=0?'up':'down'">{{ formatPrice(row.price, row.market) }}</span></template></el-table-column>
              <el-table-column v-else-if="columnKey === 'opening'" prop="opening" width="88" align="right" header-align="right"><template #header><SortHeader label="期初数量" numeric :direction="sortState.prop === 'opening' ? sortState.direction : null" @sort="toggleSort('opening')" /></template><template #default="{row}">{{ withoutShareUnit(sharesWithUnit(row.opening)) }}</template></el-table-column>
              <el-table-column v-else-if="columnKey === 'holdingQty'" prop="qty" width="112" align="right" header-align="right"><template #header><SortHeader label="持仓数量" numeric :direction="sortState.prop === 'qty' ? sortState.direction : null" @sort="toggleSort('qty')" /></template><template #default="{row}">{{ withoutShareUnit(sharesWithUnit(row.qty)) }}</template></el-table-column>
              <el-table-column v-else-if="columnKey === 'available'" prop="available" width="88" align="right" header-align="right"><template #header><SortHeader label="可用数量" numeric :direction="sortState.prop === 'available' ? sortState.direction : null" @sort="toggleSort('available')" /></template><template #default="{row}">{{ withoutShareUnit(sharesWithUnit(row.available)) }}</template></el-table-column>
              <el-table-column v-else-if="columnKey === 'valueWan'" prop="value" width="112" align="right" header-align="right"><template #header><SortHeader label="市值" numeric :direction="sortState.prop === 'value' ? sortState.direction : null" @sort="toggleSort('value')" /></template><template #default="{row}">{{ money(row.value) }}</template></el-table-column>
              <el-table-column v-else-if="columnKey === 'marginOccupied'" prop="marginOccupied" width="140" align="right" header-align="right"><template #header><SortHeader label="保证金占用(CNY)" numeric :direction="sortState.prop === 'marginOccupied' ? sortState.direction : null" @sort="toggleSort('marginOccupied')" /></template><template #default="{row}">{{ row.marginOccupied == null ? '--' : money(row.marginOccupied) }}</template></el-table-column>
              <el-table-column v-else-if="columnKey === 'marginRate'" prop="marginRate" width="76" align="right" header-align="right"><template #header><SortHeader label="保证金率" numeric :direction="sortState.prop === 'marginRate' ? sortState.direction : null" @sort="toggleSort('marginRate')" /></template><template #default="{row}">{{ row.marginRate.toFixed(2) }}%</template></el-table-column>
              <el-table-column v-else-if="columnKey === 'floatingProfit'" prop="floatingProfit" width="112" align="right" header-align="right"><template #header><SortHeader label="浮动盈亏" numeric :direction="sortState.prop === 'floatingProfit' ? sortState.direction : null" @sort="toggleSort('floatingProfit')" /></template><template #default="{row}"><span :class="row.floatingProfit >= 0 ? 'up' : 'down'">{{ signedMoney(row.floatingProfit) }}</span></template></el-table-column>
              <el-table-column v-else-if="columnKey === 'dailyRealizedProfit'" prop="dailyRealizedProfit" width="126" align="right" header-align="right">
                <template #header>
                  <span class="order-activity-heading">
                    <SortHeader label="当日实现盈亏" numeric :direction="sortState.prop === 'dailyRealizedProfit' ? sortState.direction : null" @sort="toggleSort('dailyRealizedProfit')" />
                    <el-tooltip :content="dailyRealizedProfitHint" :trigger="['hover', 'focus']" placement="top" popper-class="order-help-popper">
                      <button type="button" class="total-help" aria-label="当日实现盈亏说明"><el-icon><InfoFilled /></el-icon></button>
                    </el-tooltip>
                  </span>
                </template>
                <template #default="{ row }">
                  <span :class="{ up: row.dailyRealizedProfit > 0, down: row.dailyRealizedProfit < 0 }">{{ signedMoney(row.dailyRealizedProfit) }}</span>
                </template>
              </el-table-column>
              <el-table-column v-else-if="columnKey === 'currency'" prop="currency" label="币种" width="56" />
              <el-table-column v-else-if="columnKey === 'account'" prop="account" label="下单账户" width="132"><template #default="{row}">{{ accountLabel(row.account) }}</template></el-table-column>
              <el-table-column v-else-if="columnKey === 'market'" prop="market" label="市场" width="48"><template #default="{row}">{{ row.market === 'HK' ? '港股' : row.market === 'SZ' ? '深市' : '沪市' }}</template></el-table-column>
              <el-table-column v-else-if="columnKey === 'orderRemark'" prop="orderRemark" label="下单备注" width="128" show-overflow-tooltip><template #default="{row}">{{ row.orderRemark || '--' }}</template></el-table-column>
              <el-table-column v-else-if="columnKey === 'traderRemark'" prop="traderRemark" label="交易员备注" width="128" show-overflow-tooltip><template #default="{row}">{{ row.traderRemark || '--' }}</template></el-table-column>
            </template>
            <TradingOperationColumn v-model="visibleColumnKeys" :options="columnOptions" :defaults="positionColumnDefaults"><template #default="{ row }"><div v-if="row.direction === '多'" class="row-actions"><el-tooltip v-if="chaseActionsVisible" content="追加订单" placement="top" :show-after="300" popper-class="variant-popper order-action-popper"><span class="operation-tooltip"><button type="button" class="position-chase-action" aria-label="追加订单" :disabled="!systemRunning" @click.stop="openChaseOrder(row)">追</button></span></el-tooltip><el-tooltip content="平仓" placement="top" :show-after="300" popper-class="variant-popper order-action-popper"><span class="operation-tooltip"><button type="button" class="position-close-action" aria-label="平仓" :disabled="!systemRunning" @click.stop="openClosePosition(row)">平</button></span></el-tooltip></div></template></TradingOperationColumn>
          </TradingTable><footer class="positions-footer"><span>显示 {{ filtered.length }} / {{ allRows.length }} 条</span></footer>
</template>
