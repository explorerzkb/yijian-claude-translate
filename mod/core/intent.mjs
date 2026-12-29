// Reject only recognizable conflicts. A pass is not evidence of semantic equivalence.
// Both inputs have literal values removed. Never count "not" inside a filename.
const negZH = /不要|不得|不能|不应|不许|不再|不改|不动|不允许|禁止|切勿|千万别|无需|没有|未能|没说|没让|没同意|没授权|没决定|不需要|先别|别(?:真的|急|中断|直接|擅自|自动|改|动|删|再|把|让|做|用|碰|移|合并|部署|提交|执行|覆盖)/
const negEN = /\b(?:not|no|never|without|avoid|forbid\w*|unchanged|untouched|intact|preserve\w*|unable|cannot|failed|keep|leave|hold off|refrain|skip|undecided|unnecessary|stop|unmodified|prevent)\b|n['’]t\b/i
const negZHResponse = /不|未|无|没|别|勿|禁止|切忌|保持|保留|避免|严禁|无需|尚待|失败|尚缺|缺少|才可|再做|再执行|再运行|才能|不可|停用|禁用/
const questionEN = /[?？]|^(?:(?:wait|so|well|and|also|then|actually|btw|by the way|hold on)[,!: ]+)*(?:why|what|where|when|how|who|which|can|could|may|would|should|is|are|does|do(?= (?:we|you|I|they)\b)|did|has|have|was|were|will|any)\b/i
const explicitQuestionZH = /^(?:那|这个|那个|我们|你|我|现在|所以|到底|还|可以|请问|[ ，,])*(?:能否|是否可以|会不会|要不要|有没有|能不能|是不是|需不需要|可不可以|应不应该|允不允许)|[?？]$|(?:吗|行不行|好不好|对不对|是不是|有没有|要不要|可以不|能不能)[呀啊呢 ]*[。！…]*$/

// "Keep the new button, but delete the old one" contains 'keep'. A distant
// preservation verb does not justify making an explicitly forbidden action positive.
const prohibitions = [
  [/(?:删除|删掉|删|清空|移除|丢弃)/, /\b(?:delete|remove|erase|discard|wipe|drop|purge)\b/i],
  [/(?:部署|发布|上线)/, /\b(?:deploy|release|publish|ship)\b/i],
  [/(?:合并|提交|推送)/, /\b(?:merge|commit|push|submit)\b/i],
  [/(?:运行|执行|启动)/, /\b(?:run|execute|start|launch)\b/i],
  [/(?:改|修改|更改|调整|变动|改动|覆盖)/, /\b(?:change|modify|overwrite|alter|adjust|replace)\b/i],
]

// Conditional consent must not turn into a commitment to grant consent.
// Deliberately narrow: the source must explicitly name the speaker.
const approvalZH=/(?:等(?:到)?我(?:明确|亲自|手动|先)?(?:同意|批准|确认|允许|点头|说可以|授权)|(?:(?<!已)经|除非|只有在?)我(?:明确|亲自|手动)?(?:同意|批准|确认|允许|授权)|我(?:明确|亲自|手动)?(?:同意|批准|确认|允许|点头|授权)(?:之|以)?后)/
const consentEN=/\b(?:(?:I(?:['’]ve)?|me to)(?:\s+(?:must|have|need to|explicitly|personally|manually|first|clearly|specifically))*\s+(?:agree\w*|confirm\w*|approv\w*|allow\w*|say|said|give|given|gave|nod\w*|authori[sz]\w*|consent\w*|sign\w*|ok(?:ay)?)|my\s+(?:(?:explicit|personal|manual|prior|express)\s+)*(?:approval|agreement|confirmation|permission|consent|go[- ]ahead|nod|say[- ]so|authorization|okay|ok|green light|sign[- ]off))\b/i
const contingentEN=/\b(?:after|unless|until|once|when|if|wait|pending|upon|requires?|without|before|subject to|only with|need|must)\b/i
const promisedEN=/\bI(?:['’]ll| will| am going to| already| have already)\s+(?:agree|approv|confirm|allow|consent|authori[sz]|give|grant)/i
const nonConsentZH=/(?:不等于|不代表|不能算|不意味|不表示|不得视为|不能视为|不算|并非|不是).{0,12}(?:同意|批准|授权|许可|确认|允许)/
const nonConsentEN=/\b(?:not|never|cannot|neither|without|is no|means no|(?:is|does|did|ca|do|was|have)n['’]t)\b/i
function approvalChanged(text) {
  if (promisedEN.test(text) || !consentEN.test(text) || !contingentEN.test(text)) return true
  // "Before I approve, deploy" is different from "Don't deploy before
  // I approve" and "I must approve before you deploy".
  const before=/\bbefore\b/i.exec(text)
  if (before && consentEN.test(text.slice(before.index))) {
    const prefix=text.slice(0,before.index)
    if (!nonConsentEN.test(prefix) && !/\b(?:avoid|hold off|wait|no|refrain)\b/i.test(prefix)) return true
  }
  return false
}
const retractionZH=/撤回(?:我(?:上条|之前|刚才)|刚才(?:这|那|说)|的是我(?:上条|之前|刚才)|上一?条(?:消息|要求|指令))/
const retractionEN=/\b(?:retract\w*|withdr(?:aw|ew)\w*|tak(?:e|ing) back|took back|disregard|scratch|ignore|unsay|rescind\w*|cancel\w*)\b/i

// Compare only explicit one-sided contrasts. "The new file and the old
// one" needs alignment, which a presence check cannot provide.
function sign(s,a,b) {return Number(a.test(s))-Number(b.test(s))}
const axes=[
  [/左(?:边|侧|方|面|手边)|向左/,/右(?:边|侧|方|面|手边)|向右/,
    /\b(?:the left|left[- ](?:side|button|panel|margin|column|edge|hand)|to the left)\b/i,
    /\b(?:the right|right[- ](?:side|button|panel|margin|column|edge|hand)|to the right)\b/i],
  [/旧的?|老版本|早先的/,/(?<!更|刷|重)新(?:版|的|文件|稿|配置|按钮|格式|草稿|记录|分支|路径|目录)/,
    /\b(?:old|older|previous|earlier|legacy|original)\b/i,/\b(?:new|newer|latest)\b/i],
  [/至少|最少|不少于|不低于/,/最多|至多|不多于|不超过/,
    /\b(?:at least|no (?:less|fewer) than|minimum of|or more)\b/i,/\b(?:at most|no more than|up to a maximum of|maximum of|or less|or fewer)\b/i]
]
function contradiction(zh,en) {
  for (const [a,b,c,d] of axes) if (sign(zh,a,b)*sign(en,c,d)<0) return 'direction'
  // Only test outcomes in a test/build context. Exclude explicit inversion
  // ("did not fail") close to the predicate in either language.
  if (/测试|检查|构建|编译|校验|验证/.test(zh) && /\b(?:tests?|checks?|builds?|compil\w*|validation)\b/i.test(en) &&
      !/(?:没有|并非|没|未|不)(?:能|曾|成功|全部|完全)?(?:通过|失败|成功)/.test(zh) &&
      !/(?:\b(?:no|not|never|none|without)|n['’]t)\b[^,;.]{0,18}\b(?:pass|fail|succeed|success)/i.test(en)) {
    const a=sign(zh,/通过|成功/,/失败/)
    const b=sign(en,/\b(?:pass(?:es|ed)?|succeed\w*|successful)\b/i,/\bfail(?:s|ure|ed)?\b/i)
    if (a*b<0) return 'status'
  }
}
const gated=/只有[^。！？]{1,120}才(?:可以|能|可|允许|会|去)?(?:发布|提交|合并|部署|执行|上线|修改|删除|推送|覆盖|继续|开始|保存|写入|启动)/
const deniedQuestion=/(?:只是|只(?:想|是想)|就)问[^。！？]{0,120}(?:没有|没|并非|不是)(?:叫|让|要|要求|同意|授权|说)/
const missedAction=/\b(?:did not|didn['’]t|have not|haven['’]t|never)\s+(?:delete|remove|change|modify|update|deploy|publish|push|overwrite|run|execute|send|submit|merge)\b/i
const assertedAction=/(?:^|[，；,;])\s*(?:我(?:们)?|代码|文件)?(?:已经?|刚刚?)?(?:删(?:除)?|移除|改|修改|更新|发布|部署|推送|覆盖|运行|执行|发送|提交|合并)(?:了|过|完毕|完成)/

export function conflict(source,target,to) {
  const src=source.trim(), out=target.trim()
  const issue=to==='zh'?contradiction(out,src):contradiction(src,out)
  if (issue) return issue
  if (to==='zh') {
    if (/\b(?:can|could|may|should|shall|would)\s+(?:we|I|you)\b.+\?$/i.test(src) &&
        !/[?？吗呢]|是否|能否|可否|好不好|行不行|可以不|要不要/.test(out)) return 'intent'
    const afterApproval=/\b(?:not|never|cannot)\b.*\b(?:before|until)\s+(?:I\s+(?:agree|approve|confirm)|my\s+approval)\b/i.test(src)
    if (afterApproval && /(?:批准|授权|确认|同意)(?:之|以)?后.{0,6}(?:不|禁止|别|勿)/.test(out)) return 'approval'
    if (missedAction.test(src) && assertedAction.test(out) && !/\b(?:but|however|instead|then|although)\b/i.test(src)) return 'negation'
    if (/\b(?:not|never|cannot|without|nothing)\b|n['’]t\b|\bno (?:files?|tests?|changes?|requests?|data|messages?|commands?|updates?|records?)\b/i.test(src) &&
        !negZHResponse.test(out) && !(afterApproval && /(?:批准|授权|确认|同意)(?:之|以)?后再/.test(out))) return 'negation'
    return
  }
  if (explicitQuestionZH.test(src) && !questionEN.test(out)) return 'intent'
  if (deniedQuestion.test(src) && !(/\b(?:ask\w*|question|know|wonder\w*|inquir\w*)\b/i.test(out) && nonConsentEN.test(out))) return 'intent'
  if (gated.test(src) && !contingentEN.test(out) && !/\b(?:only|depend\w*|conditional|prerequisite)\b/i.test(out)) return 'condition'
  if (nonConsentZH.test(src) && !nonConsentEN.test(out)) return 'approval'
  if (approvalZH.test(src) && approvalChanged(out)) return 'approval'
  if (retractionZH.test(src) && !retractionEN.test(out)) return 'retraction'
  const assertion=src.replace(/能不能|要不要|有没有|需不需要|改不改|动不动|应不应该|允不允许|可不可以/g,'')
  if (negZH.test(assertion) && !negEN.test(out)) return 'negation'
  const denied=assertion.split(/(?:不要|不许|不能|不允许|不得|禁止|切勿|别)(?:直接|再|擅自|去|先|随意|自动|立刻|马上)*/).slice(1)
  if (!denied.length || !/\b(?:keep|leave|preserve)\b/i.test(out)) return
  for (const [verb,english] of prohibitions) {
    if (!denied.some(t=>t.search(verb)===0)) continue
    const clauses=out.split(/(?:[,;]|\b(?:but|then|and)\b)\s*/i)
    if (clauses.some(t=>t.search(english)===0) && !/\b(?:never|not|no|without|avoid|stop|cannot)\b|n['’]t\b/i.test(out)) return 'negation'
  }
}
