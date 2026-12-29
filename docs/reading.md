# 哪些位置有中文

[首页](../README.md) · [试用与隐私](use.md) · [验证记录](verification.md)

## 把注意力留给正在做的事

口述经常跟着思路走。第一句讲动效，第二句补一句“按钮别动”，第三句可能马上纠正“刚才指的是右边那个”。默认不弹确认卡、不改听写结果。翻译完成后只提交最终全文匹配的英文。前一条要先被接受，后一句才可以沿用它的主题。临发前想看英文，按 F9。提前计划核对下一句仍可单独输入 `/zh check`，命令后面不要跟原稿。

新版本用 [ui.key](https://github.com/anthropics/claude-code/blob/v2.1.337/mods/types/claude-code.d.ts#L5886-L5908) 接 F9。按键只有 50 毫秒预算。先把确认保护打开，再在单独事件中读取草稿、请求翻译、复查全文和主题，结果画在 [AbovePrompt](https://github.com/anthropics/claude-code/blob/v2.1.337/mods/types/claude-code.d.ts#L15319-L15368)。在原生问答、菜单、搜索和部分组合键里按键事件不会送到插件。只有看见核对结果才能认为这次按键生效。宿主有权折叠、裁剪或跳过绘制。

阅读时先看中文。需要对照就用 `/zh both`，原来的代码块和 diff 保留一份。相邻的翻译行组成一组，空行将组隔开。表格把中文和英文分别排成完整的一张表，标题、列和分隔线要一起保留。行数或换行符对不齐时保留完整的两份文本。回到中文用 `/zh zh`，只看原文用 `/zh en`。切换会重新排版，已缓存同一行的中文可以复用。

## 等待时刚好遇到一个词

下面是显示示意。计时和用量仍由原生组件绘制。在 [2.1.337 临时副本](evidence/surfaces.txt)中，110 列和 100 列能看到短释，60 列时退回原生动词。

```text
Cogitating…  深思     (12s · 300 tokens)
```

不用盯着看。稍后输入 `/zh words`，刚才的几个词会按最近出现的顺序列出。例如

```text
Cogitating  深思        cogitate on a problem · 深思一个问题（偏正式）
Clauding    克劳德中    俏皮造词 · 把 Claude 的名字当动词
Mulling     琢磨        mull over a proposal · 仔细考虑一项提议
```

这些词是 CC 的趣味表达。看到 `Baking` 不能据此判断它在构建项目，`Deliberating` 也不说明某个思考阶段的实际进度。短释只取一个常见义项，部分词补充搭配、语体或另一种含义。俏皮用法可供辨认。没有打卡、考试词频排名、自动背词或强行更换原词。

- 只在中文或双语模式下，给明确识别的原生状态词补释义。优先保留当前操作、时间和用量。临时状态覆盖动词时只匹配少量固定提示，不用被盖住的词猜状态。
- 最近六个不同的已识别动词仅在插件会话内存去重。滚动旧的耗时行不会改变顺序。`/zh off`、切换会话或退出清空。回看结果标为只供显示，CC 对命令和终端记录的处理由宿主决定。它不是隐私保险箱。
- 在有尺寸信息且宽度至少为 72 列时添加状态短释和菜单提示。更窄的窗口只显示原生英文，遇过的已知状态词仍可回看。缺少尺寸时不猜测。词表外的词不收集、不发给翻译服务。
- 整个插件不接管用户自定义状态栏。它可能包含路径、费用、超链接和终端颜色。已知页脚模式用中文，快捷键旁只追加很短的释义。原生选择、按键和指令仍由 CC 解释。

## 交互边界

下表写的是实现范围。0.4.0 已在真实临时客户端验证写完再核对、状态词、词表回看、常用命令提示、Bash 权限附注和选择框。各工具、所有菜单和所有终端尺寸尚未穷举。

| 位置 | 处理方式 | 保留原样 |
|---|---|---|
| 普通对话、主回复、阶段进度 | 默认中文。长文有条件先给一个校验过的完整段落前缀 | 原始英文会话正文、标识符、字面量 |
| 明确可见的摘要 | 限最近主回复相同 ID 和明确的摘要标记 | 不观察隐藏推理、工具流或任意历史 |
| `/model`、`/config`、`/resume` 等 | 常用内置命令的菜单行加“模型”“设置”“恢复会话”等提示 | 命令名、排序、匹配、描述和动作。设置内部、模型选择器、会话列表、罕用及第三方命令仍是原生界面 |
| 原生状态词、耗时和快捷键 | 本地短释，原生英文动词可见。快捷键用尾注 | 动画、时长、按键和用户自定义内容 |
| 询问选择框 | 自然语言可送译，题意和选项说明用中文，双语模式补回英文描述 | 问题键、标签、ID、多选和预览。自填答复原样进入工具结果，中文也一样 |
| 授权和警告 | 已知工具在原生权限框上方提示核对重点。少量完全匹配的状态通知补中文 | 原始命令、路径、主体、范围、理由、警告、按钮和确认动作。未知情况只保留原文。原生全屏布局可能没有地方显示附注 |
| 工具、代码、路径、错误、附件 | 在自然语言解释中可译周围说明 | 不改项目、程序输出、diff、实际文件名或文件内容。用反引号包住复杂字面量最稳妥 |

## 实现依据

- [官方命令说明](https://code.claude.com/docs/en/commands)区分了开新会话与压缩现有上下文。因此 `/clear` 提示“新会话”，`/compact` 提示“压缩上下文”。插件不修改 [language 设置](https://code.claude.com/docs/en/settings-reference#language)，它还会影响模型回复、内置听写和自动会话标题。
- 在 2.1.337 的公开类型中，[Spinner 和 TurnDuration](https://github.com/anthropics/claude-code/blob/b7726e05be241ee866a4f396997003165854854e/mods/types/claude-code.d.ts#L15416-L15499) 可以沿用原生词和动画。[PromptHint](https://github.com/anthropics/claude-code/blob/v2.1.337/mods/types/claude-code.d.ts#L15577-L15633) 的 `tail` 可以保留原生交互元素。[CommandRow](https://github.com/anthropics/claude-code/blob/v2.1.337/mods/types/claude-code.d.ts#L16005-L16034) 和 [Ask](https://github.com/anthropics/claude-code/blob/v2.1.337/mods/types/claude-code.d.ts#L14965-L15022) 只能在对应位置加说明。菜单可能标出插件身份，屏幕阅读器、拥挤或全屏界面可能只保留原生内容。
- [本地词表](../mod/hooks/lexicon.mjs) 有 200 个词形，含拼写变体和完成式。参考 [beingcognitive 的历史清单](https://github.com/beingcognitive/claude-code-spinner/tree/ca0f82657edf9acfc6780a3f6b8febd16269748a/versions/2.1.185) 和[许可](https://github.com/beingcognitive/claude-code-spinner/blob/ca0f82657edf9acfc6780a3f6b8febd16269748a/LICENSE)。取历史词形作参考，未运行第三方提取脚本，也没有修改 CC 的词库。它无法代表所有版本的原生词表。
- 释义和用例为本项目编写。抽查了 Cambridge Dictionary 的 [cogitate](https://dictionary.cambridge.org/dictionary/english/cogitate)、[mull over](https://dictionary.cambridge.org/dictionary/english/mull-over)、[ruminate](https://dictionary.cambridge.org/dictionary/english/ruminate) 和 [peruse](https://dictionary.cambridge.org/dictionary/english/peruse)。未逐项做专业辞书校审。
- [界面适配](../mod/hooks/surfaces.mjs) 不引入 API 请求、定时器或额外刷新。测试见[离线模拟](../tests/surfaces.test.mjs)和[终端夹具](../lab/paint.mjs)。`/zh en` 暂停这些注释，仍翻译普通输入。`/zh off` 停止输入和显示转换。
