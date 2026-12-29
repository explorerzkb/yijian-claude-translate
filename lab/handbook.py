"""A local, static reader. It has no handle to the cage or its input pipe."""
from functools import lru_cache
from pathlib import Path
import re,unicodedata

def width(text):
    return sum(1+(unicodedata.east_asian_width(c) in 'WF') for c in text)

@lru_cache(maxsize=1)
def source():
    path=Path(__file__).resolve().parent.parent/'使用说明.md'
    if path.is_symlink() or path.stat().st_size>32768:raise ValueError('unexpected guide')
    raw=path.read_text(encoding='utf-8').replace('\u3000','  ')
    if any(not c.isprintable() and c!='\n' for c in raw):raise ValueError('control in guide')
    return raw.replace('**','').replace(chr(96),'')

def wrap(text,columns):
    # Keep short Latin words and key names together. Each line uses cell
    # widths, not a count of Unicode code points.
    row=''
    cells=0
    for word in re.findall(r'(?:[a-zA-Z0-9_./+~-]+|.)[，。！？、”’）】]*',text):
        for token in ([word] if width(word)<=columns else list(word)):
            n=width(token)
            if cells+n>columns:
                yield row.rstrip()
                row=''
                cells=0
            if not row and token==' ':continue
            row+=token
            cells+=n
    yield row.rstrip()

@lru_cache(maxsize=5)
def pages(w,h):
    space=min(w-4,88)
    inset=' '*((w-space)//2)
    height=h-4
    result=[]
    for section in source().split('\n## ')[1:]:
        title,body=section.split('\n',1)
        rows=[]
        for line in body.strip().splitlines():
            for part in wrap(line,space):
                bright=part.startswith(('F','- F','- /zh','未提交','Queued','只剩英文'))
                rows.append(inset+('\x1b[38;5;222m' if bright else '\x1b[39m')+part if part else '')
        while rows:
            block,rows=rows[:height],rows[height:]
            while rows and not rows[0]:rows.pop(0)
            result.append((title,block))
    return result

def screen(w,h,index):
    sections=pages(w,h)
    index=max(0,min(index,len(sections)-1))
    title,lines=sections[index]
    prefix=' '*((w-min(w-4,88))//2)
    heading='译见   F1   '+str(index+1)+' / '+str(len(sections))
    rows=[prefix+'\x1b[38;5;110m'+heading,
          prefix+'\x1b[1;39m'+next(wrap(title,w-2*len(prefix))),'',*lines]
    rows.extend(['']*(h-len(rows)))
    return [w,h,0,0,0,rows],index

def footer(w):
    return ' ← → 翻页   Esc 返回   F10 退出   任务继续运行' if w>=50 else ' ← → 翻页   Esc 返回'

def move(index,key):
    if key in (b'\x1b[C',b'\x1b[B',b'\x1b[6~',b'\x1bOC',b' '):return index+1
    if key in (b'\x1b[D',b'\x1b[A',b'\x1b[5~',b'\x1bOD'):return max(0,index-1)
    if key==b'\x1b[H':return 0
    return index
