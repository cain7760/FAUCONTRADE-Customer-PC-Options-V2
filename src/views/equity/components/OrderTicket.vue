<script setup>
import InstrumentSearchHistory from '../../../components/trading/InstrumentSearchHistory.vue'
import ExecutionTimeRange from '../../../components/trading/ExecutionTimeRange.vue'
import ExecutionAlgorithmTabs from '../../../components/trading/ExecutionAlgorithmTabs.vue'
import { executionDurationMinutes } from '../../../domain/orders/executionSchedule.js'
import { tradingTimeErrorKey } from '../../../composables/useTradingTime.js'
import { isValidPovDuration, povOrderTimeError, povParametersError, povExecutionTimeError, povParticipationError, resolvePovExecutionTime } from '../../../domain/orders/povSchedule.js'
import { inject, computed, nextTick, ref, watch } from 'vue'
import { ArrowDown, ArrowUp, Check, CircleClose, InfoFilled } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import { money, number } from '../variantData'
import { globalTradingConfig } from '../../../config/globalTradingConfig'
import { useDialogShortcuts } from '../../../composables/useDialogShortcuts'
import BaseDialog from '../../../components/BaseDialog.vue'
import DialogActions from '../../../components/DialogActions.vue'
import { defaultAlgorithmForMarket } from '../orderAlgorithmDefaults'
import { canUseMarketOrder, normalizeOrderType, orderTypeError } from '../orderMarketRules.js'
const props = defineProps({ instruments: Array, accounts: Array, symbol: Object, account: Object, quote: Object, paused: Boolean, lockedContext: Boolean, customerOrderReadonly: Boolean, closeMode: Boolean, showFramework: Boolean, ticketContext: Object, initialOrder: Object, counterparties: { type: Array, default: () => [] } })
const tradingTimeError = inject(tradingTimeErrorKey, () => '')
const emit = defineEmits(['select', 'account-select', 'order'])
const algorithmValues = ['POV', 'DMA', 'TWAP', 'VWAP']
const algorithmDisplay = value => value === 'none' ? 'DMA' : value
const initialAlgorithm = [props.initialOrder?.algorithm, props.ticketContext?.algorithm]
  .map(algorithmDisplay).find(value => algorithmValues.includes(value)) || defaultAlgorithmForMarket(props.symbol?.market)
const initialExecutionType = props.initialOrder?.executionType || props.ticketContext?.executionType
const executionType = ref(initialExecutionType === 'highTouch' ? 'highTouch' : 'lowTouch'), algorithm = ref(initialAlgorithm), algorithmPopoverVisible = ref(false), orderType = ref(normalizeOrderType(props.initialOrder?.type, props.symbol)), price = ref(props.initialOrder?.price), quantity = ref(props.initialOrder?.quantity), amount = ref(props.initialOrder?.amount), quantityMode = ref(props.initialOrder?.type === 'market' ? 'quantity' : props.initialOrder?.quantityMode || 'quantity'), fraction = ref(0), note = ref(props.initialOrder?.note || '')
const counterparty = ref(props.initialOrder?.counterparty || '')
const povHours = ref(props.initialOrder?.algorithmParams?.hours ?? 1)
const povMinutes = ref(props.initialOrder?.algorithmParams?.minutes ?? 0)
const povParticipation = ref(props.initialOrder?.algorithmParams?.participation ?? 25)
const draftAlgorithm = ref(algorithm.value)
const draftPovParticipation = ref(povParticipation.value)
const povExecutionTime = ref(props.initialOrder?.algorithmParams ? props.initialOrder.algorithmParams.executionTime?.slice() || null : ['', ''])
const draftPovExecutionTime = ref(null)
const algorithmConfigNow = ref(new Date())
const algorithmConfigTouched = ref(false)
const algorithmSummary = computed(() => {
  if (!['POV', 'TWAP', 'VWAP'].includes(algorithm.value)) return ''
  const range = povExecutionTime.value
  const time = range ? `${range[0]?.slice(0, 5) || '即时'}–${range[1]?.slice(0, 5) || '收盘'}` : `${povHours.value}h ${povMinutes.value}m`
  return `${time} ${povParticipation.value}%`
})
const symbolMarket = ref('ALL'), search = ref(''), unit = ref(props.initialOrder?.unit || 'shares'), amountUnit = ref(props.initialOrder?.amountUnit || 'yuan'), confirming = ref(false), quantityLimitError = ref(''), snapshot = ref(null)
const accountSearch = ref('')
const accountMenuVisible = ref(false)
const activeFrameworkAccountId = ref(props.account.id)
const frameworkId = ref(props.initialOrder?.frameworkId || props.account.frameworks?.[0]?.id || '')
const frameworkByAccount = ref({})
const instrumentSelect = ref(null), instrumentPopperWidth = ref(0)
const quantityInputKey = ref(0)
const quantityInput = ref(null)
const displaySymbolCode = ref(props.initialOrder?.symbolCode || props.symbol.code)
const manualInstruments = ref([])
const selectedManualInstrument = ref(null)
const manualInstrumentVisible = ref(false)
const manualInstrumentName = ref('')
const manualInstrumentCode = ref('')
const manualInstrumentMarket = ref('A')
const manualInstrumentError = ref('')
const manualInstrumentMarketOptions = [
  { label: 'A股', value: 'A' },
  { label: '港股', value: 'HK' },
  { label: '美股', value: 'US' },
]
const recentCodesByExecution = ref({ lowTouch: [props.symbol.code, '600036', '300750', '600519'], highTouch: [] })
const isManualOrder = computed(() => executionType.value === 'highTouch')
const sourceOrderSide = computed(() => props.closeMode ? 'sell' : ['buy', 'sell'].includes(props.initialOrder?.sourceOrderSide) ? props.initialOrder.sourceOrderSide : null)
const fieldsLocked = computed(() => props.lockedContext || props.customerOrderReadonly)
const isCustomManualInstrument = computed(() => isManualOrder.value && !!selectedManualInstrument.value?.isManual)
const selectableInstruments = computed(() => [...props.instruments, ...(isManualOrder.value ? manualInstruments.value : [])])
const ticketSymbol = computed(() => selectedManualInstrument.value || props.symbol)
const ticketCurrency = computed(() => ticketSymbol.value?.currency || (ticketSymbol.value?.market === 'HK' ? 'HKD' : ticketSymbol.value?.market === 'US' ? 'USD' : 'CNY'))
const marketOrderAllowed = computed(() => canUseMarketOrder(ticketSymbol.value))
const lotSize = computed(() => {
  if (!displaySymbolCode.value || ticketSymbol.value?.isManual) return null
  const value = Number(ticketSymbol.value?.lotSize)
  return Number.isInteger(value) && value > 0 ? value : 100
})
const lotSizeLabel = computed(() => lotSize.value ? `${number(lotSize.value)}股/手` : '')
const symbols = computed(() => selectableInstruments.value.filter(p => {
  const matchesMarket = symbolMarket.value === 'ALL' || p.market === symbolMarket.value
    || (symbolMarket.value === 'A' && ['SZ', 'SH'].includes(p.market))
  return matchesMarket && `${p.name}${p.code}`.toLowerCase().includes(search.value.toLowerCase())
}))
const recentSymbols = computed(() => (recentCodesByExecution.value[executionType.value] || []).map(code => selectableInstruments.value.find(item => item.code === code)).filter(Boolean))
const filteredAccounts = computed(() => {
  const keyword = accountSearch.value.trim().toLowerCase()
  return keyword ? props.accounts.filter(item => `${item.id}${item.name}`.toLowerCase().includes(keyword)) : props.accounts
})
const accountFrameworks = computed(() => props.account.frameworks || [])
const selectedFramework = computed(() => accountFrameworks.value.find(item => item.id === frameworkId.value) || accountFrameworks.value[0] || null)
const filteredFrameworkAccounts = computed(() => {
  const keyword = accountSearch.value.trim().toLowerCase()
  return props.accounts.filter(account => account.frameworks?.length && (!keyword || `${account.id}${account.name}`.toLowerCase().includes(keyword)))
})
const activeFrameworkAccount = computed(() => filteredFrameworkAccounts.value.find(account => account.id === activeFrameworkAccountId.value) || filteredFrameworkAccounts.value[0] || null)
function accountOptionLabel(item) {
  const framework = props.showFramework && item.id === props.account.id ? selectedFramework.value : null
  return `${item.id}·${item.name}${framework ? `【${framework.name}】` : ''}`
}
const estimatedPrice = computed(() => orderType.value === 'limit' ? price.value : ticketSymbol.value?.price)
const displayedAmount = computed({
  get: () => amount.value == null ? undefined : amountUnit.value === 'wan' ? amount.value / 10000 : amount.value,
  set: value => { amount.value = (Number(value) || 0) * (amountUnit.value === 'wan' ? 10000 : 1) },
})
const priceInvalid = computed(() => orderType.value === 'limit' && price.value === 0)
const selectedCounterparty = computed(() => counterparty.value && counterparty.value !== 'offline' ? counterparty.value : null)
const counterpartyValid = computed(() => !props.customerOrderReadonly || !!counterparty.value)
const sourceAccountValue = computed(() => props.customerOrderReadonly ? props.initialOrder?.accountValue || props.account.id : props.account.id)
const sourceAccountLabel = computed(() => props.customerOrderReadonly ? props.initialOrder?.accountLabel || accountOptionLabel(props.account) : accountOptionLabel(props.account))
const sourceFrameworkName = computed(() => props.customerOrderReadonly ? props.initialOrder?.frameworkName || '' : selectedFramework.value?.name || '')
const hasInvalidPovParameters = (hours, minutes, participation) => !isValidPovDuration(hours, minutes)
  || Number(participation) <= 0 || Number(participation) > 25
