// 智能询价一句话解析：规则解析 + 槽位合并 + 消歧。纯函数，不依赖 Vue。
import { smartInstruments as defaultInstruments, instrumentMarketLabel, inquiryLimits, inquirySelectionLimit } from './inquiryModel.js'

export const smartInquiryExamples = [
  '茅台 500 万，1 个月和 2 个月，执行价 100 和 103，协商敲出，T+1',
  '腾讯 1000 万 1M 100C',
  '中国平安 500 万，1 个月，执行价 100',
]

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
  return {
    explicit: {}, codes: [], size: null, tenors: [], strikes: [],
    knockout: '无要求', exercise: '无要求', dividend: '无要求',
  }
}

export function cloneSmartDraft(draft) {
  return {
    ...createSmartDraft(), ...draft,
    explicit: { ...draft?.explicit },
    codes: [...(draft?.codes || [])],
    tenors: [...(draft?.tenors || [])],
    strikes: [...(draft?.strikes || [])],
  }
}

export function smartComboCount(draft) {
  return (draft?.codes?.length || 0) * (draft?.tenors?.length || 0) * (draft?.strikes?.length || 0)
}

export function missingSmartField(draft) {
  if (!draft.codes.length) return 'instrument'
  if (!draft.size) return 'size'
  if (!draft.tenors.length) return 'tenors'
  if (!draft.strikes.length) return 'strikes'
  return ''
}

export function smartDraftToInquiryDrafts(draft, catalog = defaultInstruments) {
  return draft.codes.map((code) => {
    const instrument = catalog.find((item) => item.code === code)
    return {
      code,
      direction: 'call',
      size: Number(draft.size),
      tenors: [...draft.tenors],
      strikes: [...draft.strikes],
      knockout: draft.knockout,
      exercise: draft.exercise,
      dividend: draft.dividend,
      currency: instrument?.currency || 'CNY',
      smartInquiry: true,
    }
  })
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
  next.codes = [...new Set([...next.codes, ...codes])]
  return assessSmartDraft(next)
}

