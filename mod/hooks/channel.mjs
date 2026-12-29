// Only the plugin's own stdin/stdout use these frames. Nothing listens on a port.
// Never replay a request. A failure drops the channel, and only the next job
// can start a new child. Select one-shot mode up front for comparisons.
// The Mods compiler requires the direct $.process.method(...) form.
const timeoutMs=22000
const idleMs=30000
const maxFrame=4*1024*1024
function valid(reply) {
  return reply && typeof reply==='object' && !Array.isArray(reply)
}

export function channel($,node,session,held=true) {
  const cwd=$.plugin.root
  const argv=['/usr/bin/env','-i','LANG=C.UTF-8',node,cwd+'/core/worker.mjs']
  let current,closed=false,prewarmBlocked=false
  async function single(input) {
    const result=await $.process.run(argv,{cwd,stdin:JSON.stringify(input),timeoutMs})
    if (result.isStdoutTruncated || result.exitCode!==0) return {error:'network'}
    const reply=JSON.parse(result.stdout)
    return valid(reply)?reply:{error:'structure'}
  }
  function open() {
    const pending=new Map()
    let token,seq=0,idle,stopped=false
    const dispose=async()=>{try {await $.process.close({token})} catch {}}
    function stop(code) {
      if (stopped) return
      stopped=true
      // Idle expiry permits pre-warming again on the next real edit. An
      // unavailable runtime must not be launched once per keystroke.
      if (code!=='cancel') prewarmBlocked=true
      if (current===connection) current=undefined
      idle?.cancel()
      if (token!=null) void dispose()
      for (const entry of pending.values()) {
        entry.timer.cancel()
        entry.resolve({error:code})
      }
      pending.clear()
    }
    function settle(id,reply) {
      const entry=pending.get(id)
      pending.delete(id)
      entry.timer.cancel()
      entry.resolve(reply)
      if (!pending.size && !stopped) idle=$.clock.after(idleMs,()=>stop('cancel'))
    }
    async function read() {
      let buffer=''
      try {
        while (!stopped) {
          const piece=await $.process.read({token})
          if (stopped) return
          if (piece.exit) return stop('network')
          if (piece.stream==='stderr') continue
          if (piece.stream!=='stdout' || typeof piece.text!=='string' || !piece.text) return stop('structure')
          const parts=(buffer+piece.text).split('\n')
          buffer=parts.pop()
          if (buffer.length>maxFrame) return stop('structure')
          // Check all complete frames in this read before resolving any of them.
          const frames=new Map(),heads=new Map()
          for (const line of parts) {
            if (line.length>maxFrame) return stop('structure')
            let data
            try {data=JSON.parse(line)} catch {return stop('structure')}
            const entry=pending.get(data?.id)
            if (data?.v!==1 || !entry?.sent || frames.has(data.id)) return stop('structure')
            if ('head' in data) {
              if (!entry.onHead || entry.previewed || heads.has(data.id) || 'reply' in data ||
                  typeof data.head!=='string' || !data.head.trim() || data.head.length>100000) return stop('structure')
              heads.set(data.id,data.head)
            } else {
              if (!valid(data.reply)) return stop('structure')
              frames.set(data.id,data.reply)
            }
          }
          for (const [id,head] of heads) {
            const entry=pending.get(id)
            entry.previewed=true
            if (!frames.has(id) && !entry.cancelled) entry.onHead(head)
          }
          for (const [id,reply] of frames) settle(id,reply)
        }
      } catch {stop('network')}
    }
    async function write(value) {
      try {await $.process.send({token,text:JSON.stringify(value)+'\n'})}
      catch {stop('network')}
    }
    const start=async()=>{
      try {
        const child=await $.process.open({argv:[...argv,'--session'],cwd})
        token=child.token
        if (token==null) return stop('network')
        if (stopped) return dispose()
        void read()
      } catch {stop('network')}
    }
    let opening
    function request(input,control) {
      if (stopped || pending.size>=16) return {error:stopped?'cancel':'busy'}
      idle?.cancel()
      const id=++seq
      return new Promise(resolve=>{
        const entry={resolve,timer:$.clock.after(timeoutMs,()=>stop('timeout'))}
        if (input.op==='display' && input.to==='zh' && typeof control?.onHead==='function') {
          input.showHead=true
          entry.onHead=control.onHead
        }
        pending.set(id,entry)
        if (control) control.cancel=()=>{
          if (!pending.has(id) || entry.cancelled) return
          entry.cancelled=true
          if (!entry.sent) return settle(id,{error:'cancel'})
          // Leave a tombstone for a reply that may already be in the pipe.
          resolve({error:'cancel'})
          void write({v:1,cancel:id})
        }
        opening??=start()
        void opening.then(()=>{
          if (stopped || !pending.has(id)) return
          entry.sent=true
          void write({v:1,id,input})
        })
      })
    }
    function prepare() {
      if (opening || stopped) return
      idle=$.clock.after(idleMs,()=>stop('cancel'))
      opening=start()
    }
    const connection={request,stop,prepare}
    return connection
  }
  return {
    kind:held?'session':'single',
    // Only launch the local process. No draft, profile, key or network access.
    prepare() {
      if (!held || closed || current || prewarmBlocked) return
      current=open()
      current.prepare()
    },
    async request(req,control) {
      if (closed) return {error:'cancel'}
      const input={...req,session}
      try {
        if (!held) return await single(input)
        prewarmBlocked=false
        current??=open()
        return await current.request(input,control)
      } catch {return {error:'network'}}
    },
    close(){closed=true;current?.stop('cancel')}
  }
}
