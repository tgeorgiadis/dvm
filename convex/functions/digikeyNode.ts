'use node'

/**
 * DigiKey Partner API (Product Information V4 KeywordSearch) + OAuth client_credentials.
 * Set `DIGIKEY_CLIENT_ID` and `DIGIKEY_CLIENT_SECRET` in the Convex dashboard.
 *
 * Run from a maintainer machine (internal only), e.g.:
 * `npx convex run internal.digikey.kickoffDigiKeySyncAllParts '{"onlyWithoutDigiKey":true}'`
 * (schedules automatic full-table sync in chunks — no manual part IDs)
 * `npx convex run internal.digikeyNode.searchDigiKeyAndSavePart '{"partId":"<parts id>"}'`
 * `npx convex run internal.digikeyNode.searchDigiKeyAndSaveBatch '{"partIds":["<id1>","<id2>"]}'`
 */
import { v } from 'convex/values'
import { buildDigiKeyKeywords, buildElectrolyticSearchQuery } from '../lib/digikeyKeyword'
import {
  filterDigiKeyProductsByCatalog,
  type CatalogPartForMatch,
  type FilterResult,
} from '../lib/digikeyProductMatch'
import { scoreDigiKeyProduct } from '../lib/digikeyRank'
import { digiKeyProductUrl, parseSupplierRefs } from '../lib/supplierRefs'
import type { SupplierRefs } from '../lib/supplierRefs'
import type { Id } from './_generated/dataModel'
import { internal } from './_generated/api'
import { internalAction, type ActionCtx } from './_generated/server'

const DIGIKEY_TOKEN_URL = 'https://api.digikey.com/v1/oauth2/token'
const DIGIKEY_KEYWORD_URL = 'https://api.digikey.com/products/v4/search/keyword'

type DigiKeyProduct = {
  Manufacturer?: { Name?: string }
  DigiKeyPartNumber?: string
  ManufacturerProductNumber?: string
  ProductDescription?: string
  Parameters?: Array<{ ParameterText?: string; ValueText?: string }>
}

type KeywordSearchResponse = {
  Products?: DigiKeyProduct[]
  ProductsCount?: number
}

/**
 * KeywordSearch v4 often has **no** top-level `DigiKeyPartNumber`; the orderable SKU is
 * `DigiKeyProductNumber` on each `ProductVariations[]` row (Cut Tape vs reel, etc.).
 */
function variationSku(v: Record<string, unknown>): string | null {
  const a =
    typeof v.DigiKeyProductNumber === 'string'
      ? v.DigiKeyProductNumber
      : typeof v.DigiKeyPartNumber === 'string'
        ? v.DigiKeyPartNumber
        : ''
  const t = a.trim()
  return t.length > 0 ? t : null
}

