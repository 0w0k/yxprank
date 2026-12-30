export function saveCsv(title: string, rows: string[][]) {
  const csv = rows
    .map((row) => row.map((field) => '"' + field.replaceAll('"', '""') + '"').join(','))
    .join('\r\n')
  const a = document.createElement('a')
  a.download = `弈仙-第一名-${title}.csv`
  a.href = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }))
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
