import assert from 'node:assert/strict'
import test from 'node:test'
import { validateInquiry } from './inquiryModel.js'
import {
  applyInstrumentChoice, createSmartDraft, parseSmartInquiry, smartDraftToInquiryDrafts,
} from './smartInquiryParser.js'

test('一句话参数齐全直接就绪', () => {
  const result = parseSmartInquiry('茅台 500 万，1 个月和 2 个月，执行价 100 和 103，协商敲出，CNY，T+1')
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
  const result = parseSmartInquiry('腾讯 1000 万 1M 100C HKD 5连板 T+1')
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
  assert.equal(fourth.missing, 'knockout')
  const fifth = parseSmartInquiry('无要求', fourth.draft)
  assert.equal(fifth.missing, 'currency')
  assert.equal(fifth.draft.exercise, '')
  const sixth = parseSmartInquiry('人民币', fifth.draft)
  assert.equal(sixth.missing, 'exercise')
  const final = parseSmartInquiry('无要求', sixth.draft)
  assert.equal(final.status, 'ready')
  assert.deepEqual([final.draft.knockout, final.draft.currency, final.draft.exercise], ['无要求', 'CNY', '无要求'])
})

test('AH 只说名称消歧，选港股后就绪', () => {
  const result = parseSmartInquiry('中国平安 500 万，1 个月，执行价 100，协商敲出，HKD，T+1')
  assert.equal(result.status, 'disambiguate')
  assert.deepEqual(result.candidates.map(c => c.code), ['601318', '02318'])
  assert.equal(result.draft.size, 500)
  const chosen = applyInstrumentChoice(result.draft, ['02318'])
  assert.equal(chosen.status, 'ready')
  assert.equal(smartDraftToInquiryDrafts(chosen.draft)[0].currency, 'HKD')
})

