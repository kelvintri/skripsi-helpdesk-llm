import path from 'node:path'
import { build } from 'esbuild'

const rootDir = path.resolve(import.meta.dirname, '..')

const targets = [
  { entry: 'scripts/migrate.ts', out: 'ops/migrate.cjs' },
  { entry: 'src/db/seed.ts', out: 'ops/seed.cjs' },
  { entry: 'scripts/register-webhook.ts', out: 'ops/register-webhook.cjs' },
]

for (const target of targets) {
  await build({
    entryPoints: [path.join(rootDir, target.entry)],
    outfile: path.join(rootDir, target.out),
    bundle: true,
    platform: 'node',
    target: 'node24',
    format: 'cjs',
    sourcemap: false,
    logLevel: 'info',
  })
}