const povParameterError = computed(() => ['POV', 'TWAP', 'VWAP'].includes(algorithm.value) && hasInvalidPovParameters(povHours.value, povMinutes.value, povParticipation.value))
const draftPovParameterError = computed(() => draftAlgorithm.value === 'DMA' ? '' : povParametersError(ticketSymbol.value, { executionTime: draftPovExecutionTime.value, participation: draftPovParticipation.value }, algorithmConfigNow.value, true))
const draftPovTimeError = computed(() => draftAlgorithm.value === 'DMA' ? '' : povExecutionTimeError(ticketSymbol.value, draftPovExecutionTime.value || ['', ''], algorithmConfigNow.value))
const draftPovParticipationError = computed(() => draftAlgorithm.value === 'DMA' ? '' : povParticipationError(draftPovParticipation.value))
const algorithmValid = computed(() => !povParameterError.value)
const usesPercentage = computed(() => executionType.value === 'lowTouch' && quantityMode.value === 'percentage')
const percentageUnitLabel = computed(() => sourceOrderSide.value === 'buy' ? '最大可买' : sourceOrderSide.value === 'sell' ? '最大可卖' : '最大可买/可卖')
const visibleQuantityMode = computed({
  get: () => orderType.value === 'market' && quantityMode.value === 'amount' ? 'quantity' : quantityMode.value,
  set: mode => { quantityMode.value = mode },
})
const usesAmount = computed(() => visibleQuantityMode.value === 'amount')
const shares = computed(() => {
  if (!usesAmount.value) return (quantity.value || 0) * (unit.value === 'wan' ? 10000 : 1)
  const priceValue = Number(estimatedPrice.value)
  return priceValue > 0 && lotSize.value ? Math.floor((amount.value || 0) / priceValue / lotSize.value) * lotSize.value : 0
})
const lotInvalid = computed(() => !usesPercentage.value && !usesAmount.value && unit.value === 'shares' && lotSize.value && quantity.value > 0 && quantity.value % lotSize.value !== 0)
const isLargeAmount = computed(() => usesAmount.value && (amount.value || 0) > globalTradingConfig.largeOrderAmountCny)
const maxBuy = computed(() => selectedManualInstrument.value ? Number.MAX_SAFE_INTEGER : (estimatedPrice.value > 0 && lotSize.value ? Math.floor(props.account.cash / estimatedPrice.value / lotSize.value) * lotSize.value : 0))
const maxSell = computed(() => selectedManualInstrument.value ? Number.MAX_SAFE_INTEGER : Math.max(0, props.symbol.available))
function percentageShares(maximum) {
  const lot = lotSize.value || 100
  return Math.floor(maximum * fraction.value / 100 / lot) * lot
}
const buyShares = computed(() => usesPercentage.value ? percentageShares(maxBuy.value) : shares.value)
const sellShares = computed(() => usesPercentage.value ? percentageShares(maxSell.value) : shares.value)
const commonValid = computed(() => !!displaySymbolCode.value && !orderTypeError(orderType.value, ticketSymbol.value) && algorithmValid.value && counterpartyValid.value && (orderType.value === 'market' || price.value > 0))
function validQuantity(value) {
  return value > 0 && (isCustomManualInstrument.value ? Number.isInteger(value) : value % (lotSize.value || 100) === 0)
}
const canBuy = computed(() => !props.paused && commonValid.value && validQuantity(buyShares.value))
const canSell = computed(() => !props.paused && commonValid.value && validQuantity(sellShares.value))
const exceedsMaxBuy = computed(() => snapshot.value?.side === 'buy' && !snapshot.value.isManual && snapshot.value.quantity > maxBuy.value)
const confirmationTitle = computed(() => {
  if (!snapshot.value) return '确认订单'
  const action = snapshot.value.side === 'buy' ? '买入' : '卖出'
  const value = `${number(snapshot.value.quantity)} 股`
  return `确认${action} ${value}吗？`
})
function reset() { if (quantityMode.value === 'percentage') quantityMode.value = 'quantity'; quantity.value = undefined; amount.value = undefined; fraction.value = 0; quantityLimitError.value = ''; confirming.value = false }
function resetOrder() { reset(); note.value = '' }
function rememberRecent(code) {
  const scope = executionType.value
  const scopedCodes = recentCodesByExecution.value[scope] || []
  recentCodesByExecution.value = { ...recentCodesByExecution.value, [scope]: [code, ...scopedCodes.filter(item => item !== code)].slice(0, 4) }
}
function chooseSymbol(code) {
  if (props.customerOrderReadonly) return
  const instrument = selectableInstruments.value.find(item => item.code === code)
  if (!code || !instrument) return
  orderType.value = normalizeOrderType(orderType.value, instrument)
  displaySymbolCode.value = code
  rememberRecent(code)
  resetOrder()
  povExecutionTime.value = ['', '']
  algorithm.value = defaultAlgorithmForMarket(instrument.market)
  if (instrument.isManual) { selectedManualInstrument.value = instrument; quantityMode.value = 'quantity'; unit.value = 'shares'; price.value = undefined; return }
  selectedManualInstrument.value = null
  price.value = instrument.price
  emit('select', code)
}
function chooseRecentSymbol(code) { chooseSymbol(code); nextTick(() => instrumentSelect.value?.blur?.()) }
function removeRecentSymbol(code) {
  const scope = executionType.value
  recentCodesByExecution.value = { ...recentCodesByExecution.value, [scope]: (recentCodesByExecution.value[scope] || []).filter(item => item !== code) }
}
function clearInstrument() { displaySymbolCode.value = null; selectedManualInstrument.value = null; emit('select', null); search.value = ''; price.value = null; note.value = ''; reset(); confirming.value = false; nextTick(() => { quantity.value = undefined; amount.value = undefined; quantityInputKey.value += 1 }) }
function handleInstrumentVisible(visible) { if (visible) { search.value = ''; nextTick(() => { instrumentPopperWidth.value = Math.round(instrumentSelect.value?.$el?.getBoundingClientRect().width || 0) }) } }
function openManualInstrument() { if (!isManualOrder.value) return; manualInstrumentName.value = search.value.trim(); manualInstrumentCode.value = ''; manualInstrumentMarket.value = 'A'; manualInstrumentError.value = ''; manualInstrumentVisible.value = true }
function saveManualInstrument() {
  const name = manualInstrumentName.value.trim()
  const code = manualInstrumentCode.value.trim()
  if (!name || !code) { manualInstrumentError.value = '请填写标的名称和代码'; return }
  const instrument = { name, code, market: manualInstrumentMarket.value, price: null, available: 0, isManual: true }
  manualInstruments.value = [instrument, ...manualInstruments.value.filter(item => item.code !== code)]
  selectedManualInstrument.value = instrument
  displaySymbolCode.value = code
  povExecutionTime.value = ['', '']
  algorithm.value = defaultAlgorithmForMarket(instrument.market)
  search.value = ''
  price.value = undefined
  rememberRecent(code)
  resetOrder()
  manualInstrumentVisible.value = false
}
function handleAccountVisible(visible) { accountMenuVisible.value = visible; if (!visible) accountSearch.value = '' }
function openAccountFrameworkMenu() {
  if (props.customerOrderReadonly) return
  activeFrameworkAccountId.value = props.account.id
  handleAccountVisible(true)
}
function selectFrameworkForAccount(account, preferredId) {
  const frameworks = account?.frameworks || []
  return frameworks.find(item => item.id === preferredId)
    || frameworks.find(item => item.id === frameworkByAccount.value[account?.id])
    || frameworks[0]
    || null
}
function applyAccountFramework(account, preferredId) {
  frameworkId.value = selectFrameworkForAccount(account, preferredId)?.id || ''
}
function handleAccountFrameworkChange(accountId, nextFrameworkId) {
  if (props.customerOrderReadonly) return
  const nextAccount = props.accounts.find(item => item.id === accountId)
  const nextFramework = nextAccount?.frameworks?.find(item => item.id === nextFrameworkId)
  if (!nextAccount || !nextFramework) return
  frameworkByAccount.value = { ...frameworkByAccount.value, [accountId]: nextFramework.id }
  frameworkId.value = nextFramework.id
  if (accountId !== props.account.id) emit('account-select', accountId)
}
function openAlgorithmConfig() {
  algorithmConfigTouched.value = false
  if (props.customerOrderReadonly) return
  algorithmConfigNow.value = new Date()
  draftAlgorithm.value = algorithm.value
  draftPovExecutionTime.value = povExecutionTime.value?.slice() || ['', '']
  draftPovParticipation.value = povParticipation.value
}
function cancelAlgorithmConfig() { algorithmPopoverVisible.value = false }
function confirmAlgorithmConfig() {
  algorithmConfigNow.value = new Date()
  if (draftPovParameterError.value) return
  algorithm.value = draftAlgorithm.value
  if (algorithm.value === 'DMA') { algorithmPopoverVisible.value = false; return }
  povExecutionTime.value = draftPovExecutionTime.value?.slice() || ['', '']
  const duration = executionDurationMinutes(ticketSymbol.value, povExecutionTime.value, algorithmConfigNow.value, true, true)
  if (duration > 0) {
    povHours.value = Math.floor(duration / 60)
    povMinutes.value = duration % 60
  }
  povParticipation.value = draftPovParticipation.value
  algorithmPopoverVisible.value = false
}
let applyingInitialOrder = false
watch(() => props.symbol.code, code => { if (selectedManualInstrument.value || props.customerOrderReadonly) return; displaySymbolCode.value = code; price.value = props.symbol.price; povExecutionTime.value = ['', '']; algorithm.value = defaultAlgorithmForMarket(props.symbol.market); resetOrder() })
watch(() => props.initialOrder, value => {
  if (!value) return
  applyingInitialOrder = true
  displaySymbolCode.value = value.symbolCode || props.symbol.code
  selectedManualInstrument.value = null
  executionType.value = value.executionType === 'highTouch' ? 'highTouch' : 'lowTouch'
  algorithm.value = value.algorithm === 'none' ? 'DMA' : algorithmValues.includes(value.algorithm) ? value.algorithm : defaultAlgorithmForMarket(props.symbol.market)
  orderType.value = normalizeOrderType(value.type, ticketSymbol.value)
  price.value = value.price
  quantity.value = value.quantity
  amount.value = value.amount
  quantityMode.value = value.type === 'market' ? 'quantity' : value.quantityMode || 'quantity'
  unit.value = value.unit || 'shares'
  amountUnit.value = value.amountUnit || 'yuan'
  note.value = value.note || ''
  counterparty.value = value.counterparty || ''
  applyAccountFramework(props.account, value.frameworkId)
  povExecutionTime.value = value.algorithmParams?.executionTime?.slice() || null
  povHours.value = value.algorithmParams?.hours ?? 1
  povMinutes.value = value.algorithmParams?.minutes ?? 0
  povParticipation.value = value.algorithmParams?.participation ?? 25
  nextTick(() => { applyingInitialOrder = false })
}, { deep: true })
watch(() => props.account.id, () => { if (props.customerOrderReadonly) return; applyAccountFramework(props.account); resetOrder() })
watch([ticketSymbol, orderType], () => {
  orderType.value = normalizeOrderType(orderType.value, ticketSymbol.value)
  confirming.value = false
}, { immediate: true })
watch(unit, () => { if (!props.customerOrderReadonly && !applyingInitialOrder) reset() })
watch(quantityMode, mode => { if (mode !== 'percentage' && !props.customerOrderReadonly && !applyingInitialOrder) reset() })
watch(executionType, () => { if (props.customerOrderReadonly) return; selectedManualInstrument.value = null; displaySymbolCode.value = props.symbol.code; search.value = ''; price.value = props.symbol.price; resetOrder() })
watch(() => props.quote, value => { if (!props.customerOrderReadonly && value && !selectedManualInstrument.value) { orderType.value = 'limit'; price.value = value.price } })
watch(price, () => { if (!props.closeMode && !usesPercentage.value) fraction.value = 0; confirming.value = false })
watch([orderType, quantity, amount, quantityMode, unit, amountUnit], () => { quantityLimitError.value = '' })
watch([shares, maxSell], ([value, maximum]) => {
  if (props.closeMode && !usesPercentage.value) fraction.value = maximum > 0 ? Math.min(100, Math.max(0, value / maximum * 100)) : 0
}, { immediate: true })
function size(value) {
  if (props.customerOrderReadonly) return
  quantityMode.value = 'percentage'
  fraction.value = value
  quantityLimitError.value = ''
  confirming.value = false
}
async function focusManualQuantity() {
  if (!usesPercentage.value || props.customerOrderReadonly) return
  quantityMode.value = 'quantity'
  unit.value = 'shares'
  // Let the mode/unit watchers clear the previous values before initializing zero.
  await nextTick()
  quantity.value = 0
  fraction.value = 0
  await nextTick()
  quantityInput.value?.focus()
}
function stepPrice(direction) { if (props.customerOrderReadonly) return; const current = Number(price.value) || 0; price.value = Number((Math.max(0, current + direction * .01)).toFixed(2)) }
function preview(side) {
  if (props.paused) return
  if (sourceOrderSide.value && side !== sourceOrderSide.value) return
  if (!(side === 'buy' ? canBuy.value : canSell.value)) return
  const povTimeError = povOrderTimeError({ ...ticketSymbol.value, algorithm: algorithm.value, executionType: executionType.value })
  if (povTimeError) { ElMessage.error(povTimeError); return }
  const scheduleError = ['POV', 'TWAP', 'VWAP'].includes(algorithm.value) && executionType.value !== 'highTouch'
    ? povParametersError(ticketSymbol.value, { hours: povHours.value, minutes: povMinutes.value, participation: povParticipation.value, executionTime: povExecutionTime.value }) : ''
  if (scheduleError) { ElMessage.error(scheduleError); return }
  const orderQuantity = side === 'buy' ? buyShares.value : sellShares.value
  if (side === 'sell' && !props.initialOrder?.skipQuantityLimit && !isCustomManualInstrument.value && orderQuantity > maxSell.value) {
    quantityLimitError.value = '当前订单数量超出最大可卖，请重新输入。'
    return
  }
  const id = Date.now()
  snapshot.value = { id, orderNo: `WT${id}`, account: sourceAccountValue.value, accountLabel: sourceAccountLabel.value, ...(props.showFramework && sourceFrameworkName.value ? { frameworkId: frameworkId.value, framework: sourceFrameworkName.value } : {}), ...(props.counterparties.length ? { counterparty: selectedCounterparty.value, executionChannel: selectedCounterparty.value ? 'counterparty' : 'offline' } : {}), ...(['POV', 'TWAP', 'VWAP'].includes(algorithm.value) ? { algorithmParams: { hours: Number(povHours.value), minutes: Number(povMinutes.value), participation: Number(povParticipation.value), executionTime: povExecutionTime.value?.slice() || null } } : {}), code: ticketSymbol.value.code, name: ticketSymbol.value.name, market: ticketSymbol.value.market, currency: ticketSymbol.value.currency || (ticketSymbol.value.market === 'HK' ? 'HKD' : 'CNY'), lotSize: lotSize.value, isManual: !!ticketSymbol.value.isManual, executionType: executionType.value, algorithm: algorithm.value, note: note.value.trim(), type: orderType.value, side, quantity: orderQuantity, inputAmount: usesAmount.value ? amount.value : null, price: orderType.value === 'limit' ? price.value : null, estimate: estimatedPrice.value * orderQuantity, status: '待报', runStatus: '正常', openClose: props.initialOrder?.openClose || (props.closeMode ? '平' : '开'), attribute: `${orderType.value === 'limit' ? '限价' : '市价'}·${usesAmount.value ? '金额' : '数量'}`, orderValueNumber: usesAmount.value ? amount.value : orderQuantity, orderValue: usesAmount.value ? `${money(amount.value || 0)} CNY` : `${number(orderQuantity)} 股`, filledQuantity: 0, filledPrice: null }
  confirming.value = true
}
function submit() {
  if (props.paused || !snapshot.value) { confirming.value = false; return }
  const error = orderTypeError(snapshot.value.type, snapshot.value)
  if (error) { ElMessage.error(error); confirming.value = false; return }
  const timeError = tradingTimeError()
  if (timeError) { ElMessage.error(timeError); return }
  const povTimeError = povOrderTimeError(snapshot.value)
  if (povTimeError) { ElMessage.error(povTimeError); return }
  const scheduleError = ['POV', 'TWAP', 'VWAP'].includes(snapshot.value.algorithm) && snapshot.value.executionType !== 'highTouch'
    ? povParametersError(snapshot.value, snapshot.value.algorithmParams || {}) : ''
  if (scheduleError) { ElMessage.error(scheduleError); return }
  // Demo submission uses current funds; production must use the backend order result.
  if (snapshot.value.side === 'buy' && !snapshot.value.isManual && snapshot.value.estimate > props.account.cash) {
    ElMessage.error('下单失败，最大可用不足')
    return
  }
  const order = { ...snapshot.value }
  if (['POV', 'TWAP', 'VWAP'].includes(order.algorithm) && order.executionType !== 'highTouch' && order.algorithmParams?.executionTime) {
    order.algorithmParams = { ...order.algorithmParams, executionTime: resolvePovExecutionTime(order, order.algorithmParams?.executionTime) }
    const [start, end] = order.algorithmParams.executionTime
    if (!start || !end || start >= end) { ElMessage.error('结束时间须晚于开始时间'); return }
  }
  emit('order', order)
  if (order.side === 'buy') {
    ElMessage.success({ message: '操作成功', icon: Check, customClass: 'order-buy-success' })
  } else {
    ElMessage.success('操作成功。')
  }
  resetOrder()
}
useDialogShortcuts(confirming, { confirm: submit, cancel: () => { confirming.value = false } })
useDialogShortcuts(manualInstrumentVisible, { confirm: saveManualInstrument, cancel: () => { manualInstrumentVisible.value = false }, confirmOnInput: true })
</script>

