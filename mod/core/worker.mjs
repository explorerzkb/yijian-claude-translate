import fs from 'node:fs'
import {createInterface} from 'node:readline'
import path from 'node:path'
import {createHash,randomUUID} from 'node:crypto'
import {labelFor,topicHint} from './context.mjs'
import {translate,endpoint} from './provider.mjs'
import {fail,privateText} from './document.mjs'

const profile = path.resolve(import.meta.dirname,'../..')
process.umask(0o077)
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex')
function owned(st) {return !(st.mode & 0o077) && st.uid===process.getuid()}
function load(name) {
  const file = path.join(profile,name)
  const st = fs.lstatSync(file)
  if (!st.isFile() || !owned(st) || st.size>1024*1024) fail('permissions')
  return fs.readFileSync(file,{encoding:'utf8',flag:fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW}).trim()
}
function settings() {
  const cfg=JSON.parse(load('config.json'))
  endpoint(cfg)
  if (['jsonMode','saveEcho'].some(k=>k in cfg && typeof cfg[k]!=='boolean') ||
      ('batchSize' in cfg && (!Number.isSafeInteger(cfg.batchSize) || cfg.batchSize<1 || cfg.batchSize>100000)) ||
      ('timeoutMs' in cfg && (!Number.isFinite(cfg.timeoutMs) || cfg.timeoutMs<=0)) ||
      ('contextMode' in cfg && !['none','topic'].includes(cfg.contextMode)) ||
      ('cacheHours' in cfg && (!Number.isFinite(cfg.cacheHours) || cfg.cacheHours<0 || cfg.cacheHours>720)) ||
      ('glossary' in cfg && (!cfg.glossary || typeof cfg.glossary!=='object' || Array.isArray(cfg.glossary))))
    fail('config')
  return cfg
}
function cacheFor(parts,hours) {
  if (!hours) return
  const dir = path.join(profile,'cache')
  const key=hash(parts)
  const file = path.join(dir,key+'.json')
  const cutoff = Date.now()-hours*3600000
  function validDir(){
    const st=fs.lstatSync(dir)
    return st.isDirectory() && owned(st)
  }
  return {
    get() {
      try {
        if (!validDir()) return
        const st=fs.lstatSync(file)
        if (!st.isFile() || !owned(st) || st.size>4*1024*1024) return
        if (st.mtimeMs < cutoff) {fs.unlinkSync(file);return}
        const entry=JSON.parse(fs.readFileSync(file,{encoding:'utf8',flag:fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW}))
        // Catch accidental cross-row swaps and valid JSON with damaged text.
        // This checksum offers no protection from a malicious local writer.
        if (entry?.check===hash([key,entry?.data])) return entry.data
      } catch {}
    },
    set(data) {
      try {
        fs.mkdirSync(dir,{recursive:true,mode:0o700})
        if (!validDir()) return
        const tmp = file+'.'+randomUUID()
        fs.writeFileSync(tmp,JSON.stringify({check:hash([key,data]),data}),{flag:'wx'})
        fs.renameSync(tmp,file)
        if (Math.random() < 0.05) {
          const files = fs.readdirSync(dir).filter(f=>/^[0-9a-f]{64}\.json$/.test(f))
            .map(f=>({file:path.join(dir,f),st:fs.lstatSync(path.join(dir,f))}))
            .filter(({st})=>st.isFile() && owned(st))
            .sort((a,b)=>b.st.mtimeMs-a.st.mtimeMs)
          let size = 0
          for (const entry of files) {
            size += entry.st.size
            if (entry.st.mtimeMs < cutoff || size > 16*1024*1024) fs.unlinkSync(entry.file)
          }
        }
      } catch {} // Loss of a display cache must not change delivery.
    }
  }
}
async function main(input,signal,onHead) {
  const st = fs.lstatSync(profile)
  if (!st.isDirectory() || !owned(st)) fail('permissions')
  const config = settings()
  const hours = config.cacheHours ?? 72
  const {session,row,to,text,op} = input
  if (!session || typeof session !== 'string') fail('config')
  if (typeof text!=='string' || text.length>100000) fail('size')
  const echo=op==='echo' || op==='lookup'
  const identity = [echo?'format-6':'format-7',config,session,row,to,text]
  if (echo) {
    const cache = cacheFor(identity,hours)
    if (!row || config.saveEcho!==true || !hours || privateText(text)) return {miss:true}
    if (op === 'echo') {
      if (typeof input.source === 'string' && input.source.length<=100000 && !privateText(input.source)) cache?.set(input.source)
      return {saved:true}
    }
    const source=cache?.get()
    return typeof source==='string' && source.length<=100000 && !privateText(source)?{text:source}:{miss:true}
  }
  if (!['send','preview','read','display'].includes(op)) fail('config')
  function loadKey(url) {
    // Bind the credential to an exact endpoint. Editing the endpoint cannot redirect an old key.
    try { return load(hash(url.href)+'.key') } catch { fail('auth') }
  }
  const mode=config.contextMode??'none'
  const topic=mode==='topic'?topicHint(input.topic,text):undefined
  const disk=op==='display'||op==='read'?cacheFor(identity,hours):undefined
  // The stored row is definitive when restoring history, which has no
  // current topic. A fresh render may only use the exact same background.
  const cache=disk && {
    get(slots){
      const entry=disk.get()
      // A future change to a command mask can keep the token count but
      // move its boundaries. Do not apply an old set of slots to that text.
      if (!entry || entry.layout!==hash(slots) || entry.topic && !labelFor(entry.topic)) return
      if (op==='read' || entry.topic===(topic??null)) return entry.items
    },
    set(items,slots){disk.set({topic:topic??null,layout:hash(slots),items})}
  }
  return translate({text,to,config,topic,loadKey,signal,onHead,readOnly:op==='read',cache})
}
const codes = new Set(['size','private','literal','structure','language','approval','retraction','intent','negation','direction','condition','status','command','auth','permissions','network','limit','timeout','config','cancel'])
async function execute(input,signal,onHead) {
  try { return await main(input,signal,onHead) }
  catch (e) {return {error:codes.has(e?.message)?e.message:'config'}}
}

