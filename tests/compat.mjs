/**
 * 兼容性闸门核查：用 dsh 的判定逻辑在本机复核本包的 manifest 是否会被插件闸门拦截。
 *
 * 门禁规则（dsh-app-boot/evaluatePluginCompatibility，0.2.1-rc.1 起；0.3.0-rc.2 未改动）：
 *   1. manifest 若声明了 `engines.dsh`，则**最先且只查它**（peerDependencies 随之忽略）；
 *   2. 未声明时才逐项检查 peerDependencies 里名字为 `@deepseek-ai/dsh` 或以
 *      `@deepseek-ai/dsh-` 开头的项；
 *   3. 判定一律用 semver.satisfies(runtime, range, { includePrerelease: true })；
 *   4. 任何一项不满足 ⇒ profile 加载时跳过整个 bundle（0.2.0-rc.x 的旧闸门不查 engines.dsh）。
 *
 * 本包 0.2.0-rc.1.1 曾把 engines.dsh 写成精确版本 `0.2.0-rc.1`：在忽略 engines 的
 * 0.2.0.x 上能加载，到 0.2.1-rc.1 就被闸门拦下；0.2.1-rc.2 上同样会报
 * `is incompatible with dsh 0.2.1-rc.2` 并跳过整个 bundle（rc2 的安装预检也会直接拒绝安装）。
 * 0.2.1-rc.1.1 起 engines.dsh 是 `^0.2.0-rc.1`，覆盖 0.2.1-rc.2 —— 这个测试就是防止再犯。
 *
 * 0.3.0-rc.2 起 engines.dsh 采用 `||` 联合范围，同时保留 0.2.x 支持；
 * 下限取当前运行版本 `^0.3.0-rc.2`，不提前承诺未验证的 0.3 预发布版。
 *
 * 用法：node tests/compat.mjs [runtimeVersion]
 */
import { readFileSync } from 'node:fs'

const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
const runtime = process.argv[2] ?? '0.3.0-rc.2'

// 本机不带 semver 依赖，用最小实现覆盖本包会出现的范围形态
// （`||` 联合、^x.y.z-prerelease、精确版本），语义对齐 includePrerelease: true。
function parseVersion(text) {
  const match = /^(\d+)\.(\d+)\.(\d+)(?:-(.+))?$/.exec(String(text).trim())
  if (match === null) return null
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    pre: match[4] === undefined ? [] : match[4].split('.').map((part) => /^\d+$/.test(part) ? Number(part) : part),
  }
}

function compareVersions(a, b) {
  for (const key of ['major', 'minor', 'patch']) {
    if (a[key] !== b[key]) return a[key] < b[key] ? -1 : 1
  }
  // 没有 prerelease 的版本更高；prerelease 标识符按 semver 逐段比较。
  if (a.pre.length === 0 && b.pre.length === 0) return 0
  if (a.pre.length === 0) return 1
  if (b.pre.length === 0) return -1
  const length = Math.max(a.pre.length, b.pre.length)
  for (let i = 0; i < length; i += 1) {
    if (a.pre[i] === undefined) return -1
    if (b.pre[i] === undefined) return 1
    if (a.pre[i] === b.pre[i]) continue
    if (typeof a.pre[i] === 'number' && typeof b.pre[i] === 'number') return a.pre[i] < b.pre[i] ? -1 : 1
    if (typeof a.pre[i] === 'number') return -1
    if (typeof b.pre[i] === 'number') return 1
    return a.pre[i] < b.pre[i] ? -1 : 1
  }
  return 0
}

function satisfiesClause(version, clause) {
  const target = parseVersion(version)
  const trimmed = clause.trim()
  const caret = trimmed.startsWith('^')
  const lower = parseVersion(trimmed.replace(/^\^/, ''))
  if (target === null || lower === null) return null // 判不了的形态由调用方记为失败
  if (!caret) return compareVersions(target, lower) === 0
  if (compareVersions(target, lower) < 0) return false
  // semver 的 caret 上界（exclusive）：0.x 停在下一个 minor，>=1.0 停在下一个 major。
  const upper = lower.major > 0
    ? { major: lower.major + 1, minor: 0, patch: 0, pre: [0] }
    : lower.minor > 0
      ? { major: 0, minor: lower.minor + 1, patch: 0, pre: [0] }
      : { major: 0, minor: 0, patch: lower.patch + 1, pre: [0] }
  return compareVersions(target, upper) < 0
}

