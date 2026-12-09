import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve, relative } from 'node:path'
import { defineConfig, type Plugin } from 'vite'

function offline():Plugin {
  let out:string
  return {
    name:'cosmo-offline',
    apply:'build',
    configResolved(config) { out=resolve(config.root,config.build.outDir) },
    closeBundle() {
      const walk=(folder:string):string[]=>readdirSync(folder,{withFileTypes:true}).flatMap(item=>{
        const path=resolve(folder,item.name)
        return item.isDirectory()?walk(path):[path]
      })
      const paths=walk(out).filter(path=>path!==resolve(out,'sw.js')).sort()
      const hash=createHash('sha256')
      const files=paths.map(path=>{
        const key=relative(out,path).replaceAll('\\','/')
        hash.update(key).update(readFileSync(path))
        return key
      })
      const template=readFileSync(new URL('./scripts/worker.js',import.meta.url),'utf8')
      const version=hash.update(template).digest('hex').slice(0,20)
      writeFileSync(resolve(out,'sw.js'),template.replace('__FILES__',JSON.stringify(files)).replace('__VERSION__',JSON.stringify(version)))
    },
  }
}

export default defineConfig({
  base:'./',
  plugins:[offline()],
  server:{host:'127.0.0.1',port:5177},
  preview:{host:'127.0.0.1',port:4177},
})