<template>
  <div class="order-form" :class="{ 'is-paused': paused, 'is-manual': executionType === 'highTouch', 'is-customer-order-readonly': customerOrderReadonly }" :inert="paused ? '' : undefined" :aria-disabled="paused">
    <p v-if="paused" class="order-paused-notice">当前时间系统暂停交易，暂不支持下单</p>
    <section class="order-context-block">
      <div class="execution-type-block">
        <el-radio-group v-model="executionType" class="execution-type" :disabled="customerOrderReadonly" :aria-readonly="customerOrderReadonly"><el-radio-button label="lowTouch">系统单</el-radio-button><el-radio-button label="highTouch">手工单</el-radio-button></el-radio-group>
      </div>
      <div v-if="showFramework" class="order-account-block order-account-framework-block" :class="{ 'is-account-menu-open': accountMenuVisible }">
        <div class="field-caption"><span>下单账户</span></div>
        <el-popover v-model:visible="accountMenuVisible" trigger="click" :disabled="customerOrderReadonly" :teleported="false" placement="bottom-end" :width="296" :offset="4" popper-class="variant-popper trs-order-account-popper trs-account-framework-popper" @show="openAccountFrameworkMenu" @hide="handleAccountVisible(false)"><template #reference><button type="button" class="order-account-framework-trigger" :disabled="customerOrderReadonly" :aria-expanded="accountMenuVisible" :aria-label="customerOrderReadonly ? `下单账户 ${sourceAccountLabel}` : '选择下单账户和客户框架'"><span>{{ sourceAccountLabel }}<template v-if="sourceFrameworkName">【{{ sourceFrameworkName }}】</template></span><svg v-if="!customerOrderReadonly" class="algorithm-chevron" :class="{ 'is-open': accountMenuVisible }" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="m3 4.5 3 3 3-3" /></svg></button></template><div class="account-framework-menu"><div class="account-dropdown-search" @click.stop><el-input v-model="accountSearch" placeholder="搜索下单账户" clearable /></div><div class="account-framework-columns"><div class="account-framework-column"><button v-for="item in filteredFrameworkAccounts" :key="item.id" type="button" :class="{ active: item.id === activeFrameworkAccount?.id }" @click="activeFrameworkAccountId = item.id"><span>{{ item.id }}·{{ item.name }}</span><b>›</b></button><p v-if="!filteredFrameworkAccounts.length">未找到下单账户</p></div><div class="account-framework-column is-framework"><div class="account-framework-column-title">客户框架</div><template v-if="activeFrameworkAccount"><button v-for="framework in activeFrameworkAccount.frameworks" :key="framework.id" type="button" :class="{ active: activeFrameworkAccount.id === account.id && framework.id === frameworkId }" @click="handleAccountFrameworkChange(activeFrameworkAccount.id, framework.id); accountMenuVisible = false"><span>{{ framework.name }}</span><b v-if="activeFrameworkAccount.id === account.id && framework.id === frameworkId">✓</b></button></template><p v-else>请选择下单账户</p></div></div></div></el-popover>
      </div>
      <div v-else class="order-account-block" :class="{ 'is-account-menu-open': accountMenuVisible }">
        <div class="field-caption"><span>下单账户</span></div>
        <el-select :disabled="fieldsLocked" :model-value="account.id" @visible-change="handleAccountVisible" @update:model-value="id => emit('account-select', id)" :aria-label="`下单账户 ${accountOptionLabel(account)}`" :teleported="!showFramework" :placement="showFramework ? 'bottom-end' : 'bottom-start'" :fallback-placements="showFramework ? ['bottom-end'] : ['bottom-start', 'top-start', 'right', 'left']" :fit-input-width="showFramework" :offset="showFramework ? 4 : 12" :popper-class="showFramework ? 'variant-popper order-account-popper trs-order-account-popper' : 'variant-popper order-account-popper'"><template #header><div class="account-dropdown-search" @click.stop><el-input v-model="accountSearch" placeholder="搜索下单账户" clearable /></div></template><el-option v-for="item in filteredAccounts" :key="item.id" :label="accountOptionLabel(item)" :value="item.id" /></el-select>
      </div>
      <div v-if="counterparties.length" class="order-account-block order-counterparty-block">
        <div class="field-caption"><span>上手方</span></div>
        <el-select v-model="counterparty" clearable placeholder="请选择" aria-label="上手方" popper-class="variant-popper"><el-option v-for="item in counterparties" :key="typeof item === 'string' ? item : item.value" :label="typeof item === 'string' ? item : item.label" :value="typeof item === 'string' ? item : item.value" /></el-select>
      </div>
    </section>
    <section class="order-symbol-block">
      <div class="field-caption"><span>下单标的</span><div class="symbol-tags"><span>{{ ticketCurrency }}</span><el-tooltip content="40% IA"><span>40% IA</span></el-tooltip></div></div>
      <div class="instrument-select-wrap"><el-select :disabled="fieldsLocked" ref="instrumentSelect" v-model="displaySymbolCode" filterable :filter-method="v => search = v" @visible-change="handleInstrumentVisible" @change="chooseSymbol" :popper-style="instrumentPopperWidth ? { width: `${instrumentPopperWidth}px`, minWidth: `${instrumentPopperWidth}px` } : undefined" placeholder="搜索标的名称 / 代码" aria-label="下单标的" class="instrument-select" popper-class="variant-popper instrument-popper" placement="bottom-start" :offset="4">
        <template #header><div class="instrument-select-header"><InstrumentSearchHistory :items="recentSymbols" @select="chooseRecentSymbol" @remove="removeRecentSymbol" /><div class="instrument-market-tabs"><button v-for="item in [['ALL','全部'],['A','A股'],['HK','港股'],['US','美股']]" :key="item[0]" type="button" :class="{ active: symbolMarket === item[0] }" @mousedown.prevent @click="symbolMarket = item[0]">{{ item[1] }}</button></div></div></template>
        <template #empty><div class="instrument-empty"><template v-if="isManualOrder && search.trim()"><b>未找到匹配标的</b><span>该标的不在系统标的库中，可手动新增后用于本次手工单。</span><el-button type="primary" @mousedown.prevent @click.stop="openManualInstrument">手动新增标的</el-button></template><span v-else>暂无匹配标的</span></div></template>
        <el-option v-for="s in symbols" :key="s.code" :label="`${s.name}（${s.code}）`" :value="s.code"><span class="instrument-option-label">{{ s.name }}（{{ s.code }}）</span></el-option>
      </el-select><button v-if="displaySymbolCode && !fieldsLocked" type="button" class="symbol-clear-button" aria-label="清空下单标的" title="清空下单标的" @click.stop="clearInstrument"><el-icon><CircleClose /></el-icon></button></div>
    </section>
    <section class="price-block">
      <template v-if="orderType === 'limit'"><div class="field-caption"><label for="variant-price">订单价格</label><el-radio-group v-model="orderType" class="quantity-mode order-price-type" size="small" :disabled="customerOrderReadonly" :aria-readonly="customerOrderReadonly"><el-radio-button label="limit">限价</el-radio-button><el-radio-button v-if="marketOrderAllowed" label="market">市价</el-radio-button></el-radio-group></div><div class="price-input-row" :class="{ 'is-error': priceInvalid }"><el-input-number id="variant-price" v-model="price" placeholder="请输入" :disabled="customerOrderReadonly" :step=".01" :precision="2" :controls="false" /><span class="price-stepper"><button type="button" aria-label="增加订单价格" :disabled="customerOrderReadonly" @click="stepPrice(1)"><el-icon><ArrowUp /></el-icon></button><button type="button" aria-label="减少订单价格" :disabled="customerOrderReadonly" @click="stepPrice(-1)"><el-icon><ArrowDown /></el-icon></button></span></div><span v-if="priceInvalid" class="price-error">订单价格不可为0，请重试</span></template>
      <template v-else><div class="field-caption"><span>订单价格</span><el-radio-group v-model="orderType" class="quantity-mode order-price-type" size="small" :disabled="customerOrderReadonly" :aria-readonly="customerOrderReadonly"><el-radio-button label="limit">限价</el-radio-button><el-radio-button v-if="marketOrderAllowed" label="market">市价</el-radio-button></el-radio-group></div><div class="market-price-note"><b>以市场价格成交</b></div></template>
    </section>
    <section class="quantity-block">
      <div class="field-caption"><label :for="usesPercentage ? 'variant-percentage' : usesAmount ? 'variant-amount' : 'variant-quantity'">{{ usesAmount ? '订单金额' : '订单数量' }}</label><div class="quantity-caption-actions"><span v-if="!usesAmount && lotSizeLabel" class="order-lot-tag">{{ lotSizeLabel }}</span><el-radio-group v-model="visibleQuantityMode" class="quantity-mode" size="small" :disabled="customerOrderReadonly" :aria-readonly="customerOrderReadonly"><el-radio-button label="quantity">数量</el-radio-button><el-radio-button v-if="orderType === 'limit'" label="amount">金额</el-radio-button></el-radio-group></div></div>
      <div v-if="usesPercentage" class="quantity-input-row percentage-input-row">
        <el-input id="variant-percentage" :model-value="`${fraction}%`" readonly aria-label="订单数量百分比" title="拖动滑块调整比例，聚焦后恢复为 0 股并手动输入" @focus="focusManualQuantity" />
        <span class="percentage-unit">{{ percentageUnitLabel }}</span>
      </div>
      <template v-else-if="!usesAmount"><div class="quantity-input-row" :class="{ 'is-error': lotInvalid || quantityLimitError }"><el-input-number ref="quantityInput" :key="quantityInputKey" id="variant-quantity" v-model="quantity" placeholder="请输入" :disabled="customerOrderReadonly" :min="isCustomManualInstrument ? 1 : undefined" :step="unit === 'wan' ? 1 : (isCustomManualInstrument ? 1 : (lotSize || 100))" :precision="0" :controls="false" /><el-select v-model="unit" :disabled="customerOrderReadonly" aria-label="数量单位" popper-class="variant-popper quantity-unit-popper" placement="bottom-end" :offset="4" :class="{ 'is-wan-unit': unit === 'wan' }"><el-option label="股" value="shares" /><el-option label="万股" value="wan" /></el-select></div><span v-if="lotInvalid || quantityLimitError" class="lot-error" role="alert">{{ lotInvalid ? '订单数量须为整手，请重新输入' : quantityLimitError }}</span></template>
      <div v-else class="quantity-input-row amount-input-row" :class="{ 'is-error': quantityLimitError, 'is-large-amount': isLargeAmount }"><el-input-number :key="quantityInputKey" id="variant-amount" v-model="displayedAmount" placeholder="请输入" :disabled="customerOrderReadonly" :step="amountUnit === 'wan' ? 1 : 1000" :precision="2" :controls="false" /><el-select v-model="amountUnit" :disabled="customerOrderReadonly" aria-label="金额单位" popper-class="variant-popper quantity-unit-popper" placement="bottom-end" :offset="4" :class="{ 'is-wan-unit': amountUnit === 'wan' }"><el-option label="元" value="yuan" /><el-option label="万元" value="wan" /></el-select></div><span v-if="usesAmount && quantityLimitError" class="lot-error" role="alert">{{ quantityLimitError }}</span>
      <el-slider v-if="executionType === 'lowTouch'" v-model="fraction" :disabled="customerOrderReadonly" :step="1" :marks="{0:'0%',25:'25%',50:'50%',75:'75%',100:'100%'}" @input="size" />
      <section class="order-account-block order-algorithm-block">
        <div class="field-caption"><span>算法</span></div>
        <ExecutionAlgorithmTabs :model-value="algorithm" :summary="algorithmSummary" v-model:draft-value="draftAlgorithm" v-model:visible="algorithmPopoverVisible" :disabled="customerOrderReadonly" @show="openAlgorithmConfig">
          <div class="execution-algorithm-menu">
            <div v-if="draftAlgorithm !== 'DMA'" class="algorithm-popper-params" :aria-label="`${draftAlgorithm} 参数`">
              <ExecutionTimeRange v-model="draftPovExecutionTime" :validation-error="algorithmConfigTouched ? draftPovTimeError : ''" :item="ticketSymbol" market-hours unrestricted hide-two-hour optional @update:model-value="algorithmConfigTouched = true" />
              <div class="algorithm-param-row">
                <span>市场成交占比</span>
                <div class="algorithm-param-input is-participation">
                  <el-input-number v-model="draftPovParticipation" :min="1" :max="25" :precision="0" :controls="false" :aria-label="`${draftAlgorithm}市场成交占比`" @change="algorithmConfigTouched = true" />
                  <i>%</i><small>不超过 25%</small>
                </div>
              </div>
              <p v-if="algorithmConfigTouched && draftPovParticipationError" class="algorithm-param-error" role="alert">{{ draftPovParticipationError }}</p>
            </div>
            <footer class="algorithm-menu-actions">
              <el-button size="small" @click="cancelAlgorithmConfig">取消</el-button>
              <el-button size="small" type="primary" :disabled="!!draftPovParameterError" @click="confirmAlgorithmConfig">确认</el-button>
            </footer>
          </div>
        </ExecutionAlgorithmTabs>
      </section>
      <div v-if="executionType === 'lowTouch'" class="capacity-pair" :class="{ 'is-single': lockedContext && sourceOrderSide }"><div v-if="!lockedContext || sourceOrderSide !== 'sell'">最大可买<b>{{ number(maxBuy) }} 股</b></div><div v-if="!lockedContext || sourceOrderSide === 'sell'"><div class="total-heading"><span>最大可卖</span><el-tooltip content="最大可卖(名本) = 持仓均价*卖出股数（卖出股数暂不支持碎股，不满足1手按照1手处理，向下取整）" placement="top" popper-class="order-help-popper"><button type="button" class="total-help" aria-label="最大可卖说明"><el-icon><InfoFilled /></el-icon></button></el-tooltip></div><b>{{ number(maxSell) }} 股</b></div></div>
    </section>
    <section v-if="executionType === 'highTouch' || customerOrderReadonly" class="order-note-block"><div class="field-caption"><label for="manual-order-note">备注</label></div><el-input id="manual-order-note" v-model="note" type="textarea" :rows="3" maxlength="200" show-word-limit placeholder="请输入备注" /></section>
    <section class="submit-block"><div class="trade-buttons"><el-button v-if="!sourceOrderSide || sourceOrderSide === 'buy'" class="buy-action" :disabled="!canBuy" @click="preview('buy')">买入</el-button><el-button v-if="!sourceOrderSide || sourceOrderSide === 'sell'" class="sell-action" :disabled="!canSell" @click="preview('sell')">卖出</el-button></div><template v-if="executionType === 'lowTouch'"><div class="order-totals"><div v-if="!lockedContext || sourceOrderSide !== 'sell'" class="total-item"><span>买入预估(股)</span><b>{{ buyShares ? number(buyShares) : '--' }}</b></div><div v-if="!lockedContext || sourceOrderSide === 'sell'" class="total-item"><div class="total-heading"><span>卖出预估(股)</span></div><b>{{ sellShares ? number(sellShares) : '--' }}</b></div><div v-if="!lockedContext || sourceOrderSide !== 'sell'" class="total-item"><span>买入金额(CNY)</span><b>{{ buyShares ? money(buyShares * (estimatedPrice || 0)) : '--' }}</b></div><div v-if="!lockedContext || sourceOrderSide === 'sell'" class="total-item"><div class="total-heading"><span>预估卖出金额(CNY)</span></div><b>{{ sellShares ? money(sellShares * (estimatedPrice || 0)) : '--' }}</b></div></div></template></section>
  </div>
  <BaseDialog v-model="confirming" :title="confirmationTitle" width="460px" align-center append-to-body class="variant-confirm order-confirm" :close-on-press-escape="false"><template v-if="snapshot"><div class="confirm-identity" :class="snapshot.side"><span>{{ snapshot.side === 'buy' ? '买入' : '卖出' }}</span><strong>{{ snapshot.name }}</strong><small>{{ snapshot.code }}</small></div><p v-if="exceedsMaxBuy" class="buy-capacity-warning" role="alert">订单数量大于最大可买数量，委托可能不会成功，请确认。</p><div class="confirm-key-metrics"><div><span>订单价格({{ snapshot.currency }})</span><b>{{ snapshot.type === 'limit' ? money(snapshot.price) : '市价' }}</b></div><div><span>订单数量(股)</span><b>{{ number(snapshot.quantity) }}</b></div><div><span>预估金额(CNY)</span><b>{{ money(snapshot.estimate) }}</b></div></div><dl class="confirm-details"><dt>下单账户</dt><dd>{{ snapshot.accountLabel || snapshot.account }}</dd><template v-if="snapshot.framework"><dt>客户框架</dt><dd>{{ snapshot.framework }}</dd></template><template v-if="snapshot.executionChannel"><dt>上手方</dt><dd>{{ snapshot.counterparty || '线下单' }}</dd></template><template v-if="snapshot.algorithmParams"><dt>执行时间</dt><dd>{{ snapshot.algorithmParams.executionTime?.[0] || '系统提交时间' }} - {{ snapshot.algorithmParams.executionTime?.[1] || '标的收盘时间' }}</dd><dt>市场成交占比</dt><dd>{{ snapshot.algorithmParams.participation }}%</dd></template><template v-if="snapshot.inputAmount !== null"><dt>订单金额</dt><dd>{{ money(snapshot.inputAmount) }} CNY</dd></template><dt>订单类型</dt><dd><span class="order-confirm-tag">{{ snapshot.executionType === 'highTouch' ? '手工单' : '系统单' }}</span></dd><dt>执行算法</dt><dd><span class="order-confirm-tag">{{ algorithmDisplay(snapshot.algorithm) }}</span></dd><dt>订单方式</dt><dd><span class="order-confirm-tag">{{ snapshot.type === 'limit' ? '限价单' : '市价单' }}</span></dd><template v-if="snapshot.note"><dt>备注</dt><dd>{{ snapshot.note }}</dd></template></dl></template><template #footer><DialogActions cancel-text="返回" :confirm-text="`确认${snapshot?.side === 'buy' ? '买入' : '卖出'}`" @cancel="confirming = false" @confirm="submit"/></template></BaseDialog>
  <BaseDialog v-model="manualInstrumentVisible" title="手动新增标的" width="400px" align-center append-to-body class="variant-confirm manual-instrument-dialog" :close-on-press-escape="false"><p class="manual-instrument-notice">您正在添加非标准标的，请确认标的名称、代码和市场。</p><div class="manual-instrument-form"><label>标的名称<el-input v-model="manualInstrumentName" placeholder="请输入标的名称" /></label><label>标的代码<el-input v-model="manualInstrumentCode" placeholder="请输入标的代码" /></label><label>所属市场<el-select v-model="manualInstrumentMarket" aria-label="所属市场" popper-class="variant-popper"><el-option v-for="item in manualInstrumentMarketOptions" :key="item.value" :label="item.label" :value="item.value" /></el-select></label><p v-if="manualInstrumentError" class="manual-instrument-error" role="alert">{{ manualInstrumentError }}</p></div><template #footer><el-button @click="manualInstrumentVisible = false">取消[Esc]</el-button><el-button type="primary" @click="saveManualInstrument">新增标的[Enter]</el-button></template></BaseDialog>
