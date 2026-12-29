import {topicHint} from '../core/context.mjs'
import {run,cancelDraft,clearProposal,stopReview} from './session.mjs'

// Repainting a long transcript is not a new translation request. The memory
// window is bounded by both text volume and row count. A cold row ID can only
// suppress work on a surface with unknown visibility, never supply a translation.
export function forget(s,key) {
  const row=s.rows.get(key)
  if (row) s.units-=row.units??0
  s.rows.delete(key)
}
function complete(s,job,reply) {
  if (s.rows.get(job.key)!==job) return
  job.done=true
  job.deferred=reply.deferred
  job.text=reply.text
  job.editable=reply.editable===true
  job.error=reply.error
  job.units=job.key.length+(job.text?.length??0)
  s.units+=job.units
  delete job.req
  for (const [key,old] of s.rows) {
    if (s.rows.size<=2048 && s.units<=4*1024*1024) break
    if (!old.done) continue
    forget(s,key)
    s.cold.add(old.row)
    if (s.cold.size>16384) s.cold.delete(s.cold.values().next().value)
  }
}
function recordSource(s,key,topic) {
  if (s.fresh.has(key)) return
  s.fresh.set(key,{topic,attempted:false})
  s.sourceUnits+=key.length
  while (s.fresh.size>500 || s.sourceUnits>2*1024*1024) {
    const old=s.fresh.keys().next().value
    s.sourceUnits-=old.length
    s.fresh.delete(old)
  }
}

export function displayedSource(s,id,text,isSummary,key) {
  // A visible summary can differ from the model's text. Only accept the
  // explicit terminal marker on a real, recent main-thread text row. Never
  // infer a new source from a restored transcript or from a thinking block.
  if (isSummary===true && s.currentReplies.has(id) && !s.fresh.has(key)) {
    recordSource(s,key,topicHint(s.currentReplies.get(id),text))
    if (s.rows.get(key)?.op==='read') forget(s,key)
  }
  return s.fresh.get(key)
}

export function rewrite(e,text) { return {...e,props:{...e.props,text}} }

// The translator cannot insert line breaks. Pair neighbouring translated
// lines, leave unchanged ranges (including fenced code and diffs) in place
// once. The rule line of a Markdown table belongs to BOTH of its tables.
function tableRule(line) {
  if (!line?.includes('|')) return false
  const rule=line.trim().replace(/^(?:>\s*)+/,'')
  const cells=rule.split('|')
  if (!cells[0]) cells.shift()
  if (!cells.at(-1)) cells.pop()
  return cells.length>0 && cells.every(cell=>/^:?-+:?$/.test(cell.trim()))
}
function paired(source,translation) {
  const en=source.split(/(\r?\n)/),zh=translation.split(/(\r?\n)/)
  if (en.length!==zh.length || en.some((line,i)=>i%2 && line!==zh[i]))
    return translation+'\n\n'+source
  const breaks=en[1]??'\n'
  const out=[]
  const table=i=>en[i].includes('|') && tableRule(en[i+2])
  for (let i=0;i<en.length;) {
    let end=i+1
    if (table(i)) {
      end=i+3
      while (end+1<en.length && en[end+1].includes('|')) end+=2
    } else if (en[i]!==zh[i]) {
      while (end+1<en.length && en[end+1]!==zh[end+1] && !table(end+1)) end+=2
    }
    const first=end===i+1?zh[i]:zh.slice(i,end).join('')
    const second=end===i+1?en[i]:en.slice(i,end).join('')
    out.push(first)
    if (first!==second) out.push(breaks,breaks,second)
    if (end<en.length) out.push(en[end])
    i=end+1
  }
  return out.join('')
}

export function view(mode,source,translation) {
  return mode==='both' && source!==translation ? paired(source,translation) : translation
}

