// Local aggregate measurements for a customized CapsWriter. Never imported by the
// translation engine or the live benchmark. No recording, clipboard or settings access.
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {profile,sources} from './profile.mjs'
import path from 'node:path'
import {createInterface} from 'node:readline'
import {pathToFileURL} from 'node:url'
import {privateText} from '../mod/core/document.mjs'

function distribution(values) {
  const sorted=values.filter(Number.isFinite).sort((a,b)=>a-b)
  const stats={n:sorted.length}
  for (const p of [10,25,50,75,90,95,99]) stats['p'+p]=sorted[Math.ceil(p*sorted.length/100)-1]??null
  return stats
}
const increment=(object,key)=>{object[key]=(object[key]??0)+1}
function summarize(events) {
  const gaps=events.map(event=>event.gap).filter(gap=>Number.isFinite(gap)&&gap<=60000)
  return {
    entries:events.length,paste:events.filter(x=>x.kind==='paste').length,typing:events.filter(x=>x.kind==='typing').length,
    durationsMs:distribution(events.map(x=>x.duration)),asrMs:distribution(events.map(x=>x.asr)),
    releaseToOutputMs:distribution(events.map(x=>x.wait)),nextPressWithin60sMs:distribution(gaps),
    gapsBelowMs:Object.fromEntries([350,650,1000,1500,3000].map(n=>[n,gaps.filter(g=>g<n).length]))
  }
}
function indexOutput(index,stamp,t,s,prev,e) {
  if (!index || !stamp || t<stamp.local || t-stamp.local>180000 || !s || privateText(s)) return
  const at=stamp.utc+t-stamp.local
  const text=s.trim()
  function add(value,parts){
    if (value.length<8 || value.length>5000) return
    const id=createHash('sha256').update(value).digest('hex')
    if (!index.has(id)) index.set(id,[])
    index.get(id).push({at,parts,terminal:e.terminal,kind:e.kind})
  }
  add(text,1)
  if(prev && prev.terminal===e.terminal && at>prev.at && at-prev.at<60000) {
    for (const sep of ['',' ','\n']) add(prev.text+sep+text,2)
  }
  return {text,at,terminal:e.terminal}
}
export function matchedDelays(index) {
  const matches=[...index.values()].flat().filter(x=>x.matched)
  const same=matches.filter(x=>x.parts===1)
  return {
    exactOne:distribution(same.map(x=>x.gap)),
    exactTwo:distribution(matches.filter(x=>x.parts===2).map(x=>x.gap)),
    paste:distribution(same.filter(x=>x.kind==='paste').map(x=>x.gap)),
    typing:distribution(same.filter(x=>x.kind==='typing').map(x=>x.gap)),
    terminal:distribution(same.filter(x=>x.terminal).map(x=>x.gap)),
    atLeastMs:Object.fromEntries([150,250,350,650,1000,1500].map(n=>[n,same.filter(x=>x.gap>=n).length]))
  }
}
export async function timings(lines,index) {
  // Only aggregate known event labels and counters. Never emit the active
  // process name, time, task ID, keystrokes, clipboard content or transcription.
  const counts={},events=[]
  let day=0,last=-1,recording,ready,recognition,window,previous,stamp,candidate,prevText
  for await (const line of lines) {
    const m=/^(\d\d):(\d\d):(\d\d)\.(\d{3}) \w+\s+\[\s*(task|recorder|result_processor|clipboard|llm_output_typing|text_output|stream)\.py:\d+\s*\] (.*)$/.exec(line)
    if (!m) continue
    const raw=(+m[1]*3600+ +m[2]*60+ +m[3])*1000+ +m[4]
    if (last-raw>43200000) day+=86400000
    last=raw
    const t=day+raw, source=m[5],note=m[6]
    if (source==='recorder' && note.startsWith('录音开始，时间戳:')) {
      const seconds=Number(note.split(':')[1])
      stamp=Number.isFinite(seconds)?{local:t,utc:Math.round(1000*seconds)}:undefined
    } else if (source==='task' && note.includes('触发：开始录音')) {
      increment(counts,'pressed')
      if (note.startsWith('[;]')) increment(counts,'semicolon')
      if (note.startsWith('[x2]')) increment(counts,'mouse')
      if (previous && t>=previous.time) previous.gap=t-previous.time
      previous=undefined
      recording=t
      ready=undefined
    } else if (source==='task' && note.includes('时间过短')) {
      increment(counts,'cancelled')
      recording=undefined
      ready=undefined
    } else if (source==='task' && note.includes('释放：完成录音')) {
      increment(counts,'released')
      ready=Number.isFinite(recording)?{time:t,duration:t-recording}:undefined
      recording=undefined
    } else if (source==='result_processor' && note.startsWith('收到最终识别结果:')) {
      increment(counts,'recognized')
      const seconds=/时延: (\d+(?:\.\d+)?)s$/.exec(note)
      if (index) candidate=seconds?note.slice('收到最终识别结果:'.length,seconds.index-2).trim():''
      const asr=seconds?Math.round(+seconds[1]*1000):undefined
      // Avoid assigning a later release to a previous response.
      const paired=ready && t>=ready.time && t-ready.time<=10000 && Math.abs(t-ready.time-asr)<=200
      recognition={time:t,asr,...(paired?{release:ready.time,duration:ready.duration}:{})}
      if (paired) ready=undefined
      window=undefined
    } else if (source==='result_processor' && note.startsWith('当前活动窗口:')) {
      const terminal=/^当前活动窗口:\s*windowsterminal\.exe$/i.test(note)
      increment(counts,'window')
      if (terminal) increment(counts,'terminal')
      window={time:t,terminal,...(recognition && t-recognition.time<2000?recognition:{})}
      recognition=undefined
    } else if (source==='result_processor' && note.startsWith('自动回车已发送')) {
      increment(counts,'autoEnter')
    } else if (window) {
      const pasted=['clipboard','text_output'].includes(source) && note.startsWith('已发送粘贴命令')
      const typed=(source==='llm_output_typing' && note.startsWith('output_text: keyboard.write')) ||
        (source==='text_output' && note.startsWith('使用打字方式输出文本'))
      if (!pasted && !typed) continue
      if (t>=window.time && t-window.time<5000) {
        previous={time:t,terminal:window.terminal,kind:pasted?'paste':'typing',duration:window.duration,
          wait:Number.isFinite(window.release)?t-window.release:undefined,asr:window.asr}
        events.push(previous)
        if(index && window.asr!==undefined) {
          const typedText=typed && /^output_text: keyboard[.]write '(.*)'$/.exec(note)
          prevText=indexOutput(index,stamp,t,typedText?.[1]||candidate,prevText,previous)
        }
      }
      window=undefined
    }
  }
  return {counts,all:summarize(events),terminal:summarize(events.filter(e=>e.terminal))}
}

