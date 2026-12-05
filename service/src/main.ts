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
 * @Date: 2022-02-01 13:41:59
 * @Description:
 * @LastEditors: ShawnPhang <https://m.palxp.cn>
 * @LastEditTime: 2026-08-31 01:20:06
 */

// [TINIX] must stay the first import — loads service/.env before configs are read
import { listenHost } from './tinix/env'
import './tinix/process-guard' // [TINIX] don't crash on a timed-out export
import express from 'express'
import bodyParser from 'body-parser'
import fs from 'fs'
import path from 'path' // [TINIX]
import router from './control/router'
import tinixAiRouter from './tinix/ai/routes' // [TINIX]
import tinixPhotosRouter from './tinix/photos/routes' // [TINIX]
import canvasSizesRouter from './tinix/canvasSizes'
import { setUploadContentType } from './utils/content-type' // [TINIX] gồm cả font/webp (trước đây trả application/json)
import cutoutRouter from './tinix/cutout'
import photoFacesRouter from './tinix/photoFaces' // [TINIX] local photo crop suggestions
import collagePrintRouter from './tinix/collagePrint'
import approvedPrintsRouter from './tinix/approvedPrints'
import collageOrdersRouter from './tinix/collageOrders'
import collageTemplatesRouter from './tinix/collageTemplates'
import localDesignRouter from './tinix/localDesign' // [TINIX]
import libraryRouter from './tinix/library' // [TINIX] thư viện thành phần/chất liệu: sửa, lưu đè, xóa
import { filePath, servicePort } from './configs'
import handleTimeout from './utils/timeout'
import { initDB } from './db'
import { restoreSeed } from './db/seed'
import { watchFramePhotoBuild } from './tinix/qa/frame-photo-build' // [TINIX]

const port = process.env.PORT || servicePort
const app = express()

// 创建目录
const createFolder = (folder: string) => {
  try {
    fs.accessSync(folder)
  } catch (e) {
    fs.mkdirSync(folder)
  }
}
createFolder(filePath)
restoreSeed()
initDB()

app.all('*', (req: any, res: any, next: any) => {
  res.header('Access-Control-Allow-Origin', '*')
  res.header('Access-Control-Allow-Headers', 'X-Access-Token,Content-Type,Authorization,Content-Length,Content-Size')
  res.header('Access-Control-Allow-Methods', '*')
  res.header('Content-Type', 'application/json;charset=utf-8')
  next()
})

app.use('/static', setUploadContentType, express.static(process.cwd() + `/static/`))
if (process.env.NODE_ENV === 'development') {
}

app.use(handleTimeout)

app.use((req: any, res: any, next: any) => {
  console.log(req.path)
  next()
})

app.use(bodyParser.urlencoded({ limit: '100mb', extended: true, parameterLimit: 100000 }))
app.use(bodyParser.json({ limit: '100mb' }))
app.use(router)
app.use(tinixAiRouter) // [TINIX] /api/tinix/ai/*
app.use(tinixPhotosRouter) // [TINIX] /api/tinix/photos/*
app.use(canvasSizesRouter)
app.use(cutoutRouter)
app.use(photoFacesRouter) // [TINIX]
app.use(collagePrintRouter)
app.use(approvedPrintsRouter)
app.use(collageOrdersRouter)
app.use(collageTemplatesRouter)
app.use(localDesignRouter) // [TINIX] /api/tinix/local-asset(s)
app.use(libraryRouter) // [TINIX] /api/tinix/library/*

// [TINIX] Chế độ production một cổng (npm run tinix:prod): service tự phục vụ bản build của frontend (../dist) + SPA fallback.
// Đặt SAU các router nên mọi route API vẫn được ưu tiên.
let servedIndex: string | undefined // [TINIX]
if (process.argv.includes('--serve-dist') || process.env.TINIX_SERVE_DIST === '1') {
  const dist = path.resolve(process.cwd(), '..', 'dist')
  const index = path.join(dist, 'index.html')
  if (fs.existsSync(index)) {
    // middleware gốc gắn Content-Type: application/json cho mọi phản hồi → gỡ để static/sendFile tự đặt đúng loại (JS module cần MIME JavaScript)
    const clearType = (req: any, res: any, next: any) => {
      res.removeHeader('Content-Type')
      next()
    }
    app.use(clearType, express.static(dist))
    app.get('*', clearType, (req: any, res: any, next: any) => {
      if (/^\/(api|static|design)\//.test(req.path)) return next()
      res.sendFile(index)
    })
    servedIndex = index
    console.log('[tinix] phục vụ frontend từ', dist)
  } else {
    console.warn('[tinix] TINIX_SERVE_DIST=1 nhưng chưa có dist/index.html — chạy: npm run tinix:prod -- --build')
  }
}

// [TINIX] bind to localhost only (override with HOST in service/.env)
const server = app.listen(Number(port), listenHost, () => {
  console.log(`Screenshot Server start on http://${listenHost}:${port}`)
  if (Number(port) === 7001 && servedIndex) { // [TINIX] Automatic post-deploy QA on the local app.
    const stopQa = watchFramePhotoBuild(servedIndex)
    server.once('close', stopQa)
    process.once('exit', stopQa)
  }
})
