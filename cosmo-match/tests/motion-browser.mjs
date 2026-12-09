import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chromium, devices } from 'playwright'
import { createBoard, legalMoves, swap } from '../src/engine/board.ts'
import { motionDuration } from '../src/ui/motion.ts'

const [level]=JSON.parse(readFileSync(new URL('../public/levels.json',import.meta.url),'utf8'))
const board=createBoard(level)
const [from,to]=legalMoves(board,level)[0]
const {frames}=swap(board,level,from,to)
const expected=frames.reduce((total,frame)=>total+motionDuration(frame.kind,true),0)
const url=process.env.COSMO_TEST_URL || 'http://127.0.0.1:4177/'
const browser=await chromium.launch({
  channel:process.env.COSMO_BROWSER_CHANNEL || undefined,
  args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
})

try {
  for (const [quality,reducedMotion] of [['medium','no-preference'],['low','no-preference'],['low','reduce']]) {
    const context=await browser.newContext({...devices['Pixel 7'],reducedMotion,serviceWorkers:'block'})
    if (process.env.COSMO_ANDROID_ASSETS==='1') {
      await context.addInitScript(()=>{ window.androidBridge={postMessage() {}} })
    }
    try {
      const page=await context.newPage()
      const errors=[]
      page.on('pageerror',error=>errors.push(error.message))
      await page.goto(url)
      const start=page.getByRole('button',{name:/Играть/})
      await start.waitFor()
      if (quality==='low') {
        await page.getByRole('button',{name:'Настройки',exact:true}).click()
        await page.getByLabel('Графика').selectOption('low')
        await page.getByLabel('Частота кадров').selectOption('30')
        await page.getByRole('button',{name:'Закрыть'}).click()
      }
      await start.click()
      const grid=page.locator('.cell-grid.rendered')
      await grid.waitFor()
      await page.evaluate(()=>{
        const grid=document.querySelector('.cell-grid')
        const canvas=document.querySelector('.phaser-layer canvas')
        const probe=document.createElement('canvas')
        probe.width=64
        probe.height=64
        const ctx=probe.getContext('2d',{willReadFrequently:true})
        const canvasMode=canvas.getContext('2d')!==null
        let started, sample
        window.motionResult=new Promise(resolve=>{
          const watch=new MutationObserver(()=>{
            if(grid.getAttribute('aria-busy')==='true' && started===undefined) {
              started=performance.now()
              if(canvasMode) {
                const hashes=new Set()
                const tick=()=>{
                  ctx.clearRect(0,0,64,64)
                  ctx.drawImage(canvas,0,0,64,64)
                  const pixels=ctx.getImageData(0,0,64,64).data
                  let hash=0
                  for(let i=0;i<pixels.length;i+=13) hash=(hash*31+pixels[i])|0
                  hashes.add(hash)
                  if(performance.now()-started<205) sample=requestAnimationFrame(tick)
                }
                window.swapFrames=hashes
                sample=requestAnimationFrame(tick)
              }
            } else if(grid.getAttribute('aria-busy')==='false' && started!==undefined) {
              watch.disconnect()
              cancelAnimationFrame(sample)
              resolve({elapsed:performance.now()-started,drawnFrames:window.swapFrames?.size})
            }
          })
          watch.observe(grid,{attributes:true,attributeFilter:['aria-busy']})
        })
      })
      await page.locator(`[data-cell="${from}"]`).tap()
      await page.locator(`[data-cell="${to}"]`).tap()
      await page.waitForFunction(()=>document.querySelector('.move-count strong')?.textContent==='11')
      await grid.locator('xpath=self::*[@aria-busy="false"]').waitFor()
      const result=await page.evaluate(()=>window.motionResult)
      console.log(quality,reducedMotion,result)
      if (reducedMotion==='reduce') {
        assert(result.elapsed<expected*.6, 'user reduced-motion preference shortens the sequence')
      } else {
        assert(result.elapsed>=expected-50, 'mobile match allows time to see the swap, clear and drop')
        if (quality==='low') assert(result.drawnFrames>=3, 'Canvas at 30 FPS draws intermediate swap frames')
      }
      assert.deepEqual(errors,[])
    } finally { await context.close() }
  }
} finally { await browser.close() }
