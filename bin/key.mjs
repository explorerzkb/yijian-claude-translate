import fs from 'node:fs'
import path from 'node:path'
import {createHash,randomUUID} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import {endpoint} from '../mod/core/provider.mjs'

export function clean(value, official) {
  const token=value.trim().replace(/\p{Script=Han}/gu,'')
  if (!/^[!-~]+$/.test(token) || (official && !/^sk-[a-zA-Z0-9_-]+$/.test(token))) {
    throw Error('Invalid format')
  }
  return token
}
if (import.meta.url===pathToFileURL(process.argv[1]).href) {
  let temp
  try {
    const dir=process.argv[2]
    const st=fs.lstatSync(dir)
    if (!st.isDirectory() || st.uid!==process.getuid() || (st.mode&0o077)) throw Error()
    const url=endpoint(JSON.parse(fs.readFileSync(path.join(dir,'config.json'),'utf8')))
    if (url.protocol!=='https:') throw Error()
    const key=clean(fs.readFileSync(0,'utf8'),url.hostname==='api.deepseek.com')
    const file=createHash('sha256').update(JSON.stringify(url.href)).digest('hex')+'.key'
    temp=path.join(dir,randomUUID()+'.tmp')
    fs.writeFileSync(temp,key,{mode:0o600,flag:'wx'})
    fs.renameSync(temp,path.join(dir,file))
    console.error('已移除汉字并保存到当前配置。未联网验证。')
  } catch {
    if (temp) fs.rmSync(temp,{force:true})
    console.error('无法保存，请检查配置目录、HTTPS 地址和密钥格式。')
    process.exitCode=1
  }
}
