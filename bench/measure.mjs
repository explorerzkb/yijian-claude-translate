// Independent synthetic benchmark. Deliberately cannot take prompts, hosts or API keys
// on the command line. Not packaged in the Mod, and never copied into Mousebox.
import {readFileSync} from 'node:fs'
import {setTimeout as pause} from 'node:timers/promises'
import {performance} from 'node:perf_hooks'
import {pathToFileURL} from 'node:url'
import {cases} from './cases.mjs'
import {contexts,transfer} from './contexts.mjs'
import {advance,topicHint,detectTopic,topicInstruction} from '../mod/core/context.mjs'
import {spoken} from './spoken.mjs'
import {translate} from '../mod/core/provider.mjs'
import {privateText,plan} from '../mod/core/document.mjs'

const api='https://api.deepseek.com/chat/completions'
// USD per million tokens, peak and cache miss, 2026-12-28. Recheck before extending.
const costs=new Map([['deepseek-flash',[.30,1.20]],['deepseek-v4-pro',[1.32,3.96]]])
const outputLimit=1024
const usd=(n)=>Number(n.toFixed(6))

export async function measure({key,fetchImpl,cap=.45,ids=[],speech=false,split=false,context=false,hints=false,pace=false,models=[...costs.keys()],log=()=>{}}) {
  if (!key || !Number.isFinite(cap) || cap<=0 || cap>.45 || !models.every(m=>costs.has(m))) throw new Error('invalid setup')
  const casesToRun=(hints?[...contexts,...transfer]:context?contexts:speech?spoken:cases).filter(c=>!ids.length||ids.includes(c.id))
  if (!casesToRun.length || (ids.length && casesToRun.length!==ids.length)) throw new Error('invalid cases')
  const rows=[]
  let reserved=0, estimated=0, halted
  for(const [i,scenario] of casesToRun.entries()) {
    // Alternate order so one model doesn't always get the cold connection.
    const arms=['none','topic','prior']
    const comparison=transfer.includes(scenario)?(i%2?['compact','none']:['none','compact']):['compact']
    const runs=hints?comparison.map(arm=>['deepseek-flash',arm]):context?[0,1,2].map(n=>['deepseek-flash',arms[(n+i)%3]]):
      (i%2?[...models].reverse():models).map(model=>[model])
    for(const [model,arm] of runs) {
      if(halted) break
      if (pace && rows.length) await pause(5200)
      const {id,to,text}=scenario
      const [inputRate,outputRate]=costs.get(model)
      const row={id,model,to,calls:0,input:0,output:0,...(split?{split:true}:{}),...(arm && {arm})}
      const topic=arm==='topic'?detectTopic(scenario.prior):
        arm==='compact'?topicHint(advance(null,scenario.prior)?.id,text):undefined
      if (arm==='topic' && !topic) throw new Error('invalid scenario')
      const config={endpoint:api,model,timeoutMs:20000,...(split?{batchSize:1}:{})}
      const fetcher=async(url,init)=>{
        if(url.href!==api || init.redirect!=='error' || init.method!=='POST') throw new Error('endpoint')
        const payload=JSON.parse(init.body)
        if (payload.model!==model || payload.thinking?.type!=='disabled' || payload.tools || payload.stream) throw new Error('unexpected mode')
        // The full previous sentence experiment belongs only to this synthetic
        // harness. No Mod or local transcript reader exposes this capability.
        if (arm==='prior') {
          payload.messages[0].content+=topicInstruction
          const data=JSON.parse(payload.messages[1].content)
          payload.messages[1].content=JSON.stringify({terms:[],background:scenario.prior,items:data.items})
        }
        const body=JSON.stringify({...payload,max_tokens:outputLimit})
        // Reserve even if the transport fails. UTF-8 byte length is intentionally
        // pessimistic, plus margin for chat framing. No shared account balance reads.
        const upper=((Buffer.byteLength(body)+1024)*inputRate+outputLimit*outputRate)/1e6
        if (reserved+upper>cap) { halted='budget';throw new Error('budget') }
        reserved+=upper
        row.calls++
        const response=await fetchImpl(url,{...init,body})
        row.status=response.status
        if ([401,402,403].includes(response.status)) halted='access'
        if (!response.ok) return response
        const {usage,model:served}=await response.clone().json()
        if (typeof served==='string' && /^deepseek-[\w.-]{1,60}$/.test(served) && !served.includes(key)) row.served=served
        if (Number.isInteger(usage?.prompt_tokens) && Number.isInteger(usage?.completion_tokens)) {
          row.input+=usage.prompt_tokens
          row.output+=usage.completion_tokens
          estimated+=(usage.prompt_tokens*inputRate+usage.completion_tokens*outputRate)/1e6
        } else row.usageMissing=true
        return response
      }
      const t=performance.now()
      try {
        const result=await translate({to,text,config,topic,key,fetcher})
        if (result.text.includes(key) || privateText(result.text)) throw new Error('private')
        row.text=result.text
      } catch(e) {
        row.error=halted || (['timeout','literal','structure','language','negation','approval','retraction','intent','network','private','size','limit','command','auth'].includes(e.message)?e.message:'invalid')
        if(!row.status && row.error==='network') halted='offline'
      }
      row.ms=Math.round(performance.now()-t)
      rows.push(row)
      log(row)
    }
  }
  return {rows,reservedUSD:usd(reserved),peakEstimateUSD:usd(estimated),halted}
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const args=process.argv.slice(2)
  const speech=args.includes('--spoken'),split=args.includes('--split')
  const context=args.includes('--context'),hints=args.includes('--hints')
  const pace=args.includes('--pace')
  const samples=hints?[...contexts,...transfer]:context?contexts:speech?spoken:cases
  if (!args.includes('--live')) {
    const inputs=samples.map(c=>({id:c.id,to:c.to,items:plan(c.text,c.to).slots,check:c.check,...((context||hints) && {prior:c.prior,topic:detectTopic(c.prior)})}))
    console.log(JSON.stringify({offline:true,inputs},null,2))
  } else {
    try {
      if (process.stdin.isTTY || process.env.NODE_DEBUG || process.env.NODE_TLS_REJECT_UNAUTHORIZED==='0' ||
          args.some(a=>!['--live','--flash','--smoke','--spoken','--split','--context','--hints','--pace',...samples.map(c=>c.id)].includes(a))) throw Error()
      const key=readFileSync(0,'utf8').trim()
      if (!/^sk-[A-Za-z0-9_-]{16,128}$/.test(key)) throw Error()
      const smoke=args.includes('--smoke')
      if ([smoke,context,hints,speech].filter(Boolean).length>1 || split && (context||hints||smoke)) throw Error()
      if (pace && (smoke||speech||split||context||hints)) throw Error()
      const flash=args.includes('--flash') || smoke || pace
      const single=args.filter(a=>!a.startsWith('--')).length===1 && !split
      const cap=pace ? .02 : hints ? .085 : context ? .14 : flash ? (smoke||single ? .01 : .08) : .45
      const {rows,...summary}=await measure({key,fetchImpl:fetch,speech,split,context,hints,pace,cap,
        ids:pace?['short','ask','technical','design','response','table']:smoke?['short']:args.filter(a=>!a.startsWith('--')),
        models:flash?['deepseek-flash']:undefined,
        log:row=>console.log(JSON.stringify(row))})
      console.log(JSON.stringify({...summary,total:rows.length,passed:rows.filter(r=>r.text).length}))
      if (summary.halted) process.exitCode=1
    } catch {
      console.error('合成测试未完成。请检查运行参数和隐藏输入。')
      process.exitCode=1
    }
  }
}
