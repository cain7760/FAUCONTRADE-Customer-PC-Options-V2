import { confirmationFiles } from './confirmationModel.js'
import { createZipArchive } from '../../utils/zipArchive.js'

async function loadPdf(file, id, baseUrl, fetchFile) {
  const response = await fetchFile(baseUrl + file.path)
  if (!response.ok) throw new Error(`${id} 文件加载失败，请重试`)
  const bytes = new Uint8Array(await response.arrayBuffer())
  if (new TextDecoder().decode(bytes.slice(0, 5)) !== '%PDF-') throw new Error(`${id} 文件格式无效`)
  return { name: file.name, bytes }
}

export async function prepareConfirmationDownload(documentNos, { baseUrl = '/', fetchFile = fetch } = {}) {
  const ids = [...new Set(documentNos)]
  if (!ids.length) throw new Error('请先勾选确认书文档编号')
  const files = await Promise.all(ids.map(async id => {
    const file = confirmationFiles[id]
    if (!file) throw new Error(`${id} 暂无可下载文件`)
    return loadPdf(file, id, baseUrl, fetchFile)
  }))
  return { bytes: createZipArchive(files), filename: ids.length === 1 ? `${ids[0]}.zip` : `交易确认书_${ids.length}份.zip`, count: ids.length }
}
export async function prepareClosedOptionConfirmationDownload(row, kind, { baseUrl = '/', fetchFile = fetch } = {}) {
  const ids = kind === 'opening' ? [row.confirmations?.opening].filter(Boolean)
    : [...new Set(row.confirmations?.closing)]
  if (!ids.length) throw new Error('暂无可下载的确认书')
  const files = await Promise.all(ids.map(id => {
    const name = `${id}.pdf`
    return loadPdf({ name, path: `confirmations/options/closed/${name}` }, id, baseUrl, fetchFile)
  }))
  if (files.length === 1) return { filename: files[0].name, bytes: files[0].bytes, mimeType: 'application/pdf' }
  return { filename: `${row.id}_平仓确认书.zip`, bytes: createZipArchive(files) }
}

export function saveConfirmationDownload(download) {
  const href = URL.createObjectURL(new Blob([download.bytes], { type: download.mimeType ?? 'application/zip' }))
  const link = document.createElement('a')
  link.href = href; link.download = download.filename; link.click()
  setTimeout(() => URL.revokeObjectURL(href), 1000)
}