const unique = values => [...new Set(values)]
export function parseSmartInquiry(rawText, current = createSmartDraft(), catalog = defaultInstruments) {
  const text = String(rawText || '').normalize('NFKC').trim()
    .replace(/(\d),(?=\d{3}(?:,\d{3})*\s*万)/g, '$1')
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
    draft.explicit[key] = true
  }
  take(/协商敲出|5\s*连板|敲出(?:规则)?(?:改成|改为)?无要求|无敲出/g,
    v => setRule('knockout', v.startsWith('5') ? '5连板' : v === '协商敲出' ? v : '无要求'))
  take(/T\s*\+\s*1(?!\d)|(?:最快)?行权日?(?:改成|改为)?无要求/gi, v => setRule('exercise', /T/i.test(v) ? 'T+1' : '无要求'))
  take(/分红调整|分红(?:规则)?(?:改成|改为)?无要求/g, v => setRule('dividend', v === '分红调整' ? v : '无要求'))
  if (/分红不调整|T\s*\+|\d+\s*连板/i.test(rest)) return reject('请使用协商敲出或 5 连板、T+1、分红调整，也可以选无要求。')

  const expecting = Object.keys(draft.errors)[0] || missingSmartField(draft)
  if (/^-?\d+(\.\d+)?$/.test(rest.trim())) {
    if (expecting === 'size' && !catalog.some(item => item.code === rest)) rest += '万'
    else if (expecting === 'tenors' && !catalog.some(item => item.code === rest.trim())) rest += '个月'
  }
  take(/(-?\d+(?:\.\d+)?)\s*(亿|千万|万)|(?:规模|本金)(?:改为|改成)?\s*(-?\d+(?:\.\d+)?)(?![\d.]|\s*万)/g, (_, num, unit, raw) => {
    const size = Number(num || raw) * (unit === '亿' ? 10000 : unit === '千万' ? 1000 : 1)
    setField('size', size, (!Number.isSafeInteger(size) || size <= 0) && '询价规模需要大于 0 的整数（万）。')
  })

  // 自定义期限可接在已点选的期限之后，例如「期限1M、4」。
  rest = rest.replace(/期限\s*(\d+M?(?:\s*[、,，和]\s*\d+M?)*)$/i,
    (_, values) => values.replace(/\d+M?/gi, value => /M$/i.test(value) ? value : `${value}M`))
  const months = []
  take(/(-?\d+(?:\.\d+)?)\s*(?:个?\s*月|M(?![A-Za-z]))|半年/gi, (_, value) => months.push(Number(value || 6)))
  if (months.length) {
    const tenors = unique(months.map(m => `${m}M`))
    setField('tenors', tenors, months.some(m => m < 1 || m > 99) ? '期限范围是 1–99M。'
      : tenors.length > inquirySelectionLimit && '期限最多选择 5 个。')
  }
  const byCode = new Map(catalog.map(item => [item.code, item]))
  const codes = [], names = []
  delete draft.errors.instrument
  take(/\b(HSCEI|HSTECH|HSI|\d{5,6})\b/gi, value => {
    if (byCode.has(value.toUpperCase())) codes.push(value.toUpperCase())
    else draft.errors.instrument = `未识别代码 ${value}，请核对标的。`
  })
  const entries = [...catalog.map(item => [item.name, item.code]), ...ALIASES].sort((a,b) => b[0].length - a[0].length)
  for (const [name, code] of entries) {
    if (!rest.includes(name) || !byCode.has(code)) continue
    names.push(byCode.get(code).name)
    rest = rest.replaceAll(name, ' ')
  }
  const a = /A股|沪市|深市/i.test(rest), h = /港股|H股/i.test(rest)
  const choices = []
  if (rest.includes('平安')) {
    choices.push({ candidates: catalog.filter(c => c.name.includes('平安')).map(candidateOf), message: '「平安」可能指以下标的，你想询哪个？' })
    rest = rest.replaceAll('平安', ' ')
  }
  if (names.length > 1 && (a || h)) return reject('多标的指定市场时，请分别提供标的代码。')
  for (const name of unique(names)) {
    if (codes.some(code => byCode.get(code).name === name)) continue
    const matches = catalog.filter(item => item.name === name && (a === h || marketOf(item) === (h ? 'HK' : 'A')))
    if (matches.length > 1 && !(a && h)) {
      choices.push({ candidates: matches.map(candidateOf), message: `${name}有 A股和港股两个标的，你要询哪个？` })
    } else if (!matches.length) draft.errors.instrument = `未找到符合市场要求的${name}，请提供代码。`
    else codes.push(...matches.map(item => item.code))
  }
  if (!codes.length && !choices.length && current.errors?.instrument && !draft.errors.instrument) draft.errors.instrument = current.errors.instrument
  if (codes.length || choices.length) {
    changed = true
    draft.codes = unique(codes)
    draft.choices = choices
  }
  rest = rest.replace(/沪市|深市|[AH]股|港股/gi, ' ')
  const strikes = []
  const explicitStrike = /执行价|行权价|\d\s*[%C]/i.test(rest)
  take(/-?\d+(?:\.\d+)?\s*[%C]?/gi, token => {
    const value = parseFloat(token)
    if (!explicitStrike && !draft.size && expecting !== 'strikes') {
      draft.errors.size = `“${token.trim()}”指规模还是执行价？请注明，例如「500 万」或「执行价 100」。`
    } else strikes.push(value)
  })
  if (strikes.length) {
    const values = unique(strikes)
    setField('strikes', values, values.some(v => v < 70 || v > 120) ? '执行价范围是 70–120。'
      : values.length > inquirySelectionLimit && '执行价最多选择 5 个。')
  }
  const unknown = rest.replace(/请问|帮我|帮忙|我想|我要|询一下|询个价|询价|问价|报价|看看|买|一下|看涨|香草|期权|标的|代码|名义本金|本金|规模|期限|执行价|行权价|改成|改为|换成|调整为|改到|都要|最快行权日|敲出规则|分红规则|规则|各|每组|和|与|及|的|为|是|[，。；,、;：:()\s/+]/g, '')
  if (!draft.codes.length && !draft.choices?.length && !draft.errors.instrument) {
    return { status: 'need', missing: 'instrument', draft,
      message: unknown ? `未识别到标的「${unknown}」，请提供名称或代码。` : '你想询哪个标的？可输入名称或代码。',
      candidates: ['600519','00700','601318','000905'].map(code => byCode.get(code)).filter(Boolean).map(candidateOf) }
  }
  if (unknown || !changed) return { status: 'reject', draft: cloneSmartDraft(current), message: `没有理解「${unknown || text}」，请核对标的和参数，例如「茅台 500 万，1M，执行价 100」。` }
  return assessSmartDraft(draft)
}