test('AH 两个都要生成两组草稿', () => {
  const result = parseSmartInquiry('招商银行 100 万 1M 100C 协商敲出 CNY T+1')
  assert.equal(result.status, 'disambiguate')
  const chosen = applyInstrumentChoice(result.draft, result.candidates.map(c => c.code))
  assert.equal(chosen.status, 'ready')
  assert.equal(chosen.comboCount, 2)
  assert.deepEqual(smartDraftToInquiryDrafts(chosen.draft).map(d => d.currency), ['CNY', 'CNY'])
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

test('自定义数值不限范围，改口和追问不误认证券代码', () => {
  const base = parseSmartInquiry('茅台 0万 100.5M 执行价 12345 和 0 和 -2.5 CNY 主3创2 T+1')
  assert.equal(base.status, 'ready')
  assert.equal(base.draft.size, 0)
  assert.deepEqual(base.draft.strikes, [12345, 0, -2.5])
  assert.deepEqual(parseSmartInquiry('期限1M、-123.5', base.draft).draft.tenors, ['1M','-123.5M'])
  assert.deepEqual(parseSmartInquiry('执行价 130', base.draft).draft.strikes, [130])
  const answer = parseSmartInquiry('123456',parseSmartInquiry('腾讯 1.25万 150M').draft)
  assert.deepEqual(answer.draft.strikes, [123456])
  assert.equal(answer.draft.size, 1.25)
})

test('看跌明确拒绝', () => {
  const result = parseSmartInquiry('茅台看跌 500 万 1M 100')
  assert.equal(result.status, 'reject')
  assert.match(result.message, /仅支持看涨/)
})

test('中途改口更新槽位', () => {
  const base = parseSmartInquiry('茅台 500 万 1M 100C').draft
  const changed = parseSmartInquiry('改成 3 个月，规模改成 1000 万 协商敲出 CNY T+1', base)
  assert.equal(changed.status, 'ready')
  assert.deepEqual(changed.draft.tenors, ['3M'])
  assert.equal(changed.draft.size, 1000)
  assert.deepEqual(changed.draft.codes, ['600519'])
})

test('组合数超过 25 警告', () => {
  const result = parseSmartInquiry('茅台、腾讯和美团 500 万，1个月、2个月、3个月，执行价 80、90、100 协商敲出 CNY T+1')
  assert.equal(result.status, 'ready')
  assert.equal(result.comboCount, 27)
  assert.equal(result.comboWarning, true)
})

test('标的、期限、执行价各限三项，超限后可只纠正相应参数', () => {
  const base = parseSmartInquiry('腾讯 500万 1M 100C 主3创2 USD T+5').draft
  for (const [input, field, fix] of [
    ['茅台、腾讯、小米和美团', '标的', '茅台、腾讯、小米'],
    ['1M 2M 3M 9M', '期限', '1M 2M 9M'],
    ['执行价80、90、95、100', '执行价', '执行价80、95、100'],
  ]) {
    const result = parseSmartInquiry(input, base)
    assert.equal(result.status, 'error')
    assert.ok(result.message.includes(field + '最多选择 3 个'))
    const corrected = parseSmartInquiry(fix, result.draft)
    assert.equal(corrected.status, 'ready')
    assert.equal(corrected.comboCount, 3)
    assert.equal(corrected.draft.currency, 'USD')
  }
})

test('同一代码去重，A 股和港股按两个标的计数，超限后仍可改选单一市场', () => {
  const pending = parseSmartInquiry('茅台、腾讯、腾讯、中国平安 500万 1M 100C 主3创2 USD T+5')
  const both = parseSmartInquiry('两个都要', pending.draft)
  assert.equal(both.status, 'disambiguate')
  assert.match(both.message, /最多选择 3 个/)
  const single = parseSmartInquiry('港股', both.draft)
  assert.equal(single.status, 'ready')
  assert.equal(single.draft.codes.length, 3)
})

test('空草稿默认值', () => {
  const draft = createSmartDraft()
  assert.equal(draft.knockout, '')
  assert.equal(draft.exercise, '')
  assert.equal(draft.currency, '')
  assert.equal(draft.dividend, '无要求')
})

test('中文语音表达、主动指定两项无要求', () => {
  const { draft, status } = parseSmartInquiry('茅台 五百万 一个月 100% 人民币 敲出和最快行权日都无要求')
  assert.equal(status, 'ready')
  assert.equal(draft.size, 500)
  assert.deepEqual(draft.tenors, ['1M'])
  assert.deepEqual([draft.knockout, draft.exercise], ['无要求', '无要求'])
  assert.equal(parseSmartInquiry('腾讯 1,000万 1M 100C').draft.size, 1000)
})
test('AH 市场可用文字回答，也可在首句明确两个市场', () => {
  const { draft } = parseSmartInquiry('中国平安 100万 1M 100C')
  assert.deepEqual(parseSmartInquiry('港股', draft).draft.codes, ['02318'])
  const both = parseSmartInquiry('两个都要', draft)
  assert.equal(both.missing, 'knockout')
  assert.equal(parseSmartInquiry('HKD 5连板 T+5', both.draft).comboCount, 2)
  assert.equal(parseSmartInquiry('中国平安 A股和港股都要 100万 1M 100C HKD 5连板 T+5').comboCount, 2)
})
test('数值不设上下限，仍校验选择个数和必填项', () => {
  const result = parseSmartInquiry('茅台 -500.25万 0M 执行价130 CNY 5连板 T+5')
  assert.equal(result.status, 'ready')
  const [draft] = smartDraftToInquiryDrafts(result.draft)
  assert.equal(validateInquiry(draft), '')
  assert.deepEqual([draft.size, draft.tenors, draft.strikes], [-500.25, ['0M'], [130]])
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
  assert.equal(strike.missing, 'knockout')
  assert.deepEqual(strike.draft.strikes,[100])
})
test('点选后继续输入自定义期限，保留已选项', () => {
  const draft = parseSmartInquiry('茅台 500 万').draft
  assert.deepEqual(parseSmartInquiry('期限1M、4', draft).draft.tenors, ['1M', '4M'])
})

test('智能询价识别新参数，并在多轮修改中保留手选币种', () => {
  const initial = parseSmartInquiry('腾讯 1000 万 9M，执行价 95 和 110，主3创2，USD，T+5')
  assert.equal(initial.status, 'ready')
  assert.deepEqual(initial.draft.strikes, [95, 110])
  assert.deepEqual([initial.draft.knockout, initial.draft.exercise, initial.draft.currency], ['主3创2', 'T+5', 'USD'])
  const changed = parseSmartInquiry('币种改为港元，敲出规则改为5连板，最快行权日改为T+1', initial.draft)
  assert.equal(changed.status, 'ready')
  assert.deepEqual([changed.draft.currency, changed.draft.knockout, changed.draft.exercise], ['HKD', '5连板', 'T+1'])
  const multi = parseSmartInquiry('茅台和腾讯', changed.draft)
  assert.deepEqual(smartDraftToInquiryDrafts(multi.draft).map(item => item.currency), ['HKD', 'HKD'])
  assert.equal(parseSmartInquiry('美元和人民币', initial.draft).status, 'reject')
  assert.equal(parseSmartInquiry('分红调整', initial.draft).status, 'reject')
})

test('多标的按输入顺序展示，不能从标的推断询价币种', () => {
  for (const text of ['腾讯和茅台', '腾讯和600519', '00700和茅台']) {
    const { draft } = parseSmartInquiry(text + ' 500万 9M 95C')
    assert.deepEqual(draft.codes, ['00700', '600519'])
    assert.equal(draft.currency, '')
    assert.equal(parseSmartInquiry('主3创2 T+5', draft).missing, 'currency')
  }
  const { draft } = parseSmartInquiry('中国平安和茅台 500万 1M 100C')
  const chosen = applyInstrumentChoice(draft, ['02318'])
  assert.deepEqual(chosen.draft.codes, ['02318', '600519'])
  assert.equal(parseSmartInquiry('用美元结算', chosen.draft).draft.currency, 'USD')
})

test('任何一个必填参数缺失时均不能生成确认卡或提交', () => {
  const parts = { instrument: '腾讯', size: '500万', tenors: '9M', strikes: '95C', knockout: '主3创2', currency: 'USD', exercise: 'T+5' }
  for (const missing of Object.keys(parts)) {
    const text = Object.entries(parts).filter(([key]) => key !== missing).map(([, value]) => value).join(' ')
    const partial = parseSmartInquiry(text)
    assert.equal(partial.status, 'need', missing)
    assert.equal(partial.missing, missing)
    const [incomplete] = smartDraftToInquiryDrafts(partial.draft)
    assert.ok(!incomplete || validateInquiry(incomplete), missing)
    const complete = parseSmartInquiry(parts[missing], partial.draft)
    assert.equal(complete.status, 'ready', missing)
  }
})