</template>

<style scoped>
:global(.order-buy-success .el-message__icon) {
  flex: none;
  width: 20px;
  height: 20px;
  border: 1px solid currentColor;
  border-radius: 50%;
  font-size: 14px;
}

@media (prefers-reduced-motion: no-preference) {
  :global(.order-buy-success .el-message__icon) {
    animation: buy-success-ring 230ms cubic-bezier(.2, .7, .25, 1) both;
  }
  :global(.order-buy-success .el-message__icon svg) {
    animation: buy-success-check 240ms ease-out 80ms both;
  }
}

@keyframes buy-success-ring {
  from { opacity: 0; transform: scale(.65); }
  to { opacity: 1; transform: scale(1); }
}

@keyframes buy-success-check {
  from { clip-path: inset(0 100% 0 0); }
  to { clip-path: inset(0); }
}

.order-form .capacity-pair .total-help { display: none; }
.order-form .order-algorithm-block{grid-template-columns:minmax(0,1fr) auto;column-gap:8px}
.order-form .order-algorithm-block .field-caption{display:flex;align-items:center;gap:6px;min-width:0;white-space:nowrap}
.order-form .order-algorithm-block .field-caption>span:first-child{color:var(--el-text-color-primary)}
.buy-capacity-warning{margin:0 0 16px;color:var(--ft-color-up-strong);font-size:12px;line-height:18px}
.percentage-input-row > .el-input{flex:1;min-width:0}
.percentage-input-row :deep(.el-input__wrapper){border-radius:3px 0 0 3px}
.percentage-input-row :deep(.el-input__inner){font-size:17px;font-weight:500}
.percentage-unit{display:flex;align-items:center;flex-shrink:0;box-sizing:border-box;height:40px;padding:0 10px;border:1px solid #3b3f46;border-left:0;border-radius:0 3px 3px 0;background:#25282d;color:#c2c6ce;font-size:12px;white-space:nowrap}
</style>
