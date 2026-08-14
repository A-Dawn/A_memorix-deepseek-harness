# A_memorix DeepSeek Harness 适配器

[English](README.en.md)

这是一个独立于 DeepSeek Harness 主仓库的扩展包。它将 Harness 的工具运行时连接到固定 Namespace 的 A_memorix MCP 服务。

bundle 会随着 Harness 插件生命周期启动和停止 `a-memorix mcp` 子进程，将服务工具注册为 `mcp__a-memorix__*`，并向模型追加简短的长期记忆使用规则。它不修改 DeepSeek Harness，也不会把适配器代码加载进 A_memorix 进程。

## 环境要求

- DeepSeek Harness `0.1.0-rc.6` 或兼容版本
- Node.js `^22.19.0` 或 `>=24.0.0`
- Python 3.12 或更高版本
- A_memorix `>=2.0.0a2,<3.0`，并安装 `mcp` extra

在启动 DSH 的环境中安装 A_memorix：

```sh
python -m pip install "a-memorix[mcp,vector]>=2.0.0a2,<3.0"
```

把 bundle 安装到需要记忆能力的 DSH profile：

```sh
dsh plugin --profile web add a-memorix-deepseek-harness
dsh plugin --profile headless add a-memorix-deepseek-harness
```

npm 包发布前可以安装本地目录或 Git 仓库：

```sh
dsh plugin --profile web add https://github.com/A-Dawn/A_memorix-deepseek-harness.git
```

安装后重新启动相应 profile。如果找不到 `a-memorix` 命令，或者首次 MCP 工具发现失败，profile 会直接报告启动错误，不会在缺少记忆工具的状态下静默运行。

## 默认行为

适配器不要求额外配置即可启动：

| 配置 | 默认值 |
| --- | --- |
| Namespace | `deepseek-harness` |
| 数据目录 | `$DSH_HOME/a-memorix` |
| 自动创建 Namespace | 开启 |
| MCP 断线重连 | 开启，最多尝试10次 |
| 首次连接失败 | 阻止启动 |

每个 Namespace 的功能开关继续采用所安装 A_memorix 核心版本的默认值。在 `2.0.0a2` 中，关系向量、关系抽取策略、双向量池和 metadata-only 降级写入默认开启。向量生成、关系抽取等任务仍然需要 A_memorix 部署提供 Embedding Provider 和 LLM Provider；适配器不会生成或猜测服务凭据。缺少 Provider 时，核心继续提供可用的稀疏检索和元数据能力。

## 环境变量

| 变量 | 用途 |
| --- | --- |
| `A_MEMORIX_COMMAND` | 覆盖 `a-memorix` 可执行文件 |
| `A_MEMORIX_NAMESPACE` | 覆盖固定 Namespace |
| `A_MEMORIX_DATA_DIR` | 覆盖持久化数据目录 |
| `A_MEMORIX_CONFIG` | 指定 A_memorix TOML 配置文件 |
| `A_MEMORIX_LOG_LEVEL` | 设置 A_memorix 日志级别 |
| `A_MEMORIX_LOG_FORMAT` | 选择 `json` 或 `text` 日志格式 |

每个适配器实例始终绑定一个 Namespace。需要隔离时，应使用另一个 DSH profile，或者复制配置行并指定不同 Namespace，不能通过模型工具参数动态切换。

## 可用功能

固定 Namespace MCP 服务目前提供单条写入、批量写入、检索、直接读取、按记忆删除、按来源创建删除任务、查询任务和 Namespace 健康检查。DeepSeek Harness 会为这些工具添加 `mcp__a-memorix__` 前缀。

当前版本由模型根据工具描述和提示规则决定何时检索、写入，并不会静默归档每一条会话消息。确定性的自动召回、自动归档需要接入 Harness 的持久化会话事件，后续应作为可配置策略层加入，而不是隐藏在 MCP 传输层中。

## 许可证

适配器 bundle 使用 MIT 许可证。A_memorix 作为独立软件按 AGPL-3.0-only 分发，DeepSeek Harness 按其自身许可证独立分发。
