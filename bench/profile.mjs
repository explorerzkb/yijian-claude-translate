// Local-only aggregate counters for explicitly selected Codex conversation folders.
// No content, identifiers, file names or per-message results are written.
import fs from 'node:fs'
import path from 'node:path'
import {createInterface} from 'node:readline'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import {plan,privateText} from '../mod/core/document.mjs'

const han=/\p{Script=Han}/u
function userText(line) {
  if (line.length>1024*1024 || !line.slice(0,350).includes('"event_msg"')) return
  const {type,payload:p,timestamp}=JSON.parse(line)
  if (type!=='event_msg') return
  if (p?.type==='user_message') return {value:p.message,time:Date.parse(timestamp)}
  if (p?.type==='item_completed' && p.item?.type==='UserMessage' && p.item.client_id && Array.isArray(p.item.content)) {
    const value=p.item.content.filter(part=>part?.type==='text' && typeof part.text==='string').map(part=>part.text).join('\n')
    return {value,time:Date.parse(timestamp)}
  }
}
function metrics(lengths) {
  const sorted=lengths.sort((a,b)=>a-b)
  return Object.fromEntries([25,50,75,90,95,99].map(p=>['p'+p,sorted[Math.max(0,Math.ceil(sorted.length*p/100)-1)]??0]))
}
export async function profile(streams,matchIndex) {
  const seen=new Set(), counts={}, sizes=[], slots=[]
  const count=k=>{counts[k]=(counts[k]??0)+1}
  for await (const stream of streams) {
    count('files')
    for await (const line of createInterface({input:stream,crlfDelay:Infinity})) {
      if (line.slice(0,300).includes('"session_meta"')) {
        try {
          const j=JSON.parse(line)
          if (j.type==='session_meta' && !['vscode','cli','appServer'].includes(j.payload?.source)) break
        } catch {break}
        continue
      }
      let event
      try { event=userText(line) } catch {continue}
      const value=event?.value
      if (typeof value!=='string') continue
      const t=value.trim()
      if (!t || t.length>100000 || /^[</!]|^# (?:AGENTS|Context from|Review guidelines)|^\[@[^\]]+\]\(plugin:\/\/[^)]+\)$/i.test(t) ||
          (!han.test(t.slice(0,120)) && /^(?:You are |Your task |The following |Please review |# [a-z ]+:|[a-z ]{10,}[., ])/i.test(t)) ||
          !han.test(t) || privateText(t) || /去掉汉字|去codex找|BEGIN [A-Z ]+KEY/i.test(t)) continue
      const id=createHash('sha256').update(t).digest('hex')
      // Match exact content in memory only. Timestamps are used to exclude other
      // occurrences of a phrase and are never exposed in the report.
      if (matchIndex && Number.isFinite(event.time)) {
        const candidates=matchIndex.get(id)?.filter(x=>event.time>=x.at && event.time-x.at<=60000)
        if (candidates?.length===1 && !candidates[0].matched) {
          candidates[0].matched=true
          candidates[0].gap=event.time-candidates[0].at
        }
      }
      if (seen.has(id)) continue
      seen.add(id)
      count('unique')
      sizes.push(t.length)
      const flags={
        short:t.length<=30, long:t.length>=500, veryLong:t.length>1800,
        multiline:t.includes('\n'), english:/[a-z]{2}/i.test(t), numbers:/\d/.test(t),
        sentence:/[。！？；!?]/.test(t), technical:/`|https?:\/\/|\w+\/\w|\w+\.\w{1,6}\b/.test(t),
        negation:/别|不要|不许|不必|不用|不准|不应|不能|禁止|避免|无需|没必要|不需要|不得|不改变|不改|不动/.test(t),
        reference:/上面|这个|那个|上次|刚才|之前|原来|前面|继续|刚刚|刚说|再来/.test(t),
        condition:/如果|只有|否则|除非|假设|万一|再考虑|优先|前提|先.{1,35}再/.test(t),
        uncertainty:/似乎|好像|不确定|可能|怀疑|猜|感觉|大概|也许|应该|是不是/.test(t),
        visual:/美感|审美|视觉|舒服|沉浸|轻盈|丝滑|质感|高级感|配色|动画|动效|交互|样式|风格|布局|直觉/.test(t),
        informal:/[啊嘛呗呀哈呢吧哦]|等等|对了|就是说|呃|咋|啥|其实|我想|有点|我觉得|然后|你懂|再说/.test(t),
        correction:/等一下|等等|还是|算了|不对|说错|改成|先别|再改|暂时|补充|回退|撤回|不要再|刚才/.test(t),
        question:/[？?]|能否|可否|要不要|有没有|是不是|行不行|怎么样|怎么|为什么|什么|吗/.test(t)
      }
      for (const [name,enabled] of Object.entries(flags)) if (enabled) count(name)
      try {
        const doc=plan(t,'en')
        slots.push(doc.slots.length)
        function reason() {
          if (/```|~~~/.test(t)) return 'fences'
          if (/^\s*[{[]/.test(t)) return 'structured'
          if (/^\s*["“「`]/.test(t)) return 'quotes'
          if (/^(?:[\w.]+:|[\w$.]+\s*[=(])/m.test(t)) return 'assignment'
          if (/^ {4}|^\t/m.test(t)) return 'indented'
          if (/https?:|\w+\/|\.(?:[a-z]{2,6})\b/i.test(t)) return 'path'
          if (/git |python|node|npm /.test(t)) return 'command'
          return 'other'
        }
        if (!doc.slots.length) {count('unchanged');count('unchanged_'+reason())}
        if (doc.slots.some(x=>x.text.length>=500)) count('longSlot')
        if (doc.slots.length>32) count('manySlots')
        if (doc.slots.some(x=>/⟪/.test(x.text))) count('withLiterals')
        if (flags.negation && !doc.slots.some(x=>/别|不|禁止|避免|无需|没必要/.test(x.text))) {count('hiddenNegationCandidate');count('hidden_'+reason())}
      } catch (e) {count('rejected');count('reject_'+(['size','literal','private'].includes(e.message)?e.message:'other'))}
    }
  }
  return {counts,lengthsUTF16:metrics(sizes),segments:metrics(slots)}
}
export async function* sources(roots) {
  for(const root of roots) {
    if (!['sessions','archived_sessions'].includes(path.basename(root)) ||
        path.basename(path.dirname(root))!=='.codex' || !fs.lstatSync(root).isDirectory()) throw new Error()
    for(const entry of fs.readdirSync(root,{recursive:true,withFileTypes:true})) {
      if (!entry.isFile() || !/^rollout-[\dT_-]+[\da-f-]+\.jsonl$/i.test(entry.name)) continue
      const file=path.join(entry.parentPath,entry.name)
      if(!fs.realpathSync(file).startsWith(fs.realpathSync(root)+path.sep)) continue
      yield fs.createReadStream(file,{highWaterMark:1024*1024})
    }
  }
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length<3) throw new Error()
    console.log(JSON.stringify(await profile(sources(process.argv.slice(2))),null,2))
  } catch {
    console.error('需要显式指定可读的 .codex/sessions 或 .codex/archived_sessions 目录。')
    process.exitCode=1
  }
}
