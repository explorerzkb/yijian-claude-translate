// Small, conservative tripwire against public API drift, not a TS parser or
// proof of runtime compatibility. Read text only. Never load the file as code.
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'

const wanted=(
  'SessionVersion SessionStartInput SessionEndInput '+
  'PromptOrigin PromptBox PromptChangeInput PromptChangeOrigin PromptEditInput PromptEditOrigin PromptEditResult PromptDecoration '+
  'PromptFillArgs PromptFilled PromptSubmitInput PromptSubmitResult PromptSubmitAttachment PromptSubmitCommand '+
  'SessionAppendInput SessionAppendOrigin SessionAppendDoor SessionAppendMessage SessionAppendResult '+
  'Child ChildOpenArgs ChildRead ChildSend ChildUse ChildPiece ProcessSpawnChunk ProcessSpawnRequest '+
  'CommandInfo CommandRunInput CommandRunResult CommandSource CommandSpec PaneOpenArgs PaneCloseArgs UiOpenResult '+
  'RenderInputOf RenderViewport UiKeyInput UiKeyResult ClientKeyEvent'
).split(' ')
const surfaces=(
  'UserMessage AssistantMessage AskUserQuestion Ask Pane Spinner TurnDuration PromptHint SessionMode InfoNotice CommandRow AbovePrompt'
).split(' ')
const digest=s=>createHash('sha256').update(s).digest('hex')
const normalize=s=>s.join(' ').replace(/\s+/g,' ').trim()

// Generated declarations are indented within a module. Fail visibly if the
// emitter changes instead of describing an empty comparison as success.
export function declarations(body) {
  const lines=body.replace(/\/\*[\s\S]*?\*\//g,'').replace(/^[ \t]*\/\/.*$/gm,'').split(/\r?\n/)
  function section(rows,start,indent,label){
    if (!Number.isSafeInteger(start) || start<0) throw Error('missing '+label)
    for (let last=start;last<rows.length;last++) {
      if (rows[last].trimEnd().endsWith(';') && rows[last].search(/\S/)===indent)
        return rows.slice(start,last+1)
    }
    throw Error('unterminated '+label)
  }
  function type(name) {
    const pattern=new RegExp('^  (?:export )?type '+name+'(?:<| =)')
    return section(lines,lines.findIndex(l=>pattern.test(l)),2,name)
  }
  const props=type('RenderPropsOf')
  const shapes=new Map(wanted.map(n=>[n,normalize(type(n))]))
  for (const label of surfaces) {
    const start=props.findIndex(l=>l.startsWith('      '+label+':'))
    shapes.set('ui.'+label,normalize(section(props,start,6,label)))
  }
  return shapes
}

export function inspect(body) {
  const shapes=declarations(body)
  return {file:digest(body),shapes:Object.fromEntries([...shapes].map(([k,v])=>[k,digest(v)]))}
}

export function compare(before,after) {
  const keys=new Set([...Object.keys(before.shapes),...Object.keys(after.shapes)])
  return [...keys].filter(key=>before.shapes[key]!==after.shapes[key])
}

if (import.meta.main) {
  try {
    const [file,extra]=process.argv.slice(2)
    if (extra) throw Error('one declaration file at a time')
    const base=JSON.parse(readFileSync(new URL('../docs/evidence/types.json',import.meta.url),'utf8'))
    const seen=file?inspect(readFileSync(file,'utf8')):base.comparison
    const changed=file?compare(base,seen):seen.changed
    console.log(JSON.stringify({reference:base.version,candidate:file?'local':seen.version,sha256:seen.file,
      checked:Object.keys(base.shapes).length,changed,requiresClientValidation:true},null,2))
    if (file && changed.length) process.exitCode=1
  } catch (e) {
    console.error(e.code??e.message)
    process.exitCode=2
  }
}
