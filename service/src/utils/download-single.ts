/*
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * Copyright (C) 2026 palxiao https://xpai.design
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */
/*
 * @Author: ShawnPhang
 * @Date: 2021-09-30 14:47:22
 * @Description: 下载图片（单浏览器版，适用于低配置服务器）
 * @LastEditors: ShawnPhang <https://m.palxp.cn>
 * @LastEditTime: 2026-08-31 21:39:37
 */
const puppeteer = require('puppeteer')
const sharp = require('sharp')
const { executablePath } = require('../configs.ts')
import { MAX_EXPORT_SIDE, MAX_EXPORT_PIXELS, exportTimeoutSec } from './export-limits'
// 4K规格，总计约830万像素 3840 * 2160 2K规格，总计约830万像素 2048 * 1080
// const maxPXs = 8294400 
const maxPXs = MAX_EXPORT_PIXELS // exported canvas keeps its original pixels up to the supported limit
const maximum = MAX_EXPORT_SIDE // [TINIX] was 5000 → 10000 → 12000: trang PSD 8268×11220 bị cắt mất ~11% phía dưới ở mức 10000 (larger is clipped)

// [TINIX] Reuse Chrome for trim scans and region previews, with a fresh page per render.
let trimBrowser: Promise<any> | undefined
let trimIdleTimer: ReturnType<typeof setTimeout> | undefined
let activeTrimRenders = 0

function openTrimBrowser() {
  if (!trimBrowser) {
    const launching = puppeteer.launch({
      headless: true,
      executablePath,
      acceptInsecureCerts: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
    })
    trimBrowser = launching
    launching.then((browser: any) => {
      browser.once('disconnected', () => {
        if (trimBrowser === launching) trimBrowser = undefined
      })
    }, () => {
      if (trimBrowser === launching) trimBrowser = undefined
    })
  }
  return trimBrowser
}

export type RenderRegion = { x: number; y: number; width: number; height: number }

export async function capturePagePixels(url: string, { width, height, region, signal }: {
  width: number; height: number; region?: RenderRegion; signal?: AbortSignal
}): Promise<Buffer> {
  // [TINIX] Cancel a superseded crop preview without closing the shared browser.
  const checkCanceled = () => { if (signal && signal.aborted) throw new Error('Preview canceled') }
  checkCanceled()
  if (trimIdleTimer) clearTimeout(trimIdleTimer)
  activeTrimRenders++
  let page: any
  let timeout: ReturnType<typeof setTimeout> | undefined
  let cancel: (() => void) | undefined
  try {
    const browser = await openTrimBrowser()
    checkCanceled()
    page = await browser.newPage()
    checkCanceled()
    cancel = () => { void page.close().catch(() => undefined) }
    if (signal) signal.addEventListener('abort', cancel, { once: true })
    await page.setViewport({ width, height, deviceScaleFactor: 1 })
    const ready = new Promise<void>((resolve, reject) => {
      timeout = setTimeout(() => reject(new Error('Pixel render timed out')), exportTimeoutSec(width, height) * 1000)
      page.once('close', () => reject(new Error('Pixel render page closed')))
      page.exposeFunction('loadFinishToInject', (result: any) => {
        if (result && result.error) reject(new Error(result.error))
        else resolve()
      }).then(() => page.goto(url, { waitUntil: 'domcontentloaded' })).catch(reject)
    })
    await ready
    // [TINIX] Keep the original viewport so backgrounds and layer transforms retain page coordinates.
    return Buffer.from(await page.screenshot({
      type: 'png', omitBackground: true,
      ...(region && { clip: region, captureBeyondViewport: false }),
    }))
  } finally {
    if (signal && cancel) signal.removeEventListener('abort', cancel)
    if (timeout) clearTimeout(timeout)
    if (page) await page.close().catch(() => undefined)
    activeTrimRenders--
    releaseIdleTrimBrowser()
  }
}

function releaseIdleTrimBrowser() {
  if (activeTrimRenders || !trimBrowser) return
  if (trimIdleTimer) clearTimeout(trimIdleTimer)
  trimIdleTimer = setTimeout(() => {
    const idle = trimBrowser
    trimBrowser = undefined
    if (idle) idle.then(browser => browser.close()).catch(() => undefined)
  }, 60_000)
  trimIdleTimer.unref()
}

export async function warmTrimBrowser() {
  if (trimIdleTimer) clearTimeout(trimIdleTimer)
  try {
    await openTrimBrowser()
  } finally {
    releaseIdleTrimBrowser()
  }
}

