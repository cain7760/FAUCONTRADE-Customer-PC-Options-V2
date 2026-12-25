// 智能询价一句话解析：规则解析 + 槽位合并 + 消歧。纯函数，不依赖 Vue。
import { smartInstruments as defaultInstruments, instrumentMarketLabel, createInquiryFormDraft, missingInquiryParameters, inquiryLimits, inquirySelectionLimit, selectionLimitMessage } from './inquiryModel.js'

export const smartInquiryExamples = [
  '茅台 500 万，1 个月和 2 个月，执行价 100 和 103，协商敲出，CNY，T+1',
  '腾讯 1000 万 9M，执行价 95 和 110，主3创2，USD，T+5',
  '中国平安 500 万，1 个月，执行价 100',
]

const currencyNames = { 人民币: 'CNY', 美元: 'USD', 美金: 'USD', 港币: 'HKD', 港元: 'HKD' }
const ALIASES = [
  ['贵州茅台', '600519'], ['茅台', '600519'],
  ['腾讯控股', '00700'], ['腾讯', '00700'],
  ['阿里巴巴', '09988'], ['阿里', '09988'],
  ['美团', '03690'], ['小米', '01810'],
  ['港交所', '00388'], ['香港交易所', '00388'],
  ['汇丰', '00005'], ['恒科', 'HSTECH'], ['恒生科技', 'HSTECH'],
  ['恒指', 'HSI'], ['恒生指数', 'HSI'],
  ['沪深300', '000300'], ['中证500', '000905'],
  ['万科', '000002'], ['招行', '600036'], ['平安银行', '000001'],
]

const CHINESE_NUMBERS = { 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10, 百: 100, 千: 1000 }

export function createSmartDraft() {
  return { ...createInquiryFormDraft(), codes: [] }
}

export function cloneSmartDraft(draft) {
  return {
    ...createSmartDraft(), ...draft,
    codes: [...(draft?.codes || [])],
    tenors: [...(draft?.tenors || [])],
    strikes: [...(draft?.strikes || [])],
  }
}

export function smartComboCount(draft) {
  return (draft?.codes?.length || 0) * (draft?.tenors?.length || 0) * (draft?.strikes?.length || 0)
}

export function missingSmartField(draft) {
  return missingInquiryParameters(draft)[0]?.key || ''
}

export function smartDraftToInquiryDrafts(draft) {
  return draft.codes.map(code => ({
    code, currency: draft.currency, direction: 'call',
    size: draft.size,
    tenors: [...draft.tenors],
    strikes: [...draft.strikes],
    knockout: draft.knockout,
    exercise: draft.exercise,
    dividend: '无要求',
    smartInquiry: true,
    ...(draft.reinquirySourceIds && { reinquirySourceIds: draft.reinquirySourceIds }),
  }))
}

function marketOf(instrument) {
  return instrument.market === 'HK' ? 'HK' : 'A'
}

function candidateOf(instrument) {
  return {
    code: instrument.code,
    name: instrument.name,
    market: instrument.market,
    marketLabel: instrumentMarketLabel(instrument),
    currency: instrument.currency,
    label: `${instrument.name}（${instrument.code}）· ${instrumentMarketLabel(instrument)} · ${instrument.currency}`,
  }
}

function chineseNumber(value) {
  let total = 0, digit = 0
  for (const char of value) {
    const n = CHINESE_NUMBERS[char]
    if (n >= 10) { total += (digit || 1) * n; digit = 0 }
    else digit = n || 0
  }
  return total + digit
}

export function assessSmartDraft(draft) {
  if (draft.codes.length > inquirySelectionLimit) {
    return { status: 'error', draft: { ...draft, codes: [], choices: [] },
      message: selectionLimitMessage('标的') + '请重新提供标的，其他参数已保留。' }
  }
  if (draft.choices?.length) {
    const [choice] = draft.choices
    return { status: 'disambiguate', draft, ...choice }
  }
  const errors = Object.values(draft.errors || {})
  if (errors.length) return { status: 'error', draft, message: errors.join(' ') + ' 其余参数已保留。' }
  const missing = missingSmartField(draft)
  if (missing) return { status: 'need', draft, missing }
  const comboCount = smartComboCount(draft)
  return { status: 'ready', draft, comboCount, comboWarning: comboCount > inquiryLimits.combinations }
}