export function pump($,s) {
  // Keep paused work queued. Removing jobs here would strand their row records.
  if (s.mode==='off' || s.mode==='en') return
  while (s.active<2 && s.queue.length) {
    const job=s.queue.shift()
    if (s.rows.get(job.key)!==job) continue
    s.active++
    const epoch=s.epoch
    let timer
    // A long answer may expose one complete, checked paragraph boundary.
    // Avoid a second redraw if the rest is ready within one glance.
    const control=job.op==='display' && s.mode==='zh' && s.fresh.has(job.key) ? {
      onHead(text) {
        if (s.epoch!==epoch || s.mode!=='zh') return
        timer=$.clock.after(120,()=>{
          if (s.epoch===epoch && !job.done && s.rows.get(job.key)===job && s.mode==='zh') {
            job.head=text
            $.ui.invalidate('ui.render')
          }
        })
      }
    }:undefined
    void run($,s,job.req,control).then(reply=>{
      timer?.cancel()
      delete job.head
      if (s.epoch!==epoch) return
      s.active--
      if (s.rows.get(job.key)===job) {
        complete(s,job,reply)
        if (job.op==='display' || job.text || job.error) $.ui.invalidate('ui.render')
      }
      pump($,s)
    })
  }
}
export function display($,s,key,req,visible=false) {
  let job=s.rows.get(key)
  if (job) {
    if (!job.deferred || !visible || s.queue.length>=48) return job
    forget(s,key)
  }
  if (!visible && req.op!=='display' && s.cold.has(req.row)) return {}
  job={key,req,row:req.row,op:req.op}
  s.rows.set(key,job)
  const fresh=s.fresh.get(key)
  if (s.queue.length>=48) {
    const old=req.op==='display'?s.queue.findIndex(x=>x.op!=='display'):-1
    if (old>=0) complete(s,s.queue.splice(old,1)[0],{deferred:true})
    else {
      complete(s,job,req.op==='display'?{error:'busy'}:{deferred:true})
      return job
    }
  }
  if (fresh && req.op==='display') fresh.attempted=true
  // The active reply takes precedence over cache lookups for restored rows.
  const priority=req.op==='display'?s.queue.findIndex(x=>x.op!=='display'):-1
  if (priority>=0) s.queue.splice(priority,0,job)
  else s.queue.push(job)
  pump($,s)
  return job
}
export function rowKey(row,to,text) { return JSON.stringify([row,to,text]) }

export function noteRow($,s,e) {
  if (e.agentId) return
  if (e.door==='compaction' || e.message.name==='compact_boundary') {
    s.delivered=s.submitted=undefined
    s.currentReplies.clear()
    s.latest=null
    for (const pair of s.pending) pair.subject=undefined
    cancelDraft(s)
    stopReview(s)
    clearProposal(s)
    return
  }
  if (!e.uuid || e.message.isMeta) return
  const texts=e.message.content.filter(b=>b.type==='text' && typeof b.text==='string').map(b=>b.text)
  if (e.door==='response' && e.message.type==='assistant' && e.origin?.kind==='model') {
    if (texts.length) {
      s.currentReplies.set(e.uuid,s.delivered?.id)
      if (s.currentReplies.size>500) s.currentReplies.delete(s.currentReplies.keys().next().value)
    }
    for (const text of texts) {
      const key=rowKey(e.uuid,'zh',text)
      s.latest={key,text}
      recordSource(s,key,topicHint(s.delivered?.id,text))
      if (s.rows.get(key)?.op==='read' && !s.fresh.get(key)?.attempted) {
        forget(s,key)
        $.ui.invalidate('ui.render')
      }
    }
  }
  if (e.origin?.kind!=='composer') return
  let text
  if (e.door==='delivery' && e.message.name==='queued_command') {
    // Use a complete, isolated paragraph as a candidate only. Actual echo
    // still requires both the exact row UUID and the entire English body.
    const candidates=new Set(s.pending.filter(x=>texts.some(body=>
      body===x.text || body.includes('\n'+x.text+'\n\n'))).map(x=>x.text))
    if (candidates.size!==1) {s.delivered=undefined;return}
    text=candidates.values().next().value
  } else if (e.door==='prompt' && e.message.type==='user' && texts.length===1) {
    text=texts[0]
  } else return
  const matches=s.pending.filter(x=>x.text===text)
  if (!matches.length) {s.delivered=undefined;return}
  const pair=matches[0]
  s.pending.splice(s.pending.indexOf(pair),1)
  // A queued prompt may be accepted well before it reaches the running model.
  // Freeze the topic per assistant row when appended, even on a delayed render.
  s.delivered=pair.ambiguous || matches.length>1 ? undefined : pair.subject
  if (text===pair.source || pair.ambiguous) return
  const key=rowKey(e.uuid,'echo',text)
  forget(s,key)
  const job={key,row:e.uuid,op:'echo'}
  s.rows.set(key,job)
  complete(s,job,{text:pair.source})
  void run($,s,{op:'echo',row:e.uuid,text,source:pair.source})
  $.ui.invalidate('ui.render')
}
