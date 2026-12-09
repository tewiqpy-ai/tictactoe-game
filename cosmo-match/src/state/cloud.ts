import { createClient } from '@supabase/supabase-js'
import type { Entry } from './economy.ts'
import type { Run } from './save.ts'

const env=import.meta.env
export const configured=Boolean(env.VITE_SUPABASE_URL && env.VITE_SUPABASE_ANON_KEY)
export const client=configured ? createClient(env.VITE_SUPABASE_URL,env.VITE_SUPABASE_ANON_KEY,{
  auth:{ persistSession:true,autoRefreshToken:true,detectSessionInUrl:true }
}) : undefined

export async function clock() {
  if (!client) {
    if (!navigator.onLine || location.hostname === 'localhost' && location.protocol === 'https:') throw new Error('Online clock unavailable')
    const response=await fetch(location.href,{method:'HEAD',cache:'no-store'})
    const stamp=response.headers.get('date')
    if (!response.ok || !stamp || !Number.isFinite(Date.parse(stamp))) throw new Error('Online clock unavailable')
    return { day:Math.floor(Date.parse(stamp)/86400000), proof:undefined }
  }
  const {data,error}=await client.rpc('cosmo_clock')
  if (error || !data) throw error ?? new Error('Clock unavailable')
  return data as {day:number;proof:string}
}
export async function exchange(entries:Entry[],runs:Run[],after:number) {
  if (!client) throw new Error('Cloud is unavailable')
  const {data,error}=await client.rpc('cosmo_exchange',{events:entries.filter(e=>!e.seq),snapshots:runs,after_seq:after})
  if (error || !data) throw error ?? new Error('Sync failed')
  return data as {events:Entry[];snapshots:Run[];rejected:string[]}
}
