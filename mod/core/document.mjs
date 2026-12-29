import {conflict} from './intent.mjs'
// Only prose slots leave this process. Layout and literal bytes stay local.
const han = /\p{Script=Han}/u
const secret = /-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:sk-|gh[pousr]_|github_pat_|AKIA|xox[baprs]-|eyJ[a-zA-Z0-9_-]+\.)[\w.-]{8,}|:\/\/[^/:\s@]+:[^/\s@]+@/i
const namedSecret = /(?:\b(?:authorization|bearer|api[_ -]?key|password|passwd|secret|token)\b|密钥|密码)["']?(?:\s*[:=：]\s*\S|(?:\s+(?:is\s+)?|[为是]\s*)[\w./+=-]{10,})/i
const unsafe = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\u2028-\u202e\u2066-\u2069]/
// Ordered so longer syntactic units win over fragments (e.g. a URL over a number).
// Each branch consumes a bounded word or scans until a disjoint delimiter.
const forms = [
  /(`+)[^`\n]*?\1/,
  /!?\[[^\[\]\n]+?\]\((?:[^()\n]|\([^()\n]*\))*\)/,
  /(?:https?|file|ftp|ssh|wss?):\/\/(?:[^\s<>()\]，。；！？、“”]|\([^\s()]*\))+/,
  /[\w.+%-]{1,128}@[\w-]{1,63}(?:\.[\w-]{1,63})+\b/,
  // Keep the @ sigil with its reference, including quoted filenames.
  /@(?:"[^"\n]+"|'[^'\n]+'|[\w\p{Script=Han}.~/-]{1,1024})(?=[\s,，。?？!！;；、：)]|$)/u,
  /\/(?=[\\^[(.]|[^/\s]{1,48}(?:\\|\[|\$\/))(?:\\.|[^/\\\n])+\/[dgimsuvy]*(?![\w/])/,
  /\{(?=\s*["}])|\[(?=\s*["[{\d-])/,
  // Dictated UI copy without quotation marks. Require an explicit nearby
  // instruction to keep this exact wording. "Make the title lighter" is prose.
  /(?<=(?:文案|标题|标签|按钮|提示语|占位符|菜单项|空状态)(?:改成|改为|改叫|设为|写成|换成|显示为|命名为)[ \t]{0,4})\p{Script=Han}[\p{Script=Han}\w· ]{0,62}(?=[，,。；;]\s*(?:(?:这(?:几|[一二三四五六七八九十两\d]+)个字|这句话)?(?:不要|别|不用)(?:把)?翻?译(?:这|成英文|[。，,！!]|$)|(?:中文|这(?:几|[一二三四五六七八九十两\d]+)个字|这句话)(?:要)?原样保留|原样保留(?:中文|这)))/u,
  /(?<=(?:创建|新建|建立|打开|删除)(?:一个|个)?(?:叫做?|名为|名字叫)[ \t]{0,4})[\p{Script=Han}\w][\p{Script=Han}\w·-]{0,62}(?=\s*的(?:目录|文件夹|文件|分支|子目录))/u,
  /\b[A-Za-z_$][\w$]*(?:\??\.[A-Za-z_$][\w$]*)*\(/,
  /\b[a-zA-Z_][\w-]{0,100}[ \t]*=[ \t]*(?:"(?:\\.|[^"\\])*"|'[^']*'|“[^”]*”|true\b|false\b|null\b|[+-]?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/,
  /(?:[A-Za-z]:[\\/]|\\\\|(?:\.{1,2}|~)?\/|@[\w.\p{Script=Han}-]{1,128}[\\/]|[\w.\p{Script=Han}-]{1,128}\/)[^\s,;|\]，。；！？、“”）)]+/u,
  /[\p{Script=Han}\w-]{1,160}\.(?:[a-zA-Z][a-zA-Z0-9]{0,11})(?:\.[\w-]+)*\b/u,
  /(?<![\w.])\.(?:env(?:\.[\w.-]+)?|gitignore|claude|npmrc|editorconfig|dockerignore|gitattributes)\b/,
  /\$\{[^{}]*\}|\{\{[^{}\n]*\}\}|<\/?[a-zA-Z][^<>\n]*>|“[^”]*”|‘[^’]*’|「[^」]*」|『[^』]*』|"[^"\n]*"|(?<!\w)'[^'\n]+'(?!\w)|\{[^{}]*\}/,
  // Adjacent key names form one chord. Keep the exact separators and case.
  /\b(?:(?:Ctrl|ctrl|CTRL|Control|Alt|ALT|alt|Shift|shift|SHIFT|Cmd|cmd|Meta|Win)[+-]){1,4}(?:[A-Za-z0-9]|Enter|enter|ENTER|Return|Tab|tab|Esc|esc|Escape|Backspace|Delete|Space|Home|End|Up|Down|Left|Right|F\d\d?)(?!\w)(?:[ \t]+(?:Enter|enter|ENTER|Return|Tab|tab|Esc|esc|Escape)(?!\w))?/,
  /(?<=(?:[Pp]ress|[Tt]ap|[Hh]it|按(?:下|住)?|敲(?:下)?)[ \t]{0,5})(?:Enter|Return|Tab|Esc|Escape|Backspace|Delete|Space|F\d\d?)(?!\w)/,
  /\b(?:Enter|Esc|Tab|Escape|Backspace)(?=[ \t]+to[ \t]+(?:select|confirm|submit|send|cancel|continue|interrupt|accept|edit|complete|switch)\b)/,
  /\b(?:Enter|Return|Tab|Esc|Escape|Backspace|Delete|Space)(?=[ \t]{0,5}键)/,
  // When the spelling itself is under discussion, keep the term as asked.
  /\b[A-Za-z][A-Za-z'-]{1,48}(?=[ \t]{0,4}(?:这个(?:单)?词|一词|是什么意[思义]|怎么拼|这个命令|这条命令))/,
  /\b(?:git\s+(?:status|diff|log|show|add|switch|checkout|reset|commit|branch|pull|push|restore|stash|rebase|merge|clean|fetch|tag|revert|bisect|worktree|init|clone|blame|rev-parse)|(?:npm|pnpm|yarn)\s+(?:run\s+[\w:-]+|test|install|build|dev|ci|start))(?:[ \t]+-{1,2}[\w-]+(?:=[\w.-]+)?)*(?:[ \t]+HEAD(?:[~^]\d*)*)?(?!\w)/,
  /\b(?:rm|mv|cp|ls|chmod|chown|tar|grep|curl|python3?|node|git|npm|pnpm|yarn|claude|codex)(?:[ \t]+(?:-X[ \t]+[A-Z]+|-{1,2}[\w-]+(?:=[\w.-]+)?))+(?!\w)/,
  /\b(?:v\d+(?:\.\d+)+|\d+(?:\.\d+){2,})(?:-[\w-]+(?:\.[\w-]+)*)?(?:\+[\w-]+(?:\.[\w-]+)*)?|\b0x[a-fA-F0-9]+\b|(?:[<>≤≥]=?[ \t]*)?[+−-]?\p{Nd}+(?:[.,:]\p{Nd}+)*(?:[eE][+-]?\d+)?(?:%|％|ms\b|px\b|GB\b|MB\b)?/u,
  /\b(?:(?:[Gg]oogle\s+)?[Cc]loud\s*[Cc]ode|[Cc]laude\s*[Cc]ode|Anthropic|CapsWriter|[Cc]ap(?:s?trator|s?riter)|Codex|DeepSeek|GitHub)\b/,
  /\b[A-Z](?:[ \t][A-Z]){2,9}\b/,
  /--[\w-]+|\b(?:[A-Za-z]+[A-Z][\w]*|[\w]+_[\w]+|[A-Z]{2,})\b|\*{1,3}|~~|\|/
]
const literal = new RegExp(forms.map(r=>r.source).join('|'),'gu')
// Recognize a balanced structured value as one local atom. A parse budget
// bounds repeated lookahead on a paste with missing closing delimiters.
function scan(line,mask) {
  const re=new RegExp(literal.source,'gu')
  let start=0,match,output='',budget=line.length*3+64
  while ((match=re.exec(line))) {
    const value=match[0]
    const isJSON=value==='{' || value==='['
    if (isJSON || value.endsWith('(') && /^[A-Za-z_$]/.test(value)) {
      const close={'(':')','[':']','{':'}'}
      const stack=[close[value.at(-1)]]
      let i=re.lastIndex,quote
      for (;i<line.length && stack.length;i++) {
        if (--budget<0) fail('literal')
        const c=line[i]
        if (quote) {
          if (c==='\\') i++
          else if (quote===c) quote=null
        } else if (c==='"' || (!isJSON && (c==="'" || c.charCodeAt(0)===96))) quote=c
        else if (close[c]) stack.push(close[c])
        else if (')]}'.includes(c) && c!==stack.pop()) {stack.push('?');break}
      }
      if (!stack.length) {
        if (isJSON) {
          try { JSON.parse(line.slice(match.index,i)) } catch {continue}
        }
        re.lastIndex=i
      } else continue
    }
    output+=line.slice(start,match.index)+mask(line.slice(match.index,re.lastIndex))
    start=re.lastIndex
  }
  return output+line.slice(start)
}
// Without a space the filename and a Chinese imperative are one regex match.
// Only detach familiar prefixes, and never detach the whole stem of a filename.
const fileVerb = /^(?:请问|请|能不能|能否|可不可以|可以|帮我|帮忙|先|再|不要|别|暂时)*(?:重命名为|重命名|改名为|改名|改成|换成|换为|移动到|复制到|保存到|改一下|打开|检查|读取|修改|更新|编辑|新建|创建|删除|保留|写入|查看|运行|修复|处理|搜索|移动|复制|对比|比较|参考|看看|别动|动|看|改|把|将)/
function filePrefix(value) {
  const dir=value.indexOf('/')
  const stem=dir>=0?value.slice(0,dir):value.split('.')[0]
  const joined=/^(\p{Script=Han}+)([a-zA-Z][\w-]*)$/u.exec(stem)
  if (joined && (/(?:进|到|入|看|读|改|在|把|将|从|是|写|了|删|问|的|动|跑|查|叫|给|于)$/.test(joined[1]) ||
                 /^(?:README|CLAUDE|AGENTS|SKILL|LICENSE|CHANGELOG)$/i.test(joined[2]))) return joined[1]
  const verb=stem.match(fileVerb)?.[0]
  if (verb && (stem.length>verb.length || dir>=0 || /^\.(?:env|gitignore|npmrc|editorconfig)\b/.test(value.slice(verb.length)))) return verb
  return ''
}
const rawLine = /^\s*(?:[{}[\]]\s*[,;]?\s*$|(?:const|let|var|import|export|def|class|function|return|from)\s|(?:\$ |>>> |diff --git |@@ |[+\-]{3} |Traceback |at \S+ \(|\w*Error:)|[\w$.]+\s*(?:\(|=))/
const shell = /^\s*(?:git|npm|pnpm|yarn|node|bash|python3?|curl|sudo|docker|rm|mv|cp|cd|ls|cat|echo)\s/
function verbatim(line,to) {
  const mixed=to==='en' && /[\w"”')\]}\s，,](?:看下|看一下|看看|是什么|怎么|能不能|能否|应该|要不要|为啥|为什么|是[什不干]|有[什没啥]|可以|保持|保留|先别|别改|不要|请问|帮我|这[个条]命令|这是|还有用吗|用来|请先别|我只是问)/.test(line)
  if (rawLine.test(line) && !(mixed && /^\s*[\w$.]+\s*(?:\(|=)/.test(line))) return true
  if (/^(?: {4}|\t)/.test(line) && !(to==='en' && /^\s*\p{Script=Han}/u.test(line))) return true
  if (shell.test(line) && !mixed) {
    // Only unlock well-formed prose around familiar commands. A command
    // by itself, pasted logs and quoted shell arguments stay verbatim.
    const explanation=to==='zh' &&
      /^\s*(?:git|npm|pnpm|yarn|node|python3?)\s+(?:[\w:-]+(?:[ \t]+[\w:-]+){0,3})[ \t]+(?:shows?|reported|returned|failed|succeeded|lists?|indicates?|exited|produced|did not|was not)\b/.test(line)
    if (!explanation) return true
  }
  return /^\s*(?:["'][^"']+["']\s*:|[a-z_][\w.-]*\s*:(?:\s|$|["'[{]))/.test(line) && !/[？！。?]/.test(line)
}
const tokenRe = /⟪\d+⟫/g
const badStart = /^\s*(?:[!/#]|<system-reminder\b)/i

export function fail(code) { throw new Error(code) }
export function privateText(s) {
  if (secret.test(s) || namedSecret.test(s) || unsafe.test(s)) return true
  // A credential split by Han characters is still a credential.
  return han.test(s) && /\bsk-[a-z0-9_-]{22,}/i.test(s.replace(/\p{Script=Han}/gu,''))
}
function chunks(text) {
  // Sentence boundaries only outside literals. Avoid cutting a long identifier.
  const parts = []
  let start = 0
  for (const m of text.matchAll(/[。！？；]|[.!?;](?=\s|$)/gu)) {
    if (m.index - start < 8 && !/[。！？]/.test(m[0])) continue
    parts.push(text.slice(start, m.index + 1))
    start = m.index + 1
  }
  if (start < text.length) parts.push(text.slice(start))
  return parts
}

// Only retranslate a mixed clause when it actually reads as English prose.
// A Chinese sentence containing a couple of technical nouns stays as typed.
function englishWithHan(s) {
  const letters=s.match(/[A-Za-z]+/g)||[]
  return letters.length>=2 && letters.join('').length>=(s.match(/\p{Script=Han}/gu)||[]).length*2 &&
    /\b(?:I|we|the|to|is|was|will|are|am|have|has|should|this|that|you|your|it|please|keep|check|do|not|in|for|from|with|and|can|cannot|could|saved|changed|updated|removed|file|label|button)\b/i.test(s)
}
function checkFields(src,out,values,to) {
  // A correct count and order of pipe tokens alone can still hide an empty
  // table cell or a lost link label. Compare only text bounded by markup.
  const marks=[...src.matchAll(tokenRe)]
  const fields=[]
  for (let i=0;i<marks.length;i++) {
    const raw=values[Number(marks[i][0].slice(1,-1))]
    if (raw==='|' || raw==='[' || raw.startsWith('](')) fields.push({i,raw})
  }
  if (fields.length<2) return
  const response=[...out.matchAll(tokenRe)]
  const prose=(s,markers,a,b)=>s.slice(markers[a].index+markers[a][0].length,markers[b].index).replace(tokenRe,'').trim()
  for (let k=1;k<fields.length;k++) {
    const a=fields[k-1],b=fields[k]
    if (!(a.raw==='|' && b.raw==='|' || a.raw==='[' && b.raw.startsWith(']('))) continue
    const left=prose(src,marks,a.i,b.i),right=prose(out,response,a.i,b.i)
    if (!left && right) fail('literal')
    if (to==='zh' && /[a-z]{2}/i.test(left) && !han.test(right)) fail('literal')
    if (to==='en' && han.test(left) && !/[a-z]/i.test(right)) fail('literal')
    if (left && !right) fail('literal')
    const issue=conflict(left,right,to)
    if (issue) fail(issue)
  }
}

export function plan(text, to) {
  if (!['en','zh'].includes(to) || typeof text !== 'string' || text.length > 100000) fail('size')
  if (privateText(text) || /[⟪⟫]/.test(text)) fail('private')
  const slots = [], pieces = [], values = [], paragraphs=[]
  const save = value => '⟪' + (values.push(value) - 1) + '⟫'
  const mask = value => {
    // A link's title is ordinary visible prose. Keep the address and brackets local.
    const label=/^\[([^\[\]]+)\](\(.*\))$/.exec(value)
    if (label) return save('[')+scan(label[1],mask)+save(']'+label[2])
    const prefix = /^\p{Script=Han}/u.test(value) && /(?:\.\w+$|\/)/.test(value) ? filePrefix(value) : ''
    const path = value.slice(prefix.length)
    const suffix = /^(?:[A-Za-z]:[\\/]|[.~@/]|[\w\p{Script=Han}.-]+\/)/u.test(path)
      ? /\.[a-zA-Z0-9]{1,12}(\p{Script=Han}+)$/u.exec(path)?.[1]??'' : ''
    const local=path.slice(0,path.length-suffix.length)
    // ASR often joins a directory, a file operation and its destination.
    // Treat both names as separate atoms even in one continuous path regex match.
    const pair=local.length<=4096 && /^(.+?\.[a-zA-Z][a-zA-Z0-9]{0,11})(重命名为|改名为|更名为|改成|换成|替换为|复制到|拷贝到|移动到|移到|挪到|放到|保存为|改为)(.+\.[a-zA-Z][a-zA-Z0-9]{0,11})$/.exec(local)
    if (pair && !/^(?:(?:https?|file|ftp|ssh|wss?):|[`"'“‘「『<\[{!])/i.test(local))
      return prefix+save(pair[1])+pair[2]+save(pair[3])+suffix
    return prefix + save(local) + suffix
  }
  let fence, diff = false, yamlIndent
  if (/^\s*[[{]/.test(text)) {
    try {
      JSON.parse(text)
      return {slots,render:()=>text}
    } catch {}
  }
  for (const line of text.split(/(\r?\n)/)) {
    if (!line.trim()) {
      // split() retains each newline and an empty string between two.
      // A preview may stop at a paragraph, never inside a table or fence.
      if (to==='zh' && !line.includes('\n') && slots.length && !fence && !diff &&
          paragraphs.at(-1)?.count!==slots.length) paragraphs.push({count:slots.length,end:pieces.length})
      pieces.push(line)
      continue
    }
    if (yamlIndent!==undefined) {
      if (line.search(/\S/)>yamlIndent) {pieces.push(line);continue}
      yamlIndent=undefined
    }
    const mark = /^\s*(?:>\s*)*(`{3,}|~{3,})/.exec(line)?.[1]
    if (mark || fence) {
      if (!fence) fence = mark
      else if (mark?.[0] === fence[0] && mark.length >= fence.length && line.trim().endsWith(mark)) fence = undefined
      pieces.push(line)
      continue
    }
    if (/^(diff --git |@@ |--- a\/)/.test(line)) diff = true
    if (diff && !/^(?:[ +\-@]|index |diff --git |\\ No newline|$)/.test(line)) diff=false
    if (!diff && /^\s*(?:-\s+)?(?:[a-z_][\w.-]*|"[^"]+"|'[^']+'):\s*(?:[|>][-+0-9]*\s*)?(?:#.*)?$/.test(line)) {
      yamlIndent=line.search(/\S/)
      pieces.push(line)
      continue
    }
    if (diff || verbatim(line,to)) { pieces.push(line); continue }
    const lead = line.match(/^\s*(?:(?:>\s*)*(?:#{1,6} |[-*+] (?:\[[ xX]\] )?|\d+[.)] )?)/)[0]
    pieces.push(lead)
    const masked = scan(line.slice(lead.length),mask)
    if (masked.includes('`') || /[⟪⟫]/.test(masked.replace(tokenRe,''))) fail('literal')
    for (let chunk of chunks(masked)) {
      if (to==='zh' && han.test(chunk) && englishWithHan(chunk.replace(tokenRe,''))) {
        chunk=chunk.replace(/\p{Script=Han}+/gu,save)
      }
      const body = chunk.trim()
      const plain = body.replace(tokenRe,'')
      const translate = to === 'en' ? han.test(plain) : /[A-Za-z]{2,}/.test(plain) && !han.test(plain)
      if (!translate) {
        pieces.push(chunk.replace(tokenRe, id => values[Number(id.slice(1,-1))]))
        continue
      }
      if (body.length > 5000 || slots.length >= 800) fail('size')
      const slot = {id: slots.length, text: body}
      slots.push(slot)
      pieces.push(chunk.match(/^\s*/)[0], slot, chunk.match(/\s*$/)[0])
    }
  }
  function compose(result,count,end) {
    if (!Array.isArray(result) || result.length !== count) fail('structure')
    const restored = slots.slice(0,count).map(({id,text:src}) => {
      const item = result[id]
      const out = item?.text
      if (item?.id !== id || typeof out !== 'string' || !out.trim() || /[\r\n]/.test(out) ||
          privateText(out) || out.length > 10 * src.length + 60) fail('structure')
      const tokens = s => (s.match(tokenRe) || []).join(',')
      const clean = out.replace(tokenRe,'')
      if (tokens(src) !== tokens(out) || /[⟪⟫\p{Nd}`|]|https?:\/\/|<\/?[a-z]/iu.test(clean)) fail('literal')
      if (/\]\s*[(\[]|(?:\b(?:file|ftp|javascript|data|mailto):|\bwww\.)/i.test(clean) &&
          !/\]\s*[(\[]|(?:\b(?:file|ftp|javascript|data|mailto):|\bwww\.)/i.test(src)) fail('literal')
      checkFields(src,out,values,to)
      if (to === 'en' ? han.test(clean) || !/[A-Za-z]/.test(clean) : !han.test(clean)) fail('language')
      const issue = conflict(src.replace(tokenRe,' '),clean,to)
      if (issue) fail(issue)
      if (to === 'en' && /^\s*[!/#]/.test(out) && !badStart.test(src)) fail('command')
      return out.trim().replace(tokenRe, token => values[Number(token.slice(1,-1))])
    })
    let joined = ''
    let previousSlot=false, gap=''
    for (const p of pieces.slice(0,end)) {
      if (to==='zh' && previousSlot && typeof p==='string' && p.trim()==='' && !/[\r\n]/.test(p)) {
        gap+=p
        continue
      }
      const next = typeof p === 'string' ? p : restored[p.id]
      if (!(gap===' ' && typeof p!=='string' && /[。！？；]$/.test(joined) && /^\p{Script=Han}/u.test(next))) joined+=gap
      gap=''
      previousSlot=typeof p!=='string'
      if (to==='en' && typeof p !== 'string' && /[.!?;]$/.test(joined) && /^[A-Za-z]/.test(next)) joined += ' '
      joined += next
    }
    joined+=gap
    if (to === 'en' && badStart.test(joined) && !badStart.test(text)) fail('command')
    if (!joined.trim() && text.trim()) fail('structure')
    return joined
  }
  return {
    slots,
    // In-place local correction is deliberately limited to a short plain
    // paragraph. A protected atom or Markdown delimiter makes it read-only.
    editable:to==='zh' && text.length<=700 && !/[\r\n]/.test(text) && !values.length &&
      slots.length>0 && pieces.every(p=>typeof p!=='string' || !p.trim()),
    render:items=>compose(items,slots.length,pieces.length),
    head(items) {
      const cut=paragraphs.findLast(c=>c.count<=items.length && c.count<slots.length)
      if (!cut) return
      const value=compose(items.slice(0,cut.count),cut.count,cut.end).trimEnd()
      if (value.length>=8 && value.length<=100000) return value
    }
  }
}

export function batches(slots, limit = 2200) {
  const groups = []
  let size = 0
  for (const slot of slots) {
    if (!groups.length || size + slot.text.length > limit || groups.at(-1).length >= 32) {
      groups.push([])
      size = 0
    }
    size += slot.text.length
    groups.at(-1).push(slot)
  }
  return groups
}
