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
const isDev = process.env.NODE_ENV === 'development'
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

export const saveScreenshot = async (url: string, { path, width, height, thumbPath, size = 0, quality = 0, prevent, ua, devices, scale, wait, allowTextFontOverhang = false }: any) => { // [TINIX]
  return new Promise(async (resolve: Function, reject: Function) => {
    let isPageLoad = false
    let browser: any = null
    // 格式化浏览器宽高
    width = Number(width).toFixed(0)
    height = Number(height).toFixed(0)
    if (Number(width) < 1 || Number(height) < 1 || Number(width) > maximum || Number(height) > maximum || Number(width) * Number(height) > maxPXs) {
      reject(new Error('Kích thước xuất vượt giới hạn 12000 px mỗi cạnh hoặc 100 triệu pixel'))
      return
    }

    const puppeteerArgs = {
      // [TINIX] trước đây dùng dấu gạch ngang dài (–) nên Chrome mới coi tham số là địa chỉ web ('Multiple targets are not supported in headless mode'); dùng '--' chuẩn
      old: ['--no-first-run', '--no-sandbox', '--disable-setuid-sandbox', `--window-size=${width},${height}`, '--disable-gpu', '--disable-dev-shm-usage'],
      new: [ '--no-first-run', '--no-sandbox', '--disable-setuid-sandbox', `--window-size=${width},${height}` ]
    }
    // 启动浏览器
    try {
      browser = await puppeteer.launch({
        headless: true, // !isDev,
        executablePath,
        acceptInsecureCerts: true, // [TINIX] Puppeteer mới: thay cho ignoreHTTPSErrors
        args: puppeteerArgs.old, // 如puppeteer版本v20+报错请尝试使用新参数
        defaultViewport: null,
      })
    } catch (error) {
      console.log('Puppeteer Error: ', error, '窗口大小：', width, height);
    }
    if (!browser) {
      reject()
      return false
    }
    const regulators = setTimeout(() => {
      browser && browser.close()
      browser = null
      console.log('超时强制释放浏览器')
      reject(new Error('Chụp ảnh quá thời gian, trang chưa render xong'))
    }, exportTimeoutSec(width, height) * 1000) // [TINIX] tỉ lệ theo số điểm ảnh (tối thiểu 60 giây)

    // 打开页面
    const page = await browser.newPage()
    // 设置浏览器视窗
    function limiter(w: number, h: number) {
      return w*h < maxPXs ? 1 : +(1/(w*h) * maxPXs).toFixed(2)
    }
    await page.setViewport({
      width: Number(width) > maximum ? maximum : Number(width),
      height: Number(height) > maximum ? maximum : Number(height),
      deviceScaleFactor: !isNaN(scale) ? (+scale > 4 ? 4 : +scale) : limiter(Number(width), Number(height)),
    })
    ua && page.setUserAgent(ua)
    if (devices) {
      devices = puppeteer.devices[devices]
      devices && (await page.emulate(devices))
    }
    // 自动模式下页面加载完毕立即截图
    if (!prevent) {
      page.on('load', async () => {
        await autoScroll()
        await sleep(wait)
        // await waitTillHTMLRendered(page)
        await page.screenshot({ path, fullPage: true })
        // 关闭浏览器
        await browser.close()
        browser = null
        await compress()
        clearTimeout(regulators)
        resolve()
      })
    }
    // 主动模式下注入全局方法
    await page.exposeFunction('loadFinishToInject', async (result: any) => {
      if(result && result.error){clearTimeout(regulators);browserClose();reject(Object.assign(new Error(result.error), {issues:result.issues}));return}
      if((String(url).includes('exportJob=') || new URL(url).searchParams.get('hq')==='1') && new URL(url).searchParams.get('relaxed')!=='1') { // [TINIX] relaxed=1: xuất ảnh thường, không chặn khi chữ tràn/ảnh lỗi
        try {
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
            clearTimeout(regulators)
            browserClose()
            reject(Object.assign(new Error(problems.map(problem => problem.message).join(' · ')), {
              issues: problems.filter(problem => problem.code),
            }))
            return
          }
        } catch(error) {clearTimeout(regulators);browserClose();reject(error);return}
      }
      // console.log('-> 开始截图')
      // await page.evaluate(() => document.body.style.background = 'transparent');
      await page.screenshot({ path, omitBackground: true })
      // 关闭浏览器
      browserClose()
      await compress()
      // console.log('浏览器已释放');
      clearTimeout(regulators)
      resolve()
    })

    // 地址栏输入网页地址
    await page.goto(url, { waitUntil: 'domcontentloaded' })
    isPageLoad = true

    // 压缩图片
    async function compress() {
      if (!thumbPath) return
      try {
        await sharp(path)
          .resize(+size || 300)
          .jpeg({ quality: +quality || 70 })
          .toFile(thumbPath)
      } catch (err) {
        console.log(err)
        throw err
      }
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

    // 异步关闭：Error: Navigation failed because browser has disconnected!
    async function browserClose() {
      if (isPageLoad) {
        await browser.close()
        browser = null
      } else {
        browser = null
      }
    }
  })
}

export default { saveScreenshot }
