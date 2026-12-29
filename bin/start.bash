# Appended by bin/setup after the pinned build and Node paths.
set +x
set -euo pipefail
umask 077
dir=${build%/*}
check() {
  "$node" --input-type=module - "$build" <<'JS'
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import {dirname} from 'node:path'
const build=process.argv[2],dir=dirname(build)
try {
  const {endpoint}=await import(pathToFileURL(build+'/core/provider.mjs'))
  const {versions}=await import(pathToFileURL(build+'/runtime.mjs'))
  function owned(file,folder=false) {
    const s=fs.lstatSync(file)
    if (s.uid!==process.getuid() || s.mode&0o077 || !(folder?s.isDirectory():s.isFile())) throw Error()
  }
  owned(dir,true)
  owned(dir+'/config.json')
  const url=endpoint(JSON.parse(fs.readFileSync(dir+'/config.json','utf8')))
  const key=dir+'/'+createHash('sha256').update(JSON.stringify(url.href)).digest('hex')+'.key'
  for(const file of ['hooks/register.mjs','core/worker.mjs','.claude-plugin/plugin.json'])
    fs.accessSync(build+'/'+file,fs.constants.R_OK)
  console.error('译见 · '+url.href+' · 支持 Linux '+versions.join(' / '))
  if(url.protocol==='https:') {
    if(!fs.existsSync(key))process.exit(3)
    owned(key)
    if(!fs.statSync(key).size)throw Error()
  }
} catch {console.error('请检查译见文件、配置及权限。');process.exit(2)}
JS
}
result=0
check || result=$?
if (( result!=0 && result!=3 )); then echo CONFIG_ERROR >&2; exit "$result"; fi
if [[ ${1:-} == --doctor ]]; then
  echo "插件目录 $build"
  echo '仅检查本地文件，未联网验证或启动客户端。'
  if (( result==3 )); then echo NEED_KEY; exit 3; fi
  echo READY_LOCAL; exit 0
fi
if (( result==3 )) || [[ ${1:-} == --key ]]; then
  if [[ ! -t 0 ]]; then echo 'NEED_KEY · 请在本地终端运行启动器，别把密钥发进聊天。' >&2; exit 3; fi
  echo '需要翻译的文字将直发上方服务，由该服务计费。草稿预译默认关闭。' >&2
  unset secret
  IFS= read -rs -p '输入翻译密钥（不回显，空回车退出） ' secret || exit 3
  echo >&2
  [[ -n $secret ]] || exit 3
  printf '%s' "$secret" | "$node" "$build/bin/key.mjs" "$dir"
  unset secret
  [[ ${1:-} != --key ]] || exit 0
fi
if [[ ${1:-} == --via ]]; then
  shift
  launcher=$1
  shift
  exec "$launcher" --plugin-dir "$build" "$@"
fi
exec claude --plugin-dir "$build" "$@"