// Only count predetermined concepts. Unknown words stay local, including likely typos.
// An approximate match is not proof of a recognition error.
const brands={
  capsWriter:[/\bcaps\s*writer\b/i,/\bcap(?:s|t)?\s*(?:writer|[a-z]{1,5}(?:ator|rter|iter|ter|tor))\b|卡普斯?(?:瑞|莱|赖)特/i],
  codex:[/\bcodex\b/i,/\b(?:code[ -]?[xs]|codecs|co[dt]ex[xs]?|kodex|codec)\b|(?:扣|科|口)代?克斯/i],
  claudeCode:[/\bclaude\s*code\b/i,/\b(?:cloud|clod|clou?d[e]?|claud|clout|clawd)\s*code\b|克劳德\s*(?:扣|code)/i],
  deepSeek:[/\bdeep\s*seek\b/i,/\bdeep\s*(?:sea|week|six|sic?k|sec|see|thick)\b|迪普西克/i],
  github:[/\bgithub\b/i,/\b(?:git\s+hub|get\s*hub|git\s*up)\b/i]
}
const targets=['终端','中断','视图','试图','撤回','撤销','提交','合并','权限','全线','重试','重视','进程','进城','延迟','保留','替换','调试','回滚','约束','语义','原文','译文','文案','交互','动效','输入','输出','预览']
const compact=s=>s.normalize('NFD').replace(/\p{Mark}/gu,'').toLowerCase()
function sound(s,dict) {
  return Array.from(s).map(ch=>{
    const entry=dict[String(ch.codePointAt(0))]
    return typeof entry==='string'?compact(entry.split(',')[0]):'?'
  }).join(' ')
}
export async function utterances(lines,dict={}) {
  const lengths=[],counts={},terms={},phonetic={},sounds=new Map()
  for(const word of targets) {
    const key=sound(word,dict)
    if (key.includes('?')) continue
    if(!sounds.has(key)) sounds.set(key,[])
    sounds.get(key).push(word)
  }
  for await (const line of lines) {
    // Diary files record the time of pressing the key, not actual output or Enter.
    const hit=/^(?:\[\d\d:\d\d:\d\d\]\([^\r\n]*?\)|\d\d:\d\d:\d\d) (.*)$/.exec(line)
    if (!hit) continue
    increment(counts,'records')
    const t=hit[1].trim()
    if (!t) {increment(counts,'empty');continue}
    if (t.length>5000 || privateText(t) || /去掉汉字|去codex找/.test(t)) continue
    const length=Array.from(t).length
    lengths.push(length)
    const markers={
      han:/\p{Script=Han}/u,latin:/[a-z]{2}/i,numeric:/\d/,mixed:/\p{Script=Han}.*[a-z]{2}|[a-z]{2}.*\p{Script=Han}/iu,
      multiple:/[。！？?][“”"'）) \t]*[^，。！？?！ \t]/,question:/[?？]|能否|可否|要不要|有没有|是不是|行不行|怎么样|怎么|为什么|什么|吗|能不能/,
      pause:/，|[,.] |那么|就是说|嗯|呃|那个|然后/,cut:/等一下|等等|等会|停一下|打住|先别|算了|不对|说错|重新说|撤回|我改一下/,
      condition:/如果|除非|只有|要是|否则|假如|再考虑|优先|前提|先.{1,35}再/,negation:/别|不要|不许|不必|不用|不准|不应|不能|禁止|避免|无需|没必要|不需要|不得|不改变|不改|不动/,
      refer:/上面|这个|那个|上次|刚才|之前|原来|前面|继续|刚刚|刚说|再来/,
      repeated:/([\p{Script=Han}]{2,5})[，。 、]*\1/u,spelled:/\b(?:[A-Za-z]\s+){1,7}[A-Za-z]\b/,
      noFinal:/[^，。！？,.:;?!；：]$/,latinGap:/\p{Script=Han}[ \t]+[A-Za-z]|[A-Za-z][ \t]+\p{Script=Han}/u
    }
    for(const [k,re] of Object.entries(markers)) if(re.test(t)) increment(counts,k)
    if(length<12) increment(counts,'under12')
    if(length>=100) increment(counts,'atLeast100')
    if(markers.noFinal.test(t) && markers.question.test(t)) increment(counts,'questionNoFinal')
    for(const [name,[exact,near]] of Object.entries(brands)){
      if(exact.test(t)) increment(terms,name)
      else if(near.test(t)) increment(terms,name+'Possible')
    }
    if (sounds.size) {
      const seen=new Set()
      for (const [pair] of t.matchAll(/(?=(\p{Script=Han}{2}))/gu).map(m=>[m[1]])) {
        const matches=sounds.get(sound(pair,dict))
        if(!matches) continue
        seen.add(matches.includes(pair)?pair:matches.join('/')+'近音')
      }
      for(const key of seen) increment(phonetic,key)
    }
  }
  return {length:distribution(lengths),counts,terms,phonetic}
}

function source(root,file,max) {
  if (!file.startsWith(root+path.sep)) return
  let stats
  try {stats=fs.lstatSync(file)} catch {return}
  if (!stats.isFile() || stats.size>max || fs.realpathSync(file)!==file) return
  return file
}
function lines(file) {
  return createInterface({input:fs.createReadStream(file,{encoding:'utf8'}),crlfDelay:Infinity})
}
export async function voice(root,codexRoots=[]) {
  root=fs.realpathSync(root)
  if (!/^CapsWriter(?:-Offline)?$/i.test(path.basename(root))) throw Error()
  const log=source(root,path.join(root,'logs','client_latest.log'),128*1024*1024)
  const lexicon=source(root,path.join(root,'internal','pypinyin','pinyin_dict.json'),4*1024*1024)
  const dict=lexicon?JSON.parse(fs.readFileSync(lexicon,'utf8')):{}
  let days=0
  async function* diaries() {
    for(const year of fs.readdirSync(root).filter(d=>/^20\d\d$/.test(d)).sort()) {
      for(let m=1;m<=12;m++){
        const folder=path.join(root,year,String(m).padStart(2,'0'))
        if (!fs.existsSync(folder)||fs.realpathSync(folder)!==folder) continue
        for(const day of fs.readdirSync(folder).filter(name=>/^[0-3]\d\.md$/.test(name)).sort()) {
          const file=source(root,path.join(folder,day),8*1024*1024)
          if (!file) continue
          days++
          yield* lines(file)
        }
      }
    }
  }
  const speech=await utterances(diaries(),dict)
  const index=codexRoots.length?new Map():null
  const timing=log?await timings(lines(log),index):null
  if (index && index.size) await profile(sources(codexRoots),index)
  return {days,speech,timing,...(index && {codex:matchedDelays(index)})}
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length<3) throw Error()
    console.log(JSON.stringify(await voice(process.argv[2],process.argv.slice(3)),null,2))
  } catch {
    console.error('请指定本地 CapsWriter-Offline 目录。只处理可读取的日记、时序日志与拼音字典。')
    process.exitCode=1
  }
}
