import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { read, set_fs, utils } from 'xlsx'
import { downloadXls } from './downloadXls.js'

test('导出 BIFF8 工作簿，保留原始文本和超出单页限制的数据', async t => {
  set_fs(fs)
  const directory = fs.mkdtempSync(join(tmpdir(), 'faucon-export-'))
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }))
  const name = join(directory, '期权持仓')
  const header = ['证券代码', '标的名称', '备注']
  const first = ['000001', '=SUM(A1)', '说明,"原文"\n第二行']
  const last = ['00700', '腾讯控股', '末行']
  const records = [first, ...Array.from({ length: 65_534 }, () => ['600036', '招商银行', '']), last]

  await downloadXls(name, header, records)

  const bytes = fs.readFileSync(`${name}.xls`)
  assert.equal(bytes.subarray(0, 8).toString('hex'), 'd0cf11e0a1b11ae1')
  const workbook = read(bytes)
  assert.deepEqual(workbook.SheetNames, ['数据', '数据 2'])
  const sheet = workbook.Sheets['数据']
  assert.equal(sheet['!ref'], 'A1:C65536')
  assert.equal(sheet.B2.f, undefined)
  assert.equal(sheet.B2.t, 's')
  assert.deepEqual(utils.sheet_to_json(sheet, { header: 1, range: 'A1:C2' }), [header, first])
  assert.deepEqual(utils.sheet_to_json(workbook.Sheets['数据 2'], { header: 1 }), [header, last])
})