async function validateScreenshot(page: any, url: string, allowTextFontOverhang: boolean) {
  const params = new URL(url).searchParams
  if (params.get('relaxed') === '1' || (!params.has('exportJob') && params.get('hq') !== '1')) return

  type RenderIssues = Array<{ message: string; code?: string; layerId?: string; overflowX?: number; overflowY?: number }>
  const problems: RenderIssues = await page.evaluate((allowFontOverhang: boolean) => {
    const errors: RenderIssues = []
    for (const image of Array.from(document.querySelectorAll<HTMLImageElement>('#page-design img'))) {
      if (image.getClientRects().length && (!image.complete || !image.naturalWidth)) errors.push({ message: 'Ảnh không tải được' })
    }
    // [TINIX] Material text may contain authored line breaks. Subtract only
    // the font overhang when there are no extra wrapped lines. The actual
    // line boxes must still fit the authored height.
    for (const text of Array.from(document.querySelectorAll<HTMLElement>('#page-design .w-text'))) {
      if (!text.getClientRects().length) continue
      const flow = text.querySelector<HTMLElement>(':scope > .edit-text:not(.effect-text)')
      const style = getComputedStyle(text)
      // [TINIX] Preserve the production allowance for plain text with tight leading.
      const tightLeading = flow && !text.querySelector('.effect-text') &&
        style.writingMode === 'horizontal-tb' && parseFloat(style.lineHeight) < parseFloat(style.fontSize)
      let extentY = tightLeading && flow ? flow.offsetHeight : text.scrollHeight
      if (allowFontOverhang && flow && style.writingMode === 'horizontal-tb' && style.overflowY === 'visible') {
        const authoredLines = flow.innerText.replace(/\n$/, '').split('\n').length
        const authoredHeight = authoredLines * parseFloat(style.lineHeight)
        if (flow.offsetHeight <= authoredHeight + 1) {
          extentY = Math.max(flow.offsetTop + flow.offsetHeight, extentY - Math.ceil(parseFloat(style.fontSize) / 4))
        }
      }
      const overflowX = Math.max(0, text.scrollWidth - text.clientWidth)
      const overflowY = Math.max(0, extentY - text.clientHeight)
      if (overflowX > 3 || overflowY > 3) {
        const axes = [overflowX > 3 ? 'ngang ' + overflowX + ' px' : '', overflowY > 3 ? 'dọc ' + overflowY + ' px' : ''].filter(Boolean)
        errors.push({
          code: 'TEXT_OVERFLOW', layerId: text.id, overflowX, overflowY,
          message: 'Chữ tràn khung ở lớp ' + text.id + ' (' + axes.join(', ') + ').',
        })
      }
    }
    return errors
  }, allowTextFontOverhang)
  if (problems.length) {
    throw Object.assign(new Error(problems.map(problem => problem.message).join(' · ')), {
      issues: problems.filter(problem => problem.code),
    })
  }
}

// [TINIX] A snapshot owns its tab. A bundle can supply a browser that outlives the tab.
export const saveScreenshot = async (url: string, {
  path, width, height, thumbPath, size = 0, quality = 0, prevent, ua, devices, scale, wait,
  allowTextFontOverhang = false, openBrowser, signal,
}: any) => {
  width = Math.round(Number(width))
  height = Math.round(Number(height))
  if (!Number.isFinite(width) || !Number.isFinite(height) ||
      width < 1 || height < 1 || width > maximum || height > maximum || width * height > maxPXs) {
    throw new Error('Kích thước xuất vượt giới hạn 12000 px mỗi cạnh hoặc 100 triệu pixel')
  }

  const launch = () => puppeteer.launch({
    headless: true, executablePath, acceptInsecureCerts: true, defaultViewport: null,
    args: ['--no-first-run', '--no-sandbox', '--disable-setuid-sandbox', `--window-size=${width},${height}`, '--disable-gpu', '--disable-dev-shm-usage'],
  })
  signal?.throwIfAborted()
  const browser = await (openBrowser ? openBrowser(launch) : launch())
  let page: any
  let timeout: ReturnType<typeof setTimeout> | undefined
  let cancel: (() => void) | undefined
  try {
    signal?.throwIfAborted()
    page = await browser.newPage()
    signal?.throwIfAborted()
    const deadline = new Promise<never>((_resolve, reject) => {
      cancel = () => reject(new Error('Bộ xuất đã hủy.'))
      signal?.addEventListener('abort', cancel, { once: true })
      timeout = setTimeout(() => reject(new Error('Chụp ảnh quá thời gian, trang chưa render xong')), exportTimeoutSec(width, height) * 1000)
    })
    await Promise.race([deadline, capture()])
  } finally {
    if (timeout) clearTimeout(timeout)
    if (cancel) signal?.removeEventListener('abort', cancel)
    if (openBrowser) {
      if (page && !page.isClosed()) await page.close().catch(() => undefined)
    } else {
      await browser.close().catch(() => undefined)
    }
  }
  if (thumbPath) await sharp(path).resize(+size || 300).jpeg({ quality: +quality || 70 }).toFile(thumbPath)

  async function capture() {
    await page.setViewport({
      width, height,
      deviceScaleFactor: !isNaN(scale) ? Math.min(+scale, 4) : 1,
    })
    if (ua) await page.setUserAgent(ua)
    if (devices && puppeteer.devices[devices]) await page.emulate(puppeteer.devices[devices])

    if (!prevent) {
      await page.goto(url, { waitUntil: 'load' })
      await autoScroll()
      await sleep(wait)
      await page.screenshot({ path, fullPage: true })
      return
    }
    await new Promise<void>((resolve, reject) => {
      page.once('close', () => reject(new Error('Trang render đã đóng.')))
      page.exposeFunction('loadFinishToInject', (result: any) => {
        if (result?.error) reject(Object.assign(new Error(result.error), { issues: result.issues }))
        else resolve()
      }).then(() => page.goto(url, { waitUntil: 'domcontentloaded' })).catch(reject)
    })
    await validateScreenshot(page, url, allowTextFontOverhang)
    await page.screenshot({ path, omitBackground: true })
  }
    async function autoScroll() {
      await page.evaluate(async () => {
        await new Promise((resolve: any, reject: any) => {
          try {
            const maxScroll = Number.MAX_SAFE_INTEGER
            let lastScroll = 0
            const interval = setInterval(() => {
              window.scrollBy(0, 100)
              const scrollTop = document.documentElement.scrollTop || window.scrollY
              if (scrollTop === maxScroll || scrollTop === lastScroll) {
                clearInterval(interval)
                resolve()
              } else {
                lastScroll = scrollTop
              }
            }, 100)
          } catch (err) {
            console.log(err)
            reject(err)
          }
        })
      })
    }

    function sleep(timeout: number = 1) {
      return new Promise((resolve: any) => {
        setTimeout(() => {
          resolve()
        }, timeout)
      })
    }

}

export default { saveScreenshot }
