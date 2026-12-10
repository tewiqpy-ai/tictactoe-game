import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chromium, devices } from 'playwright'
import { createBoard, legalMoves, outcome, swap } from '../src/engine/board.ts'

const url=process.env.COSMO_TEST_URL || 'http://127.0.0.1:4177/'
const [first]=JSON.parse(readFileSync(new URL('../public/levels.json',import.meta.url),'utf8'))
const browser=await chromium.launch({
  channel:process.env.COSMO_BROWSER_CHANNEL || undefined,
  args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
})
try {
  const context=await browser.newContext({...devices['Pixel 7'],reducedMotion:'reduce'})
  const page=await context.newPage()
  const pageErrors=[]
  page.on('pageerror',error=>pageErrors.push(error.message))
  await page.goto(url)
  await page.getByRole('button',{name:/Играть/}).waitFor()
  await page.evaluate(()=>document.fonts.load('42px "MV Weekend"','Cosmo · Плутон'))
  assert.ok(await page.locator('h1').evaluate(node=>getComputedStyle(node).fontFamily.includes('MV Weekend')))
  await page.waitForFunction(()=>navigator.serviceWorker.controller!==null)
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
  await page.getByRole('button',{name:'Награды',exact:true}).click()
  await page.getByRole('button',{name:'Забрать подарок'}).click()
  await page.getByText('Награда добавлена в инвентарь.',{exact:true}).waitFor()
  await page.getByRole('button',{name:'Забрать подарок'}).click()
  await page.getByText('Награда за сегодня уже получена.',{exact:true}).waitFor()
  await page.getByRole('button',{name:'Закрыть'}).click()
  await page.getByRole('button',{name:/Играть/}).click()
  await page.locator('.phaser-layer canvas').waitFor()
  const pick=async (a,b)=>{
    await page.locator('[data-cell="'+a+'"]').tap()
    await page.locator('[data-cell="'+b+'"]').tap()
  }
  const initial=createBoard(first)
  const [a,b]=legalMoves(initial,first).find(([x,y])=>outcome(swap(initial,first,x,y,false).board,first)==='active')
  let board=swap(initial,first,a,b,false).board
  await pick(a,b)
  await page.waitForFunction(()=>document.querySelector('.move-count strong')?.textContent==='11')
  await context.setOffline(true)
  await page.reload()
  assert.equal(await page.evaluate(async()=>(await document.fonts.load('42px "MV Weekend"','Уровень')).length>0),true)
  await page.getByRole('button',{name:/Продолжить/}).click()
  assert.equal(await page.locator('.move-count strong').textContent(),'11')
  while(outcome(board,first)==='active'){
    const [best]=legalMoves(board,first).map(([x,y])=>({x,y,board:swap(board,first,x,y,false).board}))
      .sort((left,right)=>(right.board.total.score??0)-(left.board.total.score??0))
    await pick(best.x,best.y)
    await page.waitForTimeout(400)
    board=best.board
  }
  await page.getByRole('heading',{name:'Уровень пройден'}).waitFor()
  await page.getByRole('button',{name:'Следующий уровень'}).click()
  await page.getByRole('heading',{name:'Уровень 2'}).waitFor()
  await page.getByRole('button',{name:'Пауза'}).click()
  await page.getByRole('button',{name:'Настройки'}).click()
  await page.getByLabel('Язык',{exact:true}).selectOption('en')
  await page.getByRole('heading',{name:'Settings'}).waitFor()
  assert.equal(await page.evaluate(()=>document.documentElement.lang),'en')
  assert.deepEqual(pageErrors,[])
  console.log('Mobile Chromium passed: PWA offline, daily reward, saved turn, winning path, next level and English settings.')
} finally {
  await browser.close()
}