/** Prefer a hobbyist-friendly cut qty (Cut Tape / MOQ 1) over full reel SKUs. */
function pickPreferredVariationSku(raw: unknown): string | null {
  if (raw == null || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const vars = o.ProductVariations
  if (!Array.isArray(vars) || vars.length === 0) return null

  type Scored = { sku: string; score: number }
  const scored: Scored[] = []
  for (const item of vars) {
    if (item == null || typeof item !== 'object') continue
    const v = item as Record<string, unknown>
    const sku = variationSku(v)
    if (!sku) continue
    const pkg = v.PackageType as Record<string, unknown> | undefined
    const pkgName = typeof pkg?.Name === 'string' ? pkg.Name.toLowerCase() : ''
    const moq = v.MinimumOrderQuantity
    const moqNum = typeof moq === 'number' ? moq : 999999
    let score = 0
    if (pkgName.includes('cut tape')) score += 100
    if (pkgName.includes('digi-reel')) score += 60
    if (moqNum <= 1) score += 50
    if (pkgName.includes('tape & reel') && !pkgName.includes('digi-reel')) score -= 20
    scored.push({ sku, score })
  }
  if (scored.length === 0) return null
  scored.sort((a, b) => b.score - a.score)
  return scored[0].sku
}

/** DigiKey JSON field names differ by endpoint/version; try several paths. */
function extractDigiKeySku(raw: unknown): string | null {
  if (raw == null || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const topLevel = [
    o.DigiKeyProductNumber,
    o.DigiKeyPartNumber,
    o.DigiPartNumber,
    (o.Product as Record<string, unknown> | undefined)?.DigiKeyPartNumber,
    (o.Product as Record<string, unknown> | undefined)?.DigiKeyProductNumber,
    (o.ProductDetails as Record<string, unknown> | undefined)?.DigiKeyPartNumber,
    (o.ProductDetails as Record<string, unknown> | undefined)?.DigiKeyProductNumber,
  ]
  for (const c of topLevel) {
    if (typeof c === 'string' && c.trim().length > 0) return c.trim()
  }
  return pickPreferredVariationSku(raw)
}

function safeJsonPreview(value: unknown, maxLen: number): string {
  try {
    const s = JSON.stringify(value)
    if (s.length <= maxLen) return s
    return `${s.slice(0, maxLen)}… (${s.length} chars total)`
  } catch {
    return String(value)
  }
}

function summarizeSearchForDebug(
  keywords: string,
  search: KeywordSearchResponse,
  best: unknown,
): Record<string, string | number | boolean | string[]> {
  const products = search.Products
  const list = Array.isArray(products) ? products : []
  const first = list[0] as Record<string, unknown> | undefined
  const searchRecord = search as Record<string, unknown>
  return {
    keywords,
    productsArrayLength: list.length,
    searchTopLevelKeys: JSON.stringify(Object.keys(searchRecord)),
    searchResponsePreview: safeJsonPreview(search, 3500),
    firstProductTopLevelKeys:
      first != null ? JSON.stringify(Object.keys(first)) : '(no first product)',
    bestProductTopLevelKeys:
      best != null && typeof best === 'object'
        ? JSON.stringify(Object.keys(best as object))
        : String(best),
    extractedSkuFromBest: extractDigiKeySku(best) ?? '(none)',
    firstProductPreview: first != null ? safeJsonPreview(first, 1800) : '(empty)',
    productsCountField:
      typeof searchRecord.ProductsCount === 'number' ? searchRecord.ProductsCount : '(n/a)',
  }
}

function logDigiKeyStep(message: string, data: Record<string, unknown>) {
  console.log(`[digikey] ${message}`, JSON.stringify(data))
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** Transient failures — safe to retry (DigiKey / gateway overload). */
function isRetryableHttpStatus(status: number): boolean {
  return status === 408 || status === 429 || (status >= 500 && status <= 599)
}

/** Turn HTML/JSON error bodies into a short readable string (avoids `[object Object]`). */
function formatDigiKeyErrorBody(text: string, maxLen = 900): string {
  const trimmed = text.trim()
  try {
    const j = JSON.parse(trimmed) as Record<string, unknown>
    if (j != null && typeof j === 'object') {
      const bits: string[] = []
      if (typeof j.title === 'string') bits.push(j.title)
      if (typeof j.detail === 'string') bits.push(j.detail)
      if (typeof j.status === 'number') bits.push(`http ${j.status}`)
      if (typeof j.correlationId === 'string') bits.push(`correlationId=${j.correlationId}`)
      if (j.errors !== undefined) {
        try {
          bits.push(`errors=${JSON.stringify(j.errors).slice(0, 400)}`)
        } catch {
          bits.push(`errors=${String(j.errors)}`)
        }
      }
      if (bits.length > 0) return bits.join(' | ').slice(0, maxLen)
    }
  } catch {
    // not JSON
  }
  return trimmed.slice(0, maxLen)
}

const RETRY_MAX_ATTEMPTS = 5
const RETRY_BASE_MS = 1_500

async function fetchAccessToken(clientId: string, clientSecret: string): Promise<string> {
  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    grant_type: 'client_credentials',
  })
  for (let attempt = 0; attempt < RETRY_MAX_ATTEMPTS; attempt++) {
    const res = await fetch(DIGIKEY_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    })
    if (res.ok) {
      const json = (await res.json()) as { access_token?: string }
      if (!json.access_token) {
        throw new Error('DigiKey OAuth: missing access_token')
      }
      return json.access_token
    }
    const t = await res.text()
    const msg = formatDigiKeyErrorBody(t)
    if (isRetryableHttpStatus(res.status) && attempt < RETRY_MAX_ATTEMPTS - 1) {
      const delay = Math.min(
        45_000,
        RETRY_BASE_MS * 2 ** attempt + Math.floor(Math.random() * 800),
      )
      console.log(
        `[digikey] OAuth ${res.status} (${msg.slice(0, 120)}), retry ${attempt + 2}/${RETRY_MAX_ATTEMPTS} in ${delay}ms`,
      )
      await sleep(delay)
      continue
    }
    throw new Error(`DigiKey OAuth ${res.status}: ${msg}`)
  }
  throw new Error('DigiKey OAuth: exhausted retries')
}

