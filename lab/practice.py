"""Small bilingual fixture, only used in the disposable hands-on session."""
from pathlib import Path
import json

MOTION='把刚才那个动画再做轻盈一点，别改变交互逻辑。'
COLORS='还有之前的配色不要动。'
BUTTON='等等，那个按钮可以保留原来的大小。'
FIRST=MOTION+COLORS
# Only in the lab. Every choice has an example in the local glossary.
WORDS=['Cogitating','Mulling','Ruminating','Tinkering','Percolating','Pondering',
       'Deliberating','Contemplating','Crystallizing','Flummoxing','Elucidating','Perusing']
PATH='/work/卡片.css'
INTRO='I will look at how the card comes to rest.'
IDEA='I would shorten the slide and let the card settle without bouncing back.'
UNCHANGED='The interaction logic and the original colors stay the same.'
SIZE='I will keep the original button size, too.'
HELLO='Hello! Try the animation example.'
HELP='This offline demo only understands the sample prompts.'
CSS='''\x60\x60\x60css
.card { transition: transform 180ms ease-out; }
\x60\x60\x60'''
PAIRS={
    MOTION:'Make that animation from earlier feel a little lighter without changing the interaction logic.',
    COLORS:'Also, do not change the original color scheme.',
    BUTTON:'Wait, that button can stay at its original size.',
    INTRO:'我先看看卡片是怎么停下来的。',
    IDEA:'我会缩短滑动的距离，让卡片轻轻停稳，不再回弹。',
    UNCHANGED:'交互逻辑和原来的配色都不变。',
    SIZE:'按钮也会保留原来的大小。',
    '你好':'Hello','你好。':'Hello.','你好！':'Hello!',
    '谢谢':'Thanks','谢谢。':'Thanks.','谢谢！':'Thanks!',
    '继续':'Continue','继续。':'Continue.',
    'You are welcome.':'不客气。',
    HELLO:'你好！试试动画示例吧。',
    HELP:'离线演示只识别示例语句，请试试下方的快捷键。',
    'I received your selection.':'已收到你的选择。',
    'You chose blue.':'你选了蓝色。','You chose teal.':'你选了青色。',
    'The permission check is over.':'这次权限确认已结束。',
    'The current color scheme stays the same.':'原来的配色保持不变。'
}

def install(dictionary):
    dictionary.update(PAIRS)
    # A dictated fragment may arrive without its final punctuation.
    for key,value in list(dictionary.items()):
        if key.endswith('。'):dictionary.setdefault(key[:-1],value)
    Path(PATH).write_text('.card { transition: transform 180ms ease-out; }\n')
    Path('/tmp/words.json').write_text(json.dumps({'spinnerVerbs':{'mode':'replace','verbs':WORDS}}))

def response(req,text,blocks):
    """Only recognize fixed phrases. No upstream and no shell interpolation."""
    from gateway import EN,ANSWER,DICT,FOLLOW,SECOND
    if '[tool_result]' in text:
        last=next((b for m in reversed(req.get('messages',[])) if m['role']=='assistant'
                   for b in reversed(m['content'] if isinstance(m['content'],list) else [])
                   if b.get('type')=='tool_use'),{})
        if last.get('name')=='AskUserQuestion':
            if 'Blue' in text:return ['You chose blue.']
            if 'Teal' in text:return ['You chose teal.']
            return ['I received your selection.']
        if last.get('name')=='Bash':return ['The permission check is over.']
        if last.get('name')=='Read' and last.get('input',{}).get('file_path')==PATH:
            body=IDEA+'\n'+UNCHANGED
            # The queued instruction can be a separate content block or
            # message, not the last user text returned by the harness.
            history=json.dumps(req['messages'],ensure_ascii=False)
            recent=history.rsplit(PAIRS[MOTION],1)[-1].rsplit(EN,1)[-1]
            if PAIRS[BUTTON] in recent or DICT[FOLLOW] in recent:body+='\n'+SIZE
            return [body+'\n\n'+CSS]
        return blocks
    if PAIRS[MOTION] in text or EN in text:
        return [INTRO,('Read',{'file_path':PATH})]
    if PAIRS[BUTTON] in text or DICT[FOLLOW] in text:return [SIZE]
    if PAIRS[COLORS] in text or DICT[SECOND] in text:return ['The current color scheme stays the same.']
    if blocks!=[ANSWER]:return blocks
    if 'Hello' in text or text.strip().lower()=='hi':return [HELLO]
    if 'Thanks' in text:return ['You are welcome.']
    if 'Continue' in text:return [IDEA]
    return [HELP]
