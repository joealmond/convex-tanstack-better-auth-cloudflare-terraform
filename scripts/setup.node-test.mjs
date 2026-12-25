import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import {
  chmodSync,
  copyFileSync,
  cpSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test, { after } from 'node:test'
import { parseEnv } from 'node:util'

const repository = resolve(import.meta.dirname, '..')
const clerkApp = mkdtempSync(join(tmpdir(), 'convexkit-clerk-'))
after(() => rmSync(clerkApp, { recursive: true, force: true }))
for (const scripts of ['scripts', 'packages/create-convexkit/templates/clerk/scripts'])
  cpSync(join(repository, scripts), join(clerkApp, 'scripts'), { recursive: true })
const clerkSetup = join(clerkApp, 'scripts/setup.mjs')

function withFakeNpx(cwd) {
  const mock = join(cwd, 'npx')
  writeFileSync(
    mock,
    '#!/usr/bin/env node\nimport { appendFileSync } from "node:fs"; const chunks = []; for await (const chunk of process.stdin) chunks.push(chunk); appendFileSync(process.env.CAPTURE_FILE, JSON.stringify({ args: process.argv.slice(2), input: Buffer.concat(chunks).toString() }) + "\\n")\n'
  )
  chmodSync(mock, 0o755)
  return {
    ...process.env,
    PATH: `${cwd}:${process.env.PATH}`,
    CAPTURE_FILE: join(cwd, 'commands.jsonl'),
  }
}

function fakeNpxCommands(cwd) {
  return readFileSync(join(cwd, 'commands.jsonl'), 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line))
}

async function answerSetup(script, answers, options) {
  const setup = spawn(process.execPath, [script], options)
  let output = ''
  let unanswered = ''
  setup.stderr.on('data', (chunk) => (output += chunk))
  setup.stdout.on('data', (chunk) => {
    output += chunk
    unanswered += chunk
    if (!unanswered.endsWith(': ')) return
    const question = Object.keys(answers).find((part) => unanswered.includes(part))
    unanswered = ''
    setup.stdin.write(`${answers[question]}\n`)
  })
  const [status] = await once(setup, 'close')
  return { status, output }
}

for (const [name, script] of [
  ['Better Auth setup', join(repository, 'scripts/setup.mjs')],
  ['Clerk setup', clerkSetup],
]) {
  test(`${name} preserves existing settings without explicit overwrite`, () => {
    const cwd = mkdtempSync(join(tmpdir(), 'convexkit-setup-'))
    try {
      const original =
        'CUSTOM_SETTING=preserve-me\nBETTER_AUTH_SECRET=private-existing-secret\nCLERK_SECRET_KEY=private-clerk-secret\n'
      writeFileSync(join(cwd, '.env.local'), original)
      const result = spawnSync(process.execPath, [script, '--yes'], { cwd, encoding: 'utf8' })
      assert.equal(result.status, 0, result.stderr)
      assert.equal(readFileSync(join(cwd, '.env.local'), 'utf8'), original)
      const preview = spawnSync(process.execPath, [script, '--dry-run', '--yes'], {
        cwd,
        encoding: 'utf8',
      })
      assert.equal(preview.status, 0, preview.stderr)
      assert.doesNotMatch(preview.stdout, /private-existing-secret|private-clerk-secret/)
    } finally {
      rmSync(cwd, { recursive: true, force: true })
    }
  })
  test(`${name} rejects placeholder configuration instead of claiming setup succeeded`, () => {
    const cwd = mkdtempSync(join(tmpdir(), 'convexkit-setup-'))
    try {
      copyFileSync(join(repository, '.env.example'), join(cwd, '.env.example'))
      const result = spawnSync(process.execPath, [script, '--yes'], { cwd, encoding: 'utf8' })
      assert.equal(result.status, 1)
      assert.match(result.stderr, /placeholder|project value/)
    } finally {
      rmSync(cwd, { recursive: true, force: true })
    }
  })
}

test('Better Auth setup sends backend secrets through stdin', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'convexkit-setup-'))
  try {
    writeFileSync(
      join(cwd, '.env.example'),
      'CONVEX_DEPLOYMENT=dev:test\nVITE_CONVEX_URL=https://test.convex.cloud\nVITE_CONVEX_SITE_URL=https://test.convex.site\nBETTER_AUTH_SECRET="test #secret"\nSITE_URL=http://localhost:3000\n'
    )
    const result = spawnSync(process.execPath, [join(repository, 'scripts/setup.mjs'), '--yes'], {
      cwd,
      encoding: 'utf8',
      env: withFakeNpx(cwd),
    })
    assert.equal(result.status, 0, result.stderr)
    const commands = fakeNpxCommands(cwd)
    const secretSet = commands.find((command) => command.args.at(-1) === 'BETTER_AUTH_SECRET')
    assert.equal(secretSet.input, 'test #secret')
    assert.equal(
      parseEnv(readFileSync(join(cwd, '.env.local'), 'utf8')).BETTER_AUTH_SECRET,
      'test #secret'
    )
    assert.equal(
      commands.some((command) => command.args.includes('test #secret')),
      false
    )
  } finally {
    rmSync(cwd, { recursive: true, force: true })
  }
})