async function keywordSearch(
  accessToken: string,
  clientId: string,
  keywords: string,
  recordCount = 20,
): Promise<KeywordSearchResponse> {
  for (let attempt = 0; attempt < RETRY_MAX_ATTEMPTS; attempt++) {
    const res = await fetch(DIGIKEY_KEYWORD_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'X-DIGIKEY-Client-Id': clientId,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        Keywords: keywords,
        RecordCount: recordCount,
        RecordStartPosition: 0,
      }),
    })
    if (res.ok) {
      return (await res.json()) as KeywordSearchResponse
    }
    const t = await res.text()
    const msg = formatDigiKeyErrorBody(t)
    if (isRetryableHttpStatus(res.status) && attempt < RETRY_MAX_ATTEMPTS - 1) {
      const delay = Math.min(
        45_000,
        RETRY_BASE_MS * 2 ** attempt + Math.floor(Math.random() * 800),
      )
      console.log(
        `[digikey] KeywordSearch ${res.status} (${msg.slice(0, 120)}), retry ${attempt + 2}/${RETRY_MAX_ATTEMPTS} in ${delay}ms`,
      )
      await sleep(delay)
      continue
    }
    throw new Error(`DigiKey KeywordSearch ${res.status}: ${msg}`)
  }
  throw new Error('DigiKey KeywordSearch: exhausted retries')
}

type SearchFailure = {
  ok: false
  error: string
  debug: Record<string, string | number | boolean | string[]>
}

type SearchSuccess = { ok: true; digiKeyPartNumber?: string; keywords: string }

