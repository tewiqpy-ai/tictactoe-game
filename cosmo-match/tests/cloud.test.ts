import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'

test('Postgres validates UTC proof, deduplicates visits and isolates player snapshots',async()=>{
  const db=new PGlite({extensions:{pgcrypto}})
  try {
    await db.exec("create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;")
    await db.exec(readFileSync(new URL('../supabase/migrations/001_cosmo.sql',import.meta.url),'utf8'))
    const a='11111111-1111-4111-8111-111111111111', b='22222222-2222-4222-8222-222222222222'
    await db.query('insert into auth.users values($1),($2)',[a,b])
    await db.exec('set role anon')
    const {rows:[{data:clock}]}=await db.query<{data:{day:number;proof:string}}>('select public.cosmo_clock() as data')
    await assert.rejects(db.query("select public.cosmo_exchange('[]','[]')"))
    await db.exec('reset role; set role authenticated')
    await db.query("select set_config('request.jwt.claim.sub',$1,false)",[a])
    const visit={kind:'visit',id:'visit:'+clock.day,day:clock.day,trustedDay:clock.day,proof:clock.proof}
    const forged={...visit,id:'visit:'+(clock.day-1),day:clock.day-1,trustedDay:clock.day-1}
    const run={id:'33333333-3333-4333-8333-333333333333',level:1,step:4,updated:10,board:{moves:9}}
    type Response={events:{id:string;seq:number}[];snapshots:{step:number}[];rejected:string[]}
    const sync=async(events:object[],runs:object[],after=0)=>(await db.query<{data:Response}>('select public.cosmo_exchange($1,$2,$3) as data',[JSON.stringify(events),JSON.stringify(runs),after])).rows[0].data
    const initial=await sync([visit,forged],[run])
    assert.equal(initial.events.length,1)
    assert.equal(initial.events[0].id,visit.id)
    assert.deepEqual(initial.rejected,[forged.id])
    const repeated=await sync([visit],[{...run,step:3,updated:99}],initial.events[0].seq)
    assert.equal(repeated.events.length,0)
    assert.equal(repeated.snapshots[0].step,4)
    await db.query("select set_config('request.jwt.claim.sub',$1,false)",[b])
    const other=await sync([],[])
    assert.deepEqual(other.events,[])
    assert.deepEqual(other.snapshots,[])
  }finally{await db.close()}
})