function satisfies(version, range) {
  const results = String(range).split('||').map((clause) => satisfiesClause(version, clause))
  if (results.includes(null)) return null
  return results.some(Boolean)
}

const enginesDsh = manifest.engines?.dsh
const peers = manifest.peerDependencies ?? {}
const gateUsesEngines = typeof enginesDsh === 'string'

console.log(`包版本      ${manifest.version}`)
console.log(`engines.dsh ${enginesDsh}${gateUsesEngines ? '（0.2.1-rc.1 起参与门禁且优先；0.3.0-rc.2 规则相同）' : '（仅元数据，不参与门禁）'}`)
console.log(`运行时      ${runtime}`)
console.log(`受门禁的 peer：${gateUsesEngines ? '（engines.dsh 存在，peer 被忽略）' : Object.entries(peers).filter(([n]) => n.startsWith('@deepseek-ai/dsh')).map(([n, r]) => `${n}@${r}`).join(', ') || '（无）'}`)

let failed = 0
const check = (name, ok, detail = '') => {
  console.log(`${ok ? '  ✓' : '  ✗'} ${name}${ok || detail === '' ? '' : ` — ${detail}`}`)
  if (!ok) failed += 1
}

console.log('\n[闸门判定]')
if (gateUsesEngines) {
  check('engines.dsh 的每个 || 分支都是 ^ 范围而不是精确版本（精确版本会在下一个 rc 被闸门拦下）',
    enginesDsh.split('||').every((clause) => clause.trim().startsWith('^')), enginesDsh)
} else {
  const unmet = Object.entries(peers)
    .filter(([name]) => name === '@deepseek-ai/dsh' || name.startsWith('@deepseek-ai/dsh-'))
    .filter(([, range]) => satisfies(runtime, range) !== true)
  check('所有 @deepseek-ai/dsh* peer 覆盖目标运行时', unmet.length === 0, JSON.stringify(unmet))
}

console.log('\n[范围覆盖新旧运行时]')
for (const candidate of [...new Set(['0.2.0-rc.1', '0.2.0-rc.2', '0.2.1-rc.1', '0.2.1-rc.2', '0.2.2-rc.5', '0.3.0-rc.2', '0.3.0', runtime])]) {
  const ok = satisfies(candidate, enginesDsh)
  check(`engines.dsh ${enginesDsh} 覆盖 ${candidate}`, ok === true, String(ok))
}

// 回归防护：bundle patch 的 `web` 行必须把 config 写全。
// dsh 的 patch 是整段替换而非合并，只写 searchProvider 会抹掉 base 的
// fetchProvider: http；一旦运行时有第二个可用 fetch provider（如 deepseek-fetch-api），
// 所有 web_fetch 都会以 WEB_PROVIDER_AMBIGUOUS 失败。详见 README 的「陷阱 3」。
console.log('\n[bundle patch 完整性]')
const patchText = readFileSync(new URL('../cordis.patch.yml', import.meta.url), 'utf8')
const webRow = patchText.split(/\r?\n(?=- )/).find((block) => /^-\s*id:\s*web\s*$/m.test(block)) ?? ''
check('bundle patch 存在 `- id: web` 行', webRow !== '')
check('该行设置了 searchProvider: bocha', /^\s*searchProvider:\s*bocha\s*$/m.test(webRow), webRow.trim())
check('该行同时重写 fetchProvider: http（整段替换会抹掉 base 的值）',
  /^\s*fetchProvider:\s*http\s*$/m.test(webRow), webRow.trim())

console.log(`\n===== ${failed === 0 ? '全部通过' : `${failed} 项未通过`} =====`)
process.exit(failed === 0 ? 0 : 1)