async function runSearchAndSave(
  ctx: ActionCtx,
  partId: string,
  clientId: string,
  clientSecret: string,
): Promise<SearchSuccess | SearchFailure> {
  const pid = partId as Id<'parts'>
  const part = await ctx.runQuery(internal.digikey.getPartRow, { partId: pid })
  if (!part) {
    return { ok: false, error: 'Part not found', debug: { partId: String(partId) } }
  }
  const kw = keywordsForPart({
    kind: part.kind,
    nominalDisplay: part.nominalDisplay ?? null,
    capacitancePicofarads: part.capacitancePicofarads ?? null,
    voltageRating: part.voltageRating ?? null,
    resistanceMilliohms: part.resistanceMilliohms ?? null,
    tolerancePercentMillis: part.tolerancePercentMillis ?? null,
  })
  const token = await fetchAccessToken(clientId, clientSecret)
  const search = await keywordSearch(token, clientId, kw)
  const products = search.Products ?? []
  const catalog: CatalogPartForMatch = {
    kind: part.kind,
    nominalDisplay: part.nominalDisplay ?? null,
    capacitancePicofarads: part.capacitancePicofarads ?? null,
    voltageRating: part.voltageRating ?? null,
    tolerancePercentMillis: part.tolerancePercentMillis ?? null,
  }
  const filterResult = filterDigiKeyProductsByCatalog(products, catalog)
  const { best, rawBest } = pickBestProduct(filterResult.filtered, part.kind)
  if (!best) {
    const debug = {
      ...summarizeSearchForDebug(kw, search, null),
      filterProductsIn: products.length,
      filterProductsOut: filterResult.filtered.length,
      filterUsedFallback: filterResult.usedFallback,
      filterFallbackReason: filterResult.fallbackReason ?? '',
    }
    logDigiKeyStep('no_best_product', { ...debug, partId, kind: part.kind })
    return {
      ok: false,
      error: `No DigiKey products for keywords: ${kw.slice(0, 120)}`,
      debug,
    }
  }
  const built = buildSupplierRefsFromProduct(best, part.kind, rawBest, filterResult)
  if ('error' in built) {
    const debug = {
      ...summarizeSearchForDebug(kw, search, rawBest ?? best),
      ...built.debugExtra,
      partId: String(partId),
      kind: part.kind,
      hint:
        'If DigiKeyPartNumber is missing, the API may use different JSON keys — see firstProductPreview, searchResponsePreview, and bestProductTopLevelKeys.',
    }
    logDigiKeyStep('build_supplier_refs_failed', debug as Record<string, unknown>)
    return { ok: false, error: built.error, debug }
  }
  const { refs } = built
  const res = (await ctx.runMutation(internal.digikey.setPartSupplierRefs, {
    partId: pid,
    supplierRefs: refs,
  })) as { ok: boolean; error?: string }
  if (!res.ok) {
    return {
      ok: false,
      error: res.error ?? 'setPartSupplierRefs failed',
      debug: { partId, keywords: kw },
    }
  }
  return {
    ok: true,
    digiKeyPartNumber: refs.digikey?.partNumber,
    keywords: kw,
  }
}

function productScoreInputs(p: DigiKeyProduct) {
  return {
    manufacturer: p.Manufacturer?.Name,
    description: p.ProductDescription,
    parameters: p.Parameters,
  }
}

/** Normalize API row to our shape; keeps extra fields for SKU extraction. */
function asDigiKeyProduct(raw: unknown): DigiKeyProduct {
  if (raw == null || typeof raw !== 'object') return {}
  const p = raw as Record<string, unknown>
  const m = p.Manufacturer
  const manufacturer =
    m != null && typeof m === 'object' && 'Name' in (m as object)
      ? { Name: String((m as { Name?: unknown }).Name ?? '') }
      : undefined
  const descFromNested =
    p.Description != null && typeof p.Description === 'object'
      ? String((p.Description as Record<string, unknown>).ProductDescription ?? '')
      : ''
  const productDescription =
    typeof p.ProductDescription === 'string'
      ? p.ProductDescription
      : descFromNested.length > 0
        ? descFromNested
        : undefined

  return {
    Manufacturer: manufacturer,
    DigiKeyPartNumber:
      typeof p.DigiKeyPartNumber === 'string'
        ? p.DigiKeyPartNumber
        : typeof p.DigiKeyProductNumber === 'string'
          ? p.DigiKeyProductNumber
          : extractDigiKeySku(raw) ?? undefined,
    ManufacturerProductNumber:
      typeof p.ManufacturerProductNumber === 'string'
        ? p.ManufacturerProductNumber
        : typeof (p.ManufacturerPartNumber as string | undefined) === 'string'
          ? (p.ManufacturerPartNumber as string)
          : undefined,
    ProductDescription: productDescription,
    Parameters: Array.isArray(p.Parameters) ? (p.Parameters as DigiKeyProduct['Parameters']) : undefined,
  }
}