export function applyInstrumentChoice(draft, codes) {
  const next = cloneSmartDraft(draft)
  next.choices = draft.choices?.slice(1)
  const insertAt = next.codes.indexOf(draft.choices?.[0]?.beforeCode)
  next.codes.splice(insertAt < 0 ? next.codes.length : insertAt, 0, ...codes)
  next.codes = unique(next.codes)
  if (next.codes.length > inquirySelectionLimit && draft.codes.length < inquirySelectionLimit) {
    return { ...assessSmartDraft(draft), message: selectionLimitMessage('标的') + '请在以下候选中选择一个。' }
  }
  return assessSmartDraft(next)
}

const unique = values => [...new Set(values)]
export function parseSmartInquiry(rawText, current = createSmartDraft(), catalog = defaultInstruments) {
  const text = String(rawText ?? '').normalize('NFKC').trim()
    .replace(/(\d),(?=\d{3}(?:,\d{3})*(?:\.\d+)?\s*万)/g, '$1')
    .replace(/[零一二两三四五六七八九十百千]+(?=\s*(?:个?月|万|亿|连板))/g, chineseNumber)
  const draft = cloneSmartDraft(current)
  const reject = message => ({ status: 'reject', message, draft })
  if (/^(?:算了|不要了|取消(?:询价)?|重新开始)[。！!]*$/.test(text)) {
    return { status: 'cancel', draft: createSmartDraft(), message: '已取消本次询价，需要时随时告诉我。' }
  }
  if (/下单|买入|卖出|行情|推荐|涨跌|为什么|走势|涨了|股价|天气|收益率/.test(text)) {
    return reject('我目前只能处理期权询价，不能解读行情或下单。你可以说「茅台 500 万，1 个月，执行价 100」。')
  }
  if (/看跌|认沽|\bput\b|\d\s*P\b/i.test(text)) return reject('目前仅支持看涨期权，请告诉我看涨标的和询价条件。')
  const paired = (text.match(/\d+\s*(?:M|个?月)\s*[,，]?\s*(?:执行价)?\s*\d{2,3}(?!\d|\s*(?:M|个?月))\s*(?:C|%)?/gi) || []).length > 1
    || (text.match(/\d+\s*C\s*\d+\s*(?:M|个?月)/gi) || []).length > 1
  if (paired || (/分别|各自|对应/.test(text) && (text.match(/\d+\s*(?:M|个?月|万)/gi) || []).length > 1)) {
    return reject('每笔询价按标的、期限和执行价交叉组合。指定配对请分开询价，以免多生成组合。')
  }

  const pending = draft.choices?.[0]
  if (pending) {
    const choices = pending.candidates
    const both = /两个都要|都选|全选|都要/.test(text)
    const matches = choices.filter(c => text.includes(c.code) || text === c.label ||
      (/^(港股|H股)$/i.test(text) && c.market === 'HK') || (/^A股$/i.test(text) && c.market !== 'HK'))
    if (both && choices.length === 2 && /^(?:两个都要|都选|全选|都要)$/.test(text)) return applyInstrumentChoice(draft, choices.map(c => c.code))
    if (matches.length === 1 && /^(港股|H股|A股|\d+)$/i.test(text)) return applyInstrumentChoice(draft, [matches[0].code])
  }
  draft.errors = { ...current.errors }
  let rest = text
  let changed = false
  const take = (pattern, callback) => {
    rest = rest.replace(pattern, (...args) => {
      callback(...args)
      changed = true
      return ' '
    })
  }
  function setField(key, value, error) {
    if (error) draft.errors[key] = error
    else {
      delete draft.errors[key]
      draft[key] = value
    }
  }
  function setRule(key, value) {
    draft[key] = value
  }
  // 单独回复「无要求」只回答当前追问，不替另一个必填项做选择。
  const requested = missingSmartField(current)
  if (['knockout', 'exercise'].includes(requested) && /^无要求[。!]*$/.test(text)) {
    setRule(requested, '无要求')
    return assessSmartDraft(draft)
  }
  take(/敲出(?:规则)?(?:和|、|与)(?:最快)?行权日?都?无要求/g, () => {
    setRule('knockout', '无要求')
    setRule('exercise', '无要求')
  })
  const currencies = []
  take(/(?:结算币种|币种)?\s*(?:改成|改为|换成|调整为|为|是|用|:)?\s*(CNY|USD|HKD|人民币|美元|美金|港币|港元)(?:\s*结算)?/gi,
    (_, value) => currencies.push(currencyNames[value] || value.toUpperCase()))
  if (unique(currencies).length > 1) return reject('每次询价只能选择一种币种，请选择 CNY、USD 或 HKD。')
  if (currencies.length) setRule('currency', currencies[0])
  take(/主\s*[3三]\s*创\s*[2二两]|协商敲出|5\s*连板|敲出(?:规则)?\s*(?:改成|改为|:)?\s*无要求|无敲出/g,
    v => setRule('knockout', v.startsWith('主') ? '主3创2' : v.startsWith('5') ? '5连板' : v === '协商敲出' ? v : '无要求'))
  take(/T\s*(?:\+|加)\s*([15一五])(?!\d)|(?:最快)?行权日?\s*(?:改成|改为|:)?\s*无要求/gi,
    (_, days) => setRule('exercise', days ? (/[5五]/.test(days) ? 'T+5' : 'T+1') : '无要求'))
  take(/分红(?:规则)?(?:改成|改为)?无要求/g, () => setRule('dividend', '无要求'))
  if (/分红/.test(rest)) return reject('询价时不指定分红规则，分红条款以返回的报价为准。')
  if (/T\s*(?:\+|加)|\d+\s*连板/i.test(rest)) return reject('敲出规则支持主3创2、5连板、协商敲出，最快行权日支持 T+1、T+5，也可选无要求。')

  const expecting = Object.keys(draft.errors)[0] || missingSmartField(draft)
  rest = rest.replace(/(^|[^\d.])\.(?=\d)/g, (_, prefix) => prefix + '0.')
  if (/^-?\d+(\.\d+)?$/.test(rest.trim())) {
    if (expecting === 'size') rest += '万'
    else if (expecting === 'tenors') rest += '个月'
  }
  take(/(-?\d+(?:\.\d+)?)\s*(亿|千万|万)|(?:规模|本金)(?:改为|改成)?\s*(-?\d+(?:\.\d+)?)(?![\d.]|\s*万)/g, (_, num, unit, raw) => {
    const size = Number(num || raw) * (unit === '亿' ? 10000 : unit === '千万' ? 1000 : 1)
    setField('size', size, !Number.isFinite(size) && '请输入数字格式的询价规模。')
  })

  // 自定义期限可接在已点选的期限之后，例如「期限1M、4」。
  rest = rest.replace(/期限\s*(?:改成|改为|:)?\s*([+-]?\d+(?:\.\d+)?M?(?:\s*[、,，和]\s*[+-]?\d+(?:\.\d+)?M?)*)\s*$/i,
    (_, values) => values.replace(/\d+(?:\.\d+)?M?/gi, value => /M$/i.test(value) ? value : `${value}M`))
  const months = []
  take(/(-?\d+(?:\.\d+)?)\s*(?:个?\s*月|M(?![A-Za-z]))|半年/gi, (_, value) => months.push(Number(value || 6)))
  if (months.length) {
    const tenors = unique(months.map(m => `${m}M`))
    setField('tenors', tenors, !months.every(Number.isFinite) ? '期限请填写数字月数。'
      : tenors.length > inquirySelectionLimit && selectionLimitMessage('期限'))
  }
  const byCode = new Map(catalog.map(item => [item.code, item]))
  const codes = [], names = []
  // 优先匹配长名称以避免别名冲突，最终按原句顺序展示标的。
  const positions = new Map()
  const rememberPosition = (key, token) => positions.set(key, Math.min(positions.get(key) ?? Infinity, text.toUpperCase().indexOf(token.toUpperCase())))
  const position = code => positions.get(code) ?? positions.get(byCode.get(code)?.name)
  delete draft.errors.instrument
  // 明确给出的执行价也可能是五、六位数，不能把它当作证券代码。
  const strikeList = /(?:执行价|行权价)\s*(?:改为|改成|:)?\s*(?:[+-]?\d+(?:\.\d+)?[%C]?\s*[,、和]\s*)*[+-]?$/i
  const numericReply = expecting === 'strikes' && /^[\d.%,、和+\s-]+$/.test(rest)
  rest = rest.replace(/\b(?:HSCEI|HSTECH|HSI|\d{5,6})\b/gi, (value, index) => {
    if (/^\d/.test(value) && (numericReply || strikeList.test(rest.slice(0, index))
      || rest[index - 1] === '.' || /^(?:\.|\s*%)/.test(rest.slice(index + value.length)))) return value
    changed = true
    if (byCode.has(value.toUpperCase())) {
      codes.push(value.toUpperCase())
      rememberPosition(value.toUpperCase(), value)
    }
    else draft.errors.instrument = `未识别代码 ${value}，请核对标的。`
    return ' '
  })
  const entries = [...catalog.map(item => [item.name, item.code]), ...ALIASES].sort((a,b) => b[0].length - a[0].length)
  for (const [name, code] of entries) {
    if (!rest.includes(name) || !byCode.has(code)) continue
    names.push(byCode.get(code).name)
    rememberPosition(byCode.get(code).name, name)
    rest = rest.replaceAll(name, ' ')
  }
  const a = /A股|沪市|深市/i.test(rest), h = /港股|H股/i.test(rest)
  const choices = []
  if (rest.includes('平安')) {
    rememberPosition('平安', '平安')
    choices.push({ at: positions.get('平安'), candidates: catalog.filter(c => c.name.includes('平安')).map(candidateOf), message: '「平安」可能指以下标的，你想询哪个？' })
    rest = rest.replaceAll('平安', ' ')
  }
  if (names.length > 1 && (a || h)) return reject('多标的指定市场时，请分别提供标的代码。')
  for (const name of unique(names)) {
    if (codes.some(code => byCode.get(code).name === name)) continue
    const matches = catalog.filter(item => item.name === name && (a === h || marketOf(item) === (h ? 'HK' : 'A')))
    if (matches.length > 1 && !(a && h)) {
      choices.push({ at: positions.get(name), candidates: matches.map(candidateOf), message: `${name}有 A股和港股两个标的，你要询哪个？` })
    } else if (!matches.length) draft.errors.instrument = `未找到符合市场要求的${name}，请提供代码。`
    else codes.push(...matches.map(item => item.code))
  }
  if (!codes.length && !choices.length && current.errors?.instrument && !draft.errors.instrument) draft.errors.instrument = current.errors.instrument
  if (codes.length || choices.length) {
    changed = true
    draft.codes = unique(codes).sort((a, b) => position(a) - position(b))
    draft.choices = choices.sort((a, b) => a.at - b.at).map(choice => ({
      ...choice, beforeCode: draft.codes.find(code => position(code) > choice.at),
    }))
  }
  rest = rest.replace(/沪市|深市|[AH]股|港股/gi, ' ')
  const strikes = []
  const explicitStrike = /执行价|行权价|\d\s*[%C]/i.test(rest)
  take(/-?\d+(?:\.\d+)?\s*[%C]?/gi, token => {
    const value = parseFloat(token)
    if (!explicitStrike && draft.size == null && expecting !== 'strikes') {
      draft.errors.size = `“${token.trim()}”指规模还是执行价？请注明，例如「500 万」或「执行价 100」。`
    } else strikes.push(value)
  })
  if (strikes.length) {
    const values = unique(strikes)
    setField('strikes', values, !values.every(Number.isFinite) ? '请输入数字格式的执行价。'
      : values.length > inquirySelectionLimit && selectionLimitMessage('执行价'))
  }
  const unknown = rest.replace(/请问|帮我|帮忙|我想|我要|询一下|询个价|询价|问价|报价|看看|买|一下|看涨|香草|期权|标的|代码|名义本金|本金|规模|期限|执行价|行权价|改成|改为|换成|调整为|改到|都要|最快行权日|行权日|敲出规则|规则|各|每组|和|与|及|的|为|是|[，。；,、;：:()\s/+]/g, '')
  if (!draft.codes.length && !draft.choices?.length && !draft.errors.instrument) {
    return { status: 'need', missing: 'instrument', draft,
      message: unknown ? `未识别到标的「${unknown}」，请提供名称或代码。` : '你想询哪个标的？可输入名称或代码。',
      candidates: ['600519','00700','601318','000905'].map(code => byCode.get(code)).filter(Boolean).map(candidateOf) }
  }
  if (unknown || !changed) return { status: 'reject', draft: cloneSmartDraft(current), message: `没有理解「${unknown || text}」，请核对标的和参数，例如「茅台 500 万，1M，执行价 100」。` }
  return assessSmartDraft(draft)
}
