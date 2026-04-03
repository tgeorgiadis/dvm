import { z } from 'zod'

/** Digi-Key catalog number (SKU) used in BOM CSV / cart */
export const digikeyVendorSchema = z.object({
  partNumber: z.string().min(1),
  productUrl: z.string().optional(),
  manufacturerPartNumber: z.string().optional(),
})

export const matchMetaSchema = z.object({
  source: z.enum(['digikey_api', 'manual']),
  at: z.number(),
  note: z.string().optional(),
})

export const supplierRefsSchema = z.object({
  digikey: digikeyVendorSchema.optional(),
  mouser: digikeyVendorSchema.optional(),
  lcsc: digikeyVendorSchema.optional(),
  matchMeta: matchMetaSchema.optional(),
  needsReview: z.boolean().optional(),
})

export type DigikeyVendorRef = z.infer<typeof digikeyVendorSchema>
export type MatchMeta = z.infer<typeof matchMetaSchema>
export type SupplierRefs = z.infer<typeof supplierRefsSchema>

export function parseSupplierRefs(raw: unknown): SupplierRefs | null {
  if (raw == null) return null
  const r = supplierRefsSchema.safeParse(raw)
  return r.success ? r.data : null
}

export function digiKeyProductUrl(partNumber: string): string {
  const q = encodeURIComponent(partNumber)
  return `https://www.digikey.com/en/products/result?keywords=${q}`
}
