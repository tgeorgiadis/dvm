/**
 * better-convex codegen emits `import schema, { relations }` but only uses `relations`,
 * which fails `tsc` with noUnusedLocals. Reconcile after each `bun run codegen`.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const file = resolve('convex/functions/generated/server.ts')
let s = readFileSync(file, 'utf8')
const needle = "import schema, { relations } from '../schema';\n\n\n\nconst ormFunctions"
const replacement = "import schema, { relations } from '../schema';\n\nvoid schema;\n\nconst ormFunctions"
if (s.includes(needle)) {
  s = s.replace(needle, replacement)
  writeFileSync(file, s)
  console.log('patched convex/functions/generated/server.ts (void schema)')
} else if (s.includes('void schema')) {
  console.log('convex/functions/generated/server.ts already patched')
} else {
  console.warn('patch-generated-server-import: pattern not found; skip')
  process.exitCode = 0
}