// There is no session data on the command line. A pipe is bound to the first
// session on it. Each request reloads the profile and reads its own key lazily.
async function serve() {
  const jobs=new Map()
  const lines=createInterface({input:process.stdin,crlfDelay:Infinity})
  let session,last=0,idle
  function expire() {clearTimeout(idle);idle=setTimeout(()=>process.exit(0),45000).unref()}
  function respond(id,reply) {
    process.stdout.write(JSON.stringify({v:1,id,reply})+'\n')
  }
  expire()
  try {
    for await (const line of lines) {
      if (line.length>4*1024*1024) break
      const packet=JSON.parse(line)
      if (packet?.v!==1) break
      if (Number.isSafeInteger(packet.cancel) && !packet.input) {
        jobs.get(packet.cancel)?.abort()
        continue
      }
      const {id,input}=packet
      if (!Number.isSafeInteger(id) || id<=last || !input?.session || typeof input.session!=='string') break
      if (session && input.session!==session) break
      session=input.session
      last=id
      if (jobs.size>=16) {respond(id,{error:'busy'});continue}
      clearTimeout(idle)
      const controller=new AbortController()
      jobs.set(id,controller)
      const onHead=input.showHead===true && input.op==='display' && input.to==='zh' ? head=>{
        if (!controller.signal.aborted) process.stdout.write(JSON.stringify({v:1,id,head})+'\n')
      }:undefined
      void execute(input,controller.signal,onHead).then(reply=>{
        if (!jobs.delete(id)) return
        respond(id,controller.signal.aborted?{error:'cancel'}:reply)
        if (!jobs.size) expire()
      })
    }
  } catch {} finally {
    clearTimeout(idle)
    for (const controller of jobs.values()) controller.abort()
    jobs.clear()
    lines.close()
    process.stdin.destroy()
  }
}

if (process.argv[2]==='--session') {
  process.stdout.on('error',()=>process.exit(1))
  await serve()
} else {
  try {process.stdout.write(JSON.stringify(await execute(JSON.parse(fs.readFileSync(0,'utf8')))))}
  catch {process.stdout.write(JSON.stringify({error:'config'}))}
}
