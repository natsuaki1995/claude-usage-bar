import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

// 贴在输入框上沿、居中的一行用量（桌面端 Code 页）：
//   输入 12.3k · 输出 4.1k · 缓存命中 87% · 上下文 31% · 5h额度 23% · 周额度 9%
// 试过的其他位置：$.ui.status（前面强制带插件名）、提示行 PromptHint（离输入框远）、
// AbovePrompt（桌面端会画一块去不掉的底色卡片）。

const line = atom({ plugin: 'usage', key: 'line' } as const, null)

// 累计 token 用量，四类分开记；命中率 = 缓存读取 / 全部输入
type Totals = { input: number; output: number; cacheRead: number; cacheWrite: number }

type Usage = {
  input_tokens: number
  output_tokens: number
  cache_read_input_tokens: number
  cache_creation_input_tokens: number
}

const EMPTY: Totals = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }

// 会话级变量，重载 mod 时在 session.start 里重新取
let sessionKey = ''

const fmt = (n: number) =>
  n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : `${n}`

const hitRate = (t: Totals) => {
  const all = t.input + t.cacheRead + t.cacheWrite
  return all === 0 ? '—' : `${Math.round((t.cacheRead / all) * 100)}%`
}

async function ensureKey($: EngineInterface) {
  if (!sessionKey) sessionKey = `session:${await $.session.id()}`
  return sessionKey
}

async function readTotals($: EngineInterface): Promise<Totals> {
  return ((await $.store.get(await ensureKey($))) as Totals | undefined) ?? EMPTY
}

async function refresh($: EngineInterface) {
  const t = await readTotals($)
  const usage = await $.session.usage()
  const parts = [
    `输入 ${fmt(t.input + t.cacheRead + t.cacheWrite)}`,
    `输出 ${fmt(t.output)}`,
    `缓存命中 ${hitRate(t)}`,
  ]
  if (usage.context.percent !== undefined) parts.push(`上下文 ${usage.context.percent}%`)
  const fiveHour = usage.rateLimits.find(r => r.kind === 'five_hour')
  if (fiveHour) parts.push(`5h额度 ${fiveHour.percentUsed}%`)
  const week = usage.rateLimits.find(r => r.kind === 'seven_day')
  if (week) parts.push(`周额度 ${week.percentUsed}%`)
  const text = parts.join(' · ')
  await update($, line, () => text)
}

async function add($: EngineInterface, u: Usage | undefined) {
  if (u) {
    const t = await readTotals($)
    await $.store.set(await ensureKey($), {
      input: t.input + u.input_tokens,
      output: t.output + u.output_tokens,
      cacheRead: t.cacheRead + u.cache_read_input_tokens,
      cacheWrite: t.cacheWrite + u.cache_creation_input_tokens,
    })
  }
  await refresh($)
}

// 子代理并行时几次请求可能同时结束，读-改-写 $.store 要排队，否则互相覆盖
let queue: Promise<void> = Promise.resolve()
function record($: EngineInterface, u: Usage | undefined) {
  queue = queue
    .then(() => add($, u))
    .catch(err => $.ui.log(`usage 统计失败：${String(err)}`, { to: 'debug' }))
  return queue
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const started = await next(e)
    sessionKey = `session:${await $.session.id()}`
    $.ui.status(undefined) // 清掉旧版本留在输入框下方的那行
    void record($, undefined)
    return started
  })

  // 每次模型请求（主循环和子代理都算）收到完整响应就记账，只读不改
  on('turn.step', async function* ($, e, next) {
    const response = yield* next(e)
    await record($, response.usage ?? undefined)
    return response
  })

  // 输入框旁边的格子（BesidePrompt）：格子宽 0 不占地方，里面放一个悬浮框，
  // 贴在输入框正上方、横跨对话区并居中，没有底色，看起来跟输入框连在一起。
  // 格子在输入框右沿。桌面端给的可悬浮区域是对话区两侧各内缩约 4 格，
  // floatColumns 是它的宽度，maxColumns 是输入框右沿到它右沿的距离：
  //  - 窗口宽（maxColumns > 0）：右边推出 maxColumns，悬浮框正好盖住整个区域，
  //    再补半格，抵消两个数取整时丢的零头（实测平均偏左约半格）
  //  - 窗口窄（maxColumns = 0）：输入框反而伸出区域右沿约 1.6 格，
  //    悬浮框贴着输入框右沿会整体偏右，往左收回这么多
  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    const text = await read($, line)
    if (!text) return next(e)
    const { Box, Text } = $.ui.resolve(e)
    const { floatColumns, maxColumns } = e.props
    const right = maxColumns > 0 ? -(maxColumns + 0.5) : 1.6
    return (
      <Box width={0}>
        <Box position="absolute" anchor="above" bottom={0} right={right} width={floatColumns} justifyContent="center">
          <Text dimColor wrap="truncate-end">{text}</Text>
        </Box>
      </Box>
    )
  })

  // 一轮结束时再刷新一次上下文和额度
  on('turn.complete', async ($, e, next) => {
    const done = await next(e)
    await record($, undefined)
    return done
  })
}

