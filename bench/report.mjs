// Summarize the December synthetic run. This command has no live mode,
// credential input, project scan, or dependency on an installed client.
import {readFileSync,readdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'

const root=new URL('../docs/synthetic/',import.meta.url)
function load(name) {
  const lines=readFileSync(new URL(name+'.jsonl',root),'utf8').trim().split('\n')
  return lines.map(line=>JSON.parse(line)).filter(row=>row.id)
}
function quantiles(values) {
  const a=[...values].sort((a,b)=>a-b)
  if(!a.length || !a.every(n=>Number.isFinite(n) && n>=0))throw Error('Invalid sample')
  return {median:(a[(a.length-1)>>1]+a[a.length>>1])/2,p95:a[Math.ceil(.95*a.length)-1]}
}
function summarize(rows) {
  function total(k) {
    if(!rows.every(row=>Number.isSafeInteger(row[k]) && row[k]>=0)) throw Error('Incomplete usage')
    return rows.reduce((sum,row)=>sum+row[k],0)
  }
  return {n:rows.length,calls:total('calls'),input:total('input'),output:total('output'),
    errors:rows.filter(r=>r.error || !r.text).length,ms:quantiles(rows.map(r=>r.ms))}
}
function paired(a,b) {
  const index=new Map(a.map(x=>[x.id,x]))
  const rows=b.map(x=>index.get(x.id))
  if(rows.some((x,i)=>!x || x.to!==b[i].to) || new Set(rows).size!==b.length) throw Error('Unmatched sample')
  return {left:summarize(rows),right:summarize(b),
    leftFaster:rows.filter((r,i)=>r.ms<b[i].ms).length,sameText:rows.filter((r,i)=>r.text===b[i].text).length}
}
export function report() {
  const before=[...load('general-before'),...load('speech-before')]
  const after=[...load('general-after'),...load('speech-after')]
  const byModel=model=>after.filter(x=>x.model===model)
  const flash=byModel('deepseek-flash')
  const pro=byModel('deepseek-v4-pro')
  const split=[...load('general-split'),...load('speech-split')]
  const cold=load('flash-fresh'),paced=load('flash-paced')
  const original=load('context'),hints=load('compact')
  const baseline=[...original,...hints].filter(x=>x.arm==='none')
  const compact=hints.filter(x=>x.arm==='compact')
  const all=[...before,...after,...split,...cold,...paced,...original,...hints]
  return {
    archived:summarize(all),
    flashVsPro:paired(flash,pro),
    flashInput:summarize(flash.filter(x=>x.to==='en')),
    flashOutput:summarize(flash.filter(x=>x.to==='zh')),
    flashSpokenInput:summarize(load('speech-after').filter(x=>x.model==='deepseek-flash'&&x.to==='en')),
    batchVsSplit:paired(flash,split),
    coldVsPaced:paired(cold,paced),
    contextByArm:Object.fromEntries(['none','topic','prior'].map(arm=>[arm,summarize(original.filter(x=>x.arm===arm))])),
    noContextVsCompact:paired(baseline,compact)
  }
}
// Calculate the timing of each run on its own. Do not pool builds, display
// policies, or the repeated five prompts as independent observations.
export function terminalSeries(log) {
  const result={},tracks=new Map()
  for (const match of log.matchAll(/^warm five ms ([a-z-]+) (\[.*\])$/gm)) {
    const [,name,data]=match
    const rows=JSON.parse(data)
    if(!Array.isArray(rows) || rows.length!==5 || tracks.has(name) ||
      rows.some(r=>!Number.isInteger(r.calls) || r.calls<0 || !Number.isFinite(r.gateway) ||
        !Number.isFinite(r.target) || r.gateway>r.target ||
        !(r.english===null || Number.isFinite(r.english) && r.english>=0)))
      throw Error('Invalid terminal series')
    tracks.set(name,rows)
  }
  const base=tracks.get('native')
  if(!base) throw Error('No native control')
  for(const [name,rows] of tracks) {
    const gateway=quantiles(rows.map(x=>x.gateway)).median
    const target=quantiles(rows.map(x=>x.target)).median
    const delta=rows.map((x,i)=>x.gateway-base[i].gateway).sort((a,b)=>a-b)[2]
    result[name]={gateway,delta,target,requests:rows.reduce((n,x)=>n+x.calls,0),
      englishVisible:rows.filter(x=>x.english!==null).length,
      beforeTarget:rows.filter(x=>x.english!==null && x.english<x.target).length}
  }
  return result
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  if(process.argv[2]==='--terminal'){
    const dir=new URL('../docs/evidence/',import.meta.url)
    for(const file of readdirSync(dir).filter(f=>/^series-[a-z]+\.txt$/.test(f)).sort()){
      console.log(file)
      console.table(terminalSeries(readFileSync(new URL(file,dir),'utf8')))
    }
  } else console.log(JSON.stringify(report(),null,2))
}
