import assert from 'node:assert/strict'
import test from 'node:test'
import {
  applyInstrumentChoice, createSmartDraft, parseSmartInquiry, smartDraftToInquiryDrafts,
} from './smartInquiryParser.js'

test('一句话参数齐全直接就绪', () => {
  const result = parseSmartInquiry('茅台 500 万，1 个月和 2 个月，执行价 100 和 103，协商敲出，T+1')
  assert.equal(result.status, 'ready')
  assert.deepEqual(result.draft.codes, ['600519'])
  assert.equal(result.draft.size, 500)
  assert.deepEqual(result.draft.tenors, ['1M', '2M'])
  assert.deepEqual(result.draft.strikes, [100, 103])
  assert.equal(result.draft.knockout, '协商敲出')
  assert.equal(result.draft.exercise, 'T+1')
  assert.equal(result.comboCount, 4)
})

test('腾讯简写与 100C 解析', () => {
  const result = parseSmartInquiry('腾讯 1000 万 1M 100C')
  assert.equal(result.status, 'ready')
  assert.deepEqual(result.draft.codes, ['00700'])
  assert.deepEqual(result.draft.strikes, [100])
  const [draft] = smartDraftToInquiryDrafts(result.draft)
  assert.equal(draft.currency, 'HKD')
  assert.equal(draft.smartInquiry, true)
})

test('缺参按顺序追问并保留已解析参数', () => {
  const first = parseSmartInquiry('茅台')
  assert.equal(first.status, 'need')
  assert.equal(first.missing, 'size')
  const second = parseSmartInquiry('500 万', first.draft)
  assert.equal(second.missing, 'tenors')
  assert.deepEqual(second.draft.codes, ['600519'])
  const third = parseSmartInquiry('1 个月', second.draft)
  assert.equal(third.missing, 'strikes')
  const fourth = parseSmartInquiry('执行价 100', third.draft)
  assert.equal(fourth.status, 'ready')
})

test('AH 只说名称消歧，选港股后就绪', () => {
  const result = parseSmartInquiry('中国平安 500 万，1 个月，执行价 100')
  assert.equal(result.status, 'disambiguate')
  assert.deepEqual(result.candidates.map(c => c.code), ['601318', '02318'])
  assert.equal(result.draft.size, 500)
  const chosen = applyInstrumentChoice(result.draft, ['02318'])
  assert.equal(chosen.status, 'ready')
  assert.equal(smartDraftToInquiryDrafts(chosen.draft)[0].currency, 'HKD')
})

test('AH 两个都要生成两组草稿', () => {
  const result = parseSmartInquiry('招商银行 100 万 1M 100C')
  assert.equal(result.status, 'disambiguate')
  const chosen = applyInstrumentChoice(result.draft, result.candidates.map(c => c.code))
  assert.equal(chosen.status, 'ready')
  assert.equal(chosen.comboCount, 2)
  assert.deepEqual(smartDraftToInquiryDrafts(chosen.draft).map(d => d.currency), ['CNY', 'HKD'])
})

test('带市场词或代码直达不消歧', () => {
  assert.deepEqual(parseSmartInquiry('港股中国平安 500 万 1M 100C').draft.codes, ['02318'])
  assert.deepEqual(parseSmartInquiry('A股比亚迪 500 万 1M 100C').draft.codes, ['002594'])
  assert.deepEqual(parseSmartInquiry('01211 500 万 1M 100C').draft.codes, ['01211'])
  assert.deepEqual(parseSmartInquiry('601318 500 万 1M 100C').draft.codes, ['601318'])
})

test('平安名称相近消歧', () => {
  const result = parseSmartInquiry('平安 500 万 1M 100C')
  assert.equal(result.status, 'disambiguate')
  assert.deepEqual(result.candidates.map(c => c.code), ['000001', '601318', '02318'])
})

test('未识别标的不猜，给候选', () => {
  const result = parseSmartInquiry('帮我询一下不存在的公司 500 万 1M 100C')
  assert.equal(result.status, 'need')
  assert.equal(result.missing, 'instrument')
  assert.ok(result.candidates.length > 0)
})

