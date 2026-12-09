import { openDB } from 'idb'
import type { Board } from '../engine/types.ts'
import type { Entry } from './economy.ts'

export type Run = { id:string; level:number; board:Board; step:number; updated:number; awarded:boolean; earned?:{coins:number;items:number} }
export type Save = { entries:Entry[]; runs:Run[]; active?:string; attempts:Record<number,number>; account?:string }
const instance = typeof indexedDB === 'undefined' ? undefined : openDB('cosmo-match',1,{upgrade(db){ db.createObjectStore('save') }})
export const initialSave = ():Save => ({entries:[],runs:[],attempts:{}})
export async function readSave(key='journey'):Promise<Save> {
  return await (await instance)?.get('save',key) ?? initialSave()
}
export async function writeSave(value:Save) {
  const db=await instance
  if(!db)return
  const transaction=db.transaction('save','readwrite')
  await Promise.all([
    transaction.store.put(value,'journey'),
    transaction.store.put(value,value.account?'player:'+value.account:'guest'),
    transaction.done,
  ])
}
export function mergeRuns(local:Run[], remote:Run[]) {
  const all=new Map<string,Run>()
  for (const run of [...local,...remote]) {
    const previous=all.get(run.id)
    if (!previous || run.step>previous.step || (run.step===previous.step && run.updated>previous.updated)) all.set(run.id,run)
  }
  return [...all.values()].sort((a,b)=>b.updated-a.updated)
}