function pickBestProduct(
  products: unknown[],
  kind: string,
): { best: DigiKeyProduct | null; rawBest: unknown | null } {
  if (products.length === 0) return { best: null, rawBest: null }
  const normalized = products.map((raw) => asDigiKeyProduct(raw))
  const electrolytic = kind === 'electrolytic'
  let best: DigiKeyProduct | null = null
  let rawBest: unknown | null = null
  let bestScore = -1
  for (let i = 0; i < normalized.length; i++) {
    const p = normalized[i]
    const man = p.Manufacturer?.Name ?? ''
    if (electrolytic && !man.toLowerCase().includes('nichicon')) {
      continue
    }
    const { score } = scoreDigiKeyProduct(productScoreInputs(p))
    if (score > bestScore) {
      bestScore = score
      best = p
      rawBest = products[i]
    }
  }
  if (best != null) return { best, rawBest }
  // No Nichicon hit for electrolytic — fall back to best score among all
  for (let i = 0; i < normalized.length; i++) {
    const p = normalized[i]
    const { score } = scoreDigiKeyProduct(productScoreInputs(p))
    if (score > bestScore) {
      bestScore = score
      best = p
      rawBest = products[i]
    }
  }
  return { best, rawBest }
}

function keywordsForPart(part: {
  kind: string
  nominalDisplay: string | null
  capacitancePicofarads: number | null
  voltageRating: string | null
  resistanceMilliohms: number | null
  tolerancePercentMillis: number | null
}): string {
  if (part.kind === 'electrolytic') {
    return buildElectrolyticSearchQuery({
      nominalDisplay: part.nominalDisplay,
      capacitancePicofarads: part.capacitancePicofarads,
      voltageRating: part.voltageRating,
    })
  }
  return buildDigiKeyKeywords({
    kind: part.kind,
    nominalDisplay: part.nominalDisplay,
    capacitancePicofarads: part.capacitancePicofarads,
    voltageRating: part.voltageRating,
    resistanceMilliohms: part.resistanceMilliohms,
    tolerancePercentMillis: part.tolerancePercentMillis,
  })
}

function buildSupplierRefsFromProduct(
  product: DigiKeyProduct,
  kind: string,
  rawBest: unknown | undefined,
  filterMeta: FilterResult,
): { refs: SupplierRefs } | { error: string; debugExtra: Record<string, string> } {
  const sku =
    (product.DigiKeyPartNumber?.trim() || (rawBest != null ? extractDigiKeySku(rawBest) : null)) ?? ''
  if (!sku) {
    return {
      error:
        'Could not extract Digi-Key orderable SKU (expected DigiKeyProductNumber in ProductVariations or top-level part number)',
      debugExtra: {
        rawBestPreview: rawBest != null ? safeJsonPreview(rawBest, 2500) : '(no raw)',
      },
    }
  }
  const { score } = scoreDigiKeyProduct({
    manufacturer: product.Manufacturer?.Name,
    description: product.ProductDescription,
    parameters: product.Parameters,
  })
  const electrolytic = kind === 'electrolytic'
  const needsReviewBase =
    electrolytic && !(product.Manufacturer?.Name ?? '').toLowerCase().includes('nichicon')
      ? true
      : score < 105 && electrolytic

  let note =
    'KeywordSearch; ranked by operating-temp heuristic (+ Nichicon filter for electrolytics); catalog µF/V/mount filter before pick'
  if (filterMeta.fallbackReason === 'mounting_hint_relaxed') {
    note +=
      '; mounting hint relaxed (µF+V matched from Parameters — verify radial SMD vs through-hole from BOM/photo)'
  } else if (filterMeta.fallbackReason === 'voltage_relaxed') {
    note += '; voltage match relaxed (µF matched only — verify rated voltage)'
  } else if (filterMeta.usedFallback) {
    note +=
      '; WARNING: no DigiKey row matched catalog µF/V in Parameters — picked from keyword order; verify capacitance and MPN'
  }

  const refs: SupplierRefs = {
    digikey: {
      partNumber: sku,
      productUrl: digiKeyProductUrl(sku),
      manufacturerPartNumber: product.ManufacturerProductNumber,
    },
    matchMeta: {
      source: 'digikey_api',
      at: Date.now(),
      note,
    },
    needsReview: needsReviewBase || filterMeta.reviewSuggested ? true : undefined,
  }
  return { refs }
}

