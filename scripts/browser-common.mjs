import assert from "node:assert/strict"
import { createServer } from "node:http"
import { createRequire } from "node:module"
import { mkdir, readFile, writeFile } from "node:fs/promises"
import { execFileSync } from "node:child_process"
import { join, resolve } from "node:path"

if (process.env.GITHUB_ACTIONS !== "true" || !process.env.BROWSER_TOOLS) {
  throw new Error("Browser acceptance runs only in GitHub Actions; do not launch it on the author's computer.")
}
const require = createRequire(join(process.env.BROWSER_TOOLS, "package.json"))
const { chromium } = require("playwright")
const serve = require("serve-handler")
export const output = resolve(process.env.BROWSER_OUTPUT || "browser-artifacts")
await mkdir(output, { recursive: true })
export const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
export const save = (name, data) => writeFile(join(output, name), JSON.stringify(data, null, 2) + "\n")

export async function startSite(directory) {
  const server = createServer((req, res) => serve(req, res, { public: resolve(directory), cleanUrls: true }))
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve))
  return {
    origin: `http://127.0.0.1:${server.address().port}`,
    close: () => new Promise((resolve) => { server.closeAllConnections(); server.close(resolve) }),
  }
}

export async function openBrowser(viewport) {
  const server = await chromium.launchServer({ headless: true, args: ["--enable-precise-memory-info"] })
  const browser = await chromium.connect(server.wsEndpoint())
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, colorScheme: "light", locale: "zh-CN", timezoneId: "Asia/Shanghai" })
  const page = await context.newPage()
  page.setDefaultTimeout(12_000)
  page.setDefaultNavigationTimeout(25_000)
  const errors = []
  page.on("pageerror", (error) => errors.push(error.message))
  const cdp = await context.newCDPSession(page)
  await cdp.send("Performance.enable")
  const timer = setTimeout(() => void server.kill(), 240_000)
  timer.unref()
  return {
    browser, context, page, cdp, errors, pid: server.process().pid,
    close: async () => { clearTimeout(timer); await server.close() },
  }
}

export async function ready(page) {
  await page.evaluate(() => Promise.race([document.fonts.ready, new Promise((resolve) => setTimeout(resolve, 12_000))]))
}
export async function screenshot(page, name) {
  await page.screenshot({ path: join(output, name + ".png"), fullPage: false })
}
export async function noPageOverflow(page) {
  const size = await page.evaluate(() => ({ width: innerWidth, scroll: document.documentElement.scrollWidth }))
  assert(size.scroll <= size.width + 2, `Page overflows horizontally: ${JSON.stringify(size)}`)
  return size
}

export async function processMemory(root) {
  const rows = execFileSync("ps", ["-eo", "pid=,ppid="], { encoding: "utf8" }).trim().split("\n").map((row) => row.trim().split(/\s+/).map(Number))
  const pids = new Set([root])
  for (let changed = true; changed;) {
    changed = false
    for (const [pid, parent] of rows) if (pids.has(parent) && !pids.has(pid)) { pids.add(pid); changed = true }
  }
  let pssKiB = 0, privateKiB = 0, readable = 0
  for (const pid of pids) {
    try {
      const data = await readFile(`/proc/${pid}/smaps_rollup`, "utf8")
      const number = (key) => Number(data.match(new RegExp(`^${key}:\\s+(\\d+)`, "m"))?.[1] || 0)
      pssKiB += number("Pss")
      privateKiB += number("Private_Clean") + number("Private_Dirty")
      readable++
    } catch (error) { if (!["ENOENT", "ESRCH"].includes(error.code)) throw error }
  }
  assert(readable > 0, "No Chromium process memory readings")
  return { processCount: readable, pssMiB: pssKiB / 1024, privateMiB: privateKiB / 1024 }
}

export async function sample(instance, label, collect = false) {
  if (collect) await instance.cdp.send("HeapProfiler.collectGarbage")
  const metrics = await instance.cdp.send("Performance.getMetrics")
  const values = Object.fromEntries(metrics.metrics.map(({ name, value }) => [name, value]))
  return { label, afterGC: collect, ...await processMemory(instance.pid), heapMiB: values.JSHeapUsedSize / 2 ** 20,
    dom: await instance.cdp.send("Memory.getDOMCounters"), scriptSeconds: values.ScriptDuration, taskSeconds: values.TaskDuration }
}

export async function idle(instance, milliseconds = 8000) {
  const before = await sample(instance, "idle-start")
  const start = performance.now()
  await pause(milliseconds)
  const elapsed = performance.now() - start
  const after = await sample(instance, "idle-end")
  return { elapsedMs: elapsed, scriptMsPerSecond: (after.scriptSeconds - before.scriptSeconds) * 1_000_000 / elapsed,
    taskMsPerSecond: (after.taskSeconds - before.taskSeconds) * 1_000_000 / elapsed, before, after }
}

// Functional CDN check only; do not enable routing during memory comparisons.
export async function isolateReadingResources(page, origin) {
  const external = [], failed = [], loaded = new Set()
  const coreTypes = new Set(["script", "stylesheet", "font"])
  await page.route("**/*", async (route) => {
    const request = route.request(), url = new URL(request.url())
    if (coreTypes.has(request.resourceType()) && url.origin !== origin &&
        ["http:", "https:"].includes(url.protocol) && url.hostname !== "plausible.io") {
      external.push(request.url())
      await route.abort()
    } else await route.continue()
  })
  page.on("response", (response) => {
    const request = response.request()
    if (!coreTypes.has(request.resourceType()) || !response.url().startsWith(origin + "/")) return
    if (response.status() >= 400) failed.push({ url: response.url(), status: response.status() })
    else loaded.add(new URL(response.url()).pathname)
  })
  return async () => {
    assert.deepEqual(external, [], "Reading depends on an external script, stylesheet or font")
    assert.deepEqual(failed, [], "A same-origin reading resource failed")
    return { external, failed, loaded: [...loaded], fontFaces: await page.evaluate(() =>
      [...document.fonts].filter((font) => font.status === "loaded").map((font) => font.family)) }
  }
}
