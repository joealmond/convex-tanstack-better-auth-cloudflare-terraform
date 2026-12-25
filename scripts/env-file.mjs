import { existsSync, readFileSync, writeFileSync } from 'node:fs'

export function readEnv(path = '.env.local') {
  if (!existsSync(path)) return {}
  return Object.fromEntries(
    readFileSync(path, 'utf8')
      .split(/\r?\n/)
      .filter((line) => line && !line.trimStart().startsWith('#') && line.includes('='))
      .map((line) => {
        const index = line.indexOf('=')
        const value = line.slice(index + 1)
        const quoted = /^\s*(['"])(.*?)\1(?:\s+#.*|\s*)$/.exec(value)
        return [
          line.slice(0, index).trim(),
          quoted
            ? quoted[2]
            : value
                .replace(/\s+#.*$/, '')
                .trim()
                .replace(/^['"]|['"]$/g, ''),
        ]
      })
  )
}

export function updateEnv(path, updates) {
  const existing = existsSync(path) ? readFileSync(path, 'utf8') : ''
  const pending = new Set(Object.keys(updates))
  const lineFor = (key) => {
    const value = updates[key]
    return `${key}=${/\s#/.test(value) ? `'${value}'` : value}`
  }
  const lines = existing.split(/\r?\n/).map((line) => {
    const index = line.indexOf('=')
    const key = index === -1 ? '' : line.slice(0, index).trim()
    if (!Object.hasOwn(updates, key)) return line
    pending.delete(key)
    return lineFor(key)
  })
  for (const key of pending) lines.push(lineFor(key))
  writeFileSync(
    path,
    `${lines.filter((line, index) => line || index < lines.length - 1).join('\n')}\n`,
    { mode: 0o600 }
  )
}
