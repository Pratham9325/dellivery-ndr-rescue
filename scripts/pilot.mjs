// Load only the two JSONL files from the exact published v1.1 archive.
// A local ZIP path also works offline. Never stage pilot/ in Git.
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { inflateRawSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

export async function pilot(explicitPath) {
  const name = '1797841775583-dellivery_pack_v1.1.zip'
  const file =
    explicitPath ||
    [name, '../' + name, join(homedir(), 'Downloads', name)].find((p) => existsSync(p))
  let zip
  if (file) zip = readFileSync(file)
  else {
    const response = await fetch('https://d2ufls9ug2ki79.cloudfront.net/uploaded/' + name, {
      signal: AbortSignal.timeout(30000),
    })
    if (!response.ok) throw Error('Download failed. Use npm run pilot -- path-to-zip.')
    zip = Buffer.from(await response.arrayBuffer())
  }
  const expected = '29a1c5287bb14d4022de9d16c6a749442c14733f60bb28daef99e2c5bc58c1fb'
  if (createHash('sha256').update(zip).digest('hex') !== expected)
    throw Error('Expected the original v1.1 ZIP, unchanged.')
  const targets = ['sample_conversations.jsonl', 'ndr_events.jsonl']
  mkdirSync('pilot', { recursive: true })
  let pos = 0,
    loaded = 0
  while (pos + 30 < zip.length && zip.readUInt32LE(pos) === 0x04034b50) {
    const size = zip.readUInt32LE(pos + 18),
      len = zip.readUInt16LE(pos + 26),
      extra = zip.readUInt16LE(pos + 28)
    const filename = zip.toString('utf8', pos + 30, pos + 30 + len)
    const start = pos + 30 + len + extra
    if (targets.includes(filename)) {
      const raw = zip.subarray(start, start + size)
      const data = zip.readUInt16LE(pos + 8) === 8 ? inflateRawSync(raw) : raw
      writeFileSync(join('pilot', filename), data, { mode: 0o600 })
      loaded++
    }
    pos = start + size
  }
  if (loaded !== 2) throw Error('Missing pilot files.')
}
if (resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await pilot(process.argv[2])
  console.log('Verified and unpacked the pilot events and sample conversations into pilot/.')
}
