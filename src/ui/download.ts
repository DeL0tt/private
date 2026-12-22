import type { TransferFile } from '../data/exportData'

export const downloadFile = (file: TransferFile, name: string) => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(file)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  const safe = name.toLocaleLowerCase('de').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '')
  link.download = `wochenplaner-${safe}-${file.exportedAt}.json`
  link.click()
  // Manche Browser lesen die Datei erst nach dem Klick.
  setTimeout(() => {
    URL.revokeObjectURL(url)
  }, 10_000)
}