test('越界参数报错且保留原草稿', () => {
  const base = parseSmartInquiry('茅台 500 万 1M 100C').draft
  assert.equal(parseSmartInquiry('执行价 130', base).status, 'error')
  assert.equal(parseSmartInquiry('期限 100 个月', base).status, 'error')
  assert.deepEqual(parseSmartInquiry('执行价 130', base).draft.strikes, [100])
})

test('看跌明确拒绝', () => {
  const result = parseSmartInquiry('茅台看跌 500 万 1M 100')
  assert.equal(result.status, 'reject')
  assert.match(result.message, /仅支持看涨/)
})

test('中途改口更新槽位', () => {
  const base = parseSmartInquiry('茅台 500 万 1M 100C').draft
  const changed = parseSmartInquiry('改成 3 个月，规模改成 1000 万', base)
  assert.equal(changed.status, 'ready')
  assert.deepEqual(changed.draft.tenors, ['3M'])
  assert.equal(changed.draft.size, 1000)
  assert.deepEqual(changed.draft.codes, ['600519'])
})

test('组合数超过 25 警告', () => {
  const result = parseSmartInquiry('茅台和腾讯 500 万，1个月、2个月、3个月、6个月、12个月，执行价 80、90、100、103、105')
  assert.equal(result.status, 'ready')
  assert.equal(result.comboCount, 50)
  assert.equal(result.comboWarning, true)
})

test('空草稿默认值', () => {
  const draft = createSmartDraft()
  assert.equal(draft.knockout, '无要求')
  assert.equal(draft.exercise, '无要求')
  assert.equal(draft.dividend, '无要求')
})

test('中文语音表达、主动无要求与默认值', () => {
  const { draft, status } = parseSmartInquiry('茅台 五百万 一个月 100% 分红无要求')
  assert.equal(status, 'ready')
  assert.equal(draft.size, 500)
  assert.deepEqual(draft.tenors, ['1M'])
  assert.deepEqual(draft.explicit, { dividend: true })
  assert.equal(parseSmartInquiry('腾讯 1,000万 1M 100C').draft.size, 1000)
})
test('AH 市场可用文字回答，也可在首句明确两个市场', () => {
  const { draft } = parseSmartInquiry('中国平安 100万 1M 100C')
  assert.deepEqual(parseSmartInquiry('港股', draft).draft.codes, ['02318'])
  assert.equal(parseSmartInquiry('两个都要', draft).comboCount, 2)
  assert.equal(parseSmartInquiry('中国平安 A股和港股都要 100万 1M 100C').comboCount, 2)
})
test('多个越界值一起指出，纠正后继续原草稿', () => {
  const bad = parseSmartInquiry('茅台 -500万 0M 执行价130')
  assert.equal(bad.status, 'error')
  assert.deepEqual(Object.keys(bad.draft.errors), ['size', 'tenors', 'strikes'])
  const corrected = parseSmartInquiry('500万 3个月 执行价100', bad.draft)
  assert.equal(corrected.status, 'ready')
  assert.deepEqual(corrected.draft.codes, ['600519'])
  assert.equal(parseSmartInquiry('茅台 500万 1M 2M 3M 4M 5M 6M 执行价100').status,'error')
})
test('询价边界和取消不误提交', () => {
  const { draft } = parseSmartInquiry('茅台 500万 1M 100')
  for (const text of ['今天为什么涨', '帮我下单', '推荐一下', '茅台 1M 100C、2M 103C']) {
    const result = parseSmartInquiry(text, draft)
    assert.equal(result.status, 'reject')
    assert.deepEqual(result.draft, draft)
  }
  assert.deepEqual(parseSmartInquiry('不要了', draft).draft, createSmartDraft())
})
test('上下文明晰时才接受裸数字', () => {
  assert.equal(parseSmartInquiry('茅台 100').status,'error')
  const size = parseSmartInquiry('500', parseSmartInquiry('茅台').draft)
  assert.equal(size.draft.size, 500)
  const strike = parseSmartInquiry('100',parseSmartInquiry('1',size.draft).draft)
  assert.equal(strike.status, 'ready')
  assert.deepEqual(strike.draft.strikes,[100])
})
test('点选后继续输入自定义期限，保留已选项', () => {
  const draft = parseSmartInquiry('茅台 500 万').draft
  assert.deepEqual(parseSmartInquiry('期限1M、4', draft).draft.tenors, ['1M', '4M'])
})
