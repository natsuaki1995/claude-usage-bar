# claude-usage-bar

在 Claude 桌面端 Code 页的输入框上沿，居中常驻一行灰色的用量信息，没有底色，跟输入框融在一起：

```
输入 5.6M · 输出 12.6k · 缓存命中 100% · 上下文 21% · 5h额度 17% · 周额度 9%
```

- **输入 / 输出**：本会话累计的 token（输入含缓存读取和缓存写入），主循环和子代理的每次模型请求都算，请求一结束就更新。
- **缓存命中**：缓存读取 ÷ 全部输入。
- **上下文**：当前上下文窗口占用。
- **5h额度 / 周额度**：5 小时、7 天额度已用百分比（接口有数据时才显示）。

A Claude Code mod that shows this session's token usage, cache hit rate, context usage, and 5-hour and weekly limits as one dim, centered line on the top edge of the message box in the Claude desktop app's Code tab.

## 安装 / Install

在终端里的 Claude Code 输入：

```
/plugin install usage --marketplace natsuaki1995/claude-usage-bar
```

然后按 `y` 添加插件市场，再选择安装范围（一般选 user）。

也可以在命令行里运行：

```
claude plugin install usage --marketplace natsuaki1995/claude-usage-bar
```

装好后新开一个会话生效。

## 说明

- 只在桌面端 Code 页显示；这一位置桌面端统一使用等宽字体。
- 用量统计从会话开始（或 mod 加载）时算起，存在 mod 自己的存储里，按会话分开。
- 统计写法参考了 [BingXing-ai/claude-desk-pet](https://github.com/BingXing-ai/claude-desk-pet)（MIT）里的状态栏部分。
- 非 Anthropic 官方作品。
