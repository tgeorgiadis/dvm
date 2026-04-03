/** DigiKey product search URL for a Digi-Key catalog number (SKU). */
export function digiKeyProductSearchUrl(partNumber: string): string {
  return `https://www.digikey.com/en/products/result?keywords=${encodeURIComponent(partNumber)}`
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`
  }
  return value
}

export type OrderListRow = {
  quantity: number
  partNumber: string
  kind: string
  nominalDisplay: string | null
  supplierRefs: {
    digikey?: {
      partNumber: string
      manufacturerPartNumber?: string
    }
  } | null
}

/** DigiKey BOM-style CSV (unique parts × qty per board). */
export function buildDigiKeyBomCsv(rows: OrderListRow[]): string {
  const header =
    'Quantity,DigiKey Part Number,Manufacturer Part Number,Sony Part No.,Kind,Nominal\n'
  const lines = rows.map((r) => {
    const dk = r.supplierRefs?.digikey?.partNumber ?? ''
    const mpn = r.supplierRefs?.digikey?.manufacturerPartNumber ?? ''
    return [
      String(r.quantity),
      escapeCsvCell(dk),
      escapeCsvCell(mpn),
      escapeCsvCell(r.partNumber),
      escapeCsvCell(r.kind),
      escapeCsvCell(r.nominalDisplay ?? ''),
    ].join(',')
  })
  return header + lines.join('\n')
}

export function downloadTextFile(filename: string, content: string, mime = 'text/csv;charset=utf-8') {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.rel = 'noopener'
  a.click()
  URL.revokeObjectURL(url)
}
