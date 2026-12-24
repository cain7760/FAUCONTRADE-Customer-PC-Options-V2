export async function downloadXls(name, header, records) {
  const { utils, writeFile } = await import('xlsx')
  const workbook = utils.book_new()
  // BIFF8 每张工作表最多 65,536 行，预留一行表头。
  const rowsPerSheet = 65_535
  const sheetCount = Math.max(1, Math.ceil(records.length / rowsPerSheet))
  for (let index = 0; index < sheetCount; index++) {
    const start = index * rowsPerSheet
    const sheet = utils.aoa_to_sheet([header, ...records.slice(start, start + rowsPerSheet)])
    utils.book_append_sheet(workbook, sheet, index === 0 ? '数据' : `数据 ${index + 1}`)
  }
  writeFile(workbook, `${name}.xls`, { bookType: 'biff8' })
}