test('Better Auth setup changes only the settings with a new answer, keeps the auth secret and prints no secret', async () => {
  const cwd = mkdtempSync(join(tmpdir(), 'convexkit-setup-'))
  try {
    const kept = [
      '# my own note',
      'BETTER_AUTH_SECRET="made-up #auth-secret" # never change this',
      'SITE_URL="http://localhost:3000" # my own port',
      'CLOUDFLARE_API_TOKEN=made-up-cloudflare-token',
      'CLOUDFLARE_ACCOUNT_ID=made-up-account',
      'VITE_APP_ENV=preview',
      'VITE_SENTRY_DSN=https://made-up@sentry.example.com/1 # errors',
      'GOOGLE_CLIENT_SECRET=made-up#google-secret # from Google',
      'VITE_GOOGLE_AUTH_ENABLED=true',
      'MY_OWN_KEY="made-up-begin\\nmade-up-end"',
      `MY_OWN_JSON='{"key":"made-up-json"}'`,
      'MY_OWN_LINES="made-up-first',
      'made-up-second"',
      '',
    ].join('\n')
    writeFileSync(
      join(cwd, '.env.local'),
      `CONVEX_DEPLOYMENT=dev:old # team: old\n${kept}GOOGLE_CLIENT_ID=old\n`
    )
    const answers = {
      'Overwrite it': 'y',
      'Convex deployment name': 'dev:new',
      'Convex realtime URL': 'https://new.convex.cloud',
      'Convex site/auth URL': 'https://new.convex.site',
      'App URL': '',
      'Configure Google': 'y',
      'Google client ID': 'new #1',
      'Google client secret': '',
      'Set backend env vars': 'y',
    }
    const { status, output } = await answerSetup(join(repository, 'scripts/setup.mjs'), answers, {
      cwd,
      env: withFakeNpx(cwd),
    })
    assert.equal(status, 0, output)
    const written = readFileSync(join(cwd, '.env.local'), 'utf8')
    assert.ok(written.includes(kept), written)
    assert.deepEqual(parseEnv(written), {
      ...parseEnv(kept),
      CONVEX_DEPLOYMENT: answers['Convex deployment name'],
      VITE_CONVEX_URL: answers['Convex realtime URL'],
      VITE_CONVEX_SITE_URL: answers['Convex site/auth URL'],
      GOOGLE_CLIENT_ID: answers['Google client ID'],
    })
    assert.deepEqual(
      fakeNpxCommands(cwd).map(({ args, input }) => [args.at(-1), input]),
      [
        ['BETTER_AUTH_SECRET', 'made-up #auth-secret'],
        ['SITE_URL', 'http://localhost:3000'],
        ['GOOGLE_CLIENT_ID', 'new #1'],
        ['GOOGLE_CLIENT_SECRET', 'made-up#google-secret'],
      ]
    )
    assert.doesNotMatch(output, /made-up/)
  } finally {
    rmSync(cwd, { recursive: true, force: true })
  }
})

test('Clerk setup overwrites only the settings it asks for and prints none of the others', async () => {
  const cwd = mkdtempSync(join(tmpdir(), 'convexkit-setup-'))
  try {
    const own =
      '# my own note\nCLOUDFLARE_API_TOKEN=made-up-cloudflare-token\nCLOUDFLARE_ACCOUNT_ID=made-up-account\nMY_OWN_KEY="made-up-begin\\nmade-up-end"\nVITE_SENTRY_DSN=https://made-up@sentry.example.com/1\n'
    writeFileSync(
      join(cwd, '.env.local'),
      `CLERK_SECRET_KEY=sk_test_old\n${own}CLERK_SECRET_KEY=sk_test_older\n`
    )
    const answers = {
      'Overwrite it': 'y',
      'Convex deployment': 'dev:made-up',
      'Convex realtime URL': 'https://made-up.convex.cloud',
      'Convex site URL': 'https://made-up.convex.site',
      'Clerk publishable key': 'pk_test_new',
      'Clerk secret key': 'sk_test_new',
      'Clerk JWT issuer domain': 'https://made-up.clerk.accounts.dev',
    }
    const { status, output } = await answerSetup(clerkSetup, answers, { cwd })
    assert.equal(status, 0, output)
    const written = readFileSync(join(cwd, '.env.local'), 'utf8')
    assert.ok(written.includes(own), written)
    assert.deepEqual(parseEnv(written), {
      ...parseEnv(own),
      CONVEX_DEPLOYMENT: answers['Convex deployment'],
      VITE_CONVEX_URL: answers['Convex realtime URL'],
      VITE_CONVEX_SITE_URL: answers['Convex site URL'],
      CLERK_PUBLISHABLE_KEY: answers['Clerk publishable key'],
      CLERK_SECRET_KEY: answers['Clerk secret key'],
      CLERK_JWT_ISSUER_DOMAIN: answers['Clerk JWT issuer domain'],
    })
    assert.doesNotMatch(output, /made-up-(cloudflare|account|begin|end)|sentry|sk_test_(old|new)/)
  } finally {
    rmSync(cwd, { recursive: true, force: true })
  }
})