export const searchDigiKeyAndSavePart = internalAction({
  args: { partId: v.id('parts') },
  handler: async (ctx, { partId }) => {
    const clientId = process.env.DIGIKEY_CLIENT_ID
    const clientSecret = process.env.DIGIKEY_CLIENT_SECRET
    if (!clientId || !clientSecret) {
      return {
        ok: false as const,
        error: 'Set DIGIKEY_CLIENT_ID and DIGIKEY_CLIENT_SECRET in Convex environment variables.',
      }
    }
    try {
      return await runSearchAndSave(ctx, partId as string, clientId, clientSecret)
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      console.log('[digikey] searchDigiKeyAndSavePart threw', msg)
      return {
        ok: false as const,
        error: msg,
        debug: {
          partId: String(partId),
          thrown: true,
          message: msg,
        },
      }
    }
  },
})

export const searchDigiKeyAndSaveBatch = internalAction({
  args: { partIds: v.array(v.id('parts')) },
  handler: async (ctx, { partIds }) => {
    const clientId = process.env.DIGIKEY_CLIENT_ID
    const clientSecret = process.env.DIGIKEY_CLIENT_SECRET
    if (!clientId || !clientSecret) {
      return {
        results: [] as Array<{ partId: string; ok: boolean; error?: string }>,
        error: 'Set DIGIKEY_CLIENT_ID and DIGIKEY_CLIENT_SECRET in Convex environment variables.',
      }
    }
    const slice = partIds.slice(0, 15)
    const out: Array<{
      partId: string
      ok: boolean
      error?: string
      debug?: SearchFailure['debug']
    }> = []
    for (const partId of slice) {
      try {
        const r = await runSearchAndSave(ctx, partId as string, clientId, clientSecret)
        if (r.ok) {
          out.push({ partId, ok: true })
        } else {
          out.push({ partId, ok: false, error: r.error, debug: r.debug })
        }
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e)
        out.push({ partId, ok: false, error: msg })
      }
    }
    return { results: out }
  },
})

/**
 * One page of the full-table sync: processes `pageSize` parts, then schedules the next page.
 */
export const syncDigiKeyAllPartsChunk = internalAction({
  args: {
    cursor: v.union(v.string(), v.null()),
    onlyWithoutDigiKey: v.boolean(),
    delayMsBetweenChunks: v.number(),
    pageSize: v.number(),
  },
  handler: async (ctx, { cursor, onlyWithoutDigiKey, delayMsBetweenChunks, pageSize }) => {
    const clientId = process.env.DIGIKEY_CLIENT_ID
    const clientSecret = process.env.DIGIKEY_CLIENT_SECRET
    if (!clientId || !clientSecret) {
      return {
        ok: false as const,
        done: true as const,
        error: 'Set DIGIKEY_CLIENT_ID and DIGIKEY_CLIENT_SECRET in Convex environment variables.',
      }
    }

    const page = await ctx.runQuery(internal.digikey.listPartIdsPage, {
      cursor,
      pageSize,
    })

    let processed = 0
    let skipped = 0
    let failed = 0

    for (const partId of page.partIds) {
      const part = await ctx.runQuery(internal.digikey.getPartRow, { partId })
      if (!part) continue
      const refs = parseSupplierRefs(part.supplierRefs as unknown)
      if (onlyWithoutDigiKey && refs?.digikey?.partNumber) {
        skipped += 1
        continue
      }
      const r = await runSearchAndSave(ctx, partId as string, clientId, clientSecret)
      if (r.ok) processed += 1
      else failed += 1
    }

    if (!page.isDone) {
      await ctx.scheduler.runAfter(delayMsBetweenChunks, internal.digikeyNode.syncDigiKeyAllPartsChunk, {
        cursor: page.continueCursor,
        onlyWithoutDigiKey,
        delayMsBetweenChunks,
        pageSize,
      })
    }

    return {
      ok: true as const,
      done: page.isDone,
      thisChunk: {
        processed,
        skipped,
        failed,
        scanned: page.partIds.length,
      },
      scheduledNext: !page.isDone,
    }
  },
})
