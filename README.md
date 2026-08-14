# A_memorix DeepSeek Harness 适配器

[English](README.en.md)

这是一个独立于 DeepSeek Harness 主仓库的扩展包。它将 Harness 的工具运行时连接到固定 Namespace 的 A_memorix MCP 服务。

bundle 会随着 Harness 插件生命周期启动和停止 `a-memorix mcp` 子进程，将服务工具注册为 `mcp__a-memorix__*`，并向模型追加简短的长期记忆使用规则。它不修改 DeepSeek Harness，也不会把适配器代码加载进 A_memorix 进程。

## 环境要求

- DeepSeek Harness `0.1.0-rc.6` 或兼容版本
- Node.js `^22.19.0` 或 `>=24.0.0`
- Python 3.12 或更高版本
- A_memorix `>=2.0.0a3,<3.0`，并安装 `mcp`、`vector` extra

在启动 DSH 的环境中安装 A_memorix：

```sh
python -m pip install "a-memorix[mcp,vector]>=2.0.0a3,<3.0"
```

标准模式要求配置 OpenAI 兼容的 Embedding 和 Chat Completions 服务。密钥可以来自环境变量，也可以来自只读文件：

```sh
export A_MEMORIX_EMBEDDING_ENDPOINT="https://provider.example/v1"
export A_MEMORIX_EMBEDDING_MODEL="embedding-model"
export A_MEMORIX_EMBEDDING_API_KEY="..."
export A_MEMORIX_EMBEDDING_DIMENSION="1024"
export A_MEMORIX_LLM_ENDPOINT="https://provider.example/v1"
export A_MEMORIX_LLM_MODEL="chat-model"
export A_MEMORIX_LLM_API_KEY="..."
```

`A_MEMORIX_EMBEDDING_DIMENSION` 必须与服务实际返回的维度一致。启动时会发送一次 Embedding 探测和一次短 LLM 探测，验证通过后才向 DSH 注册工具。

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

除上述 Provider 外，适配器不要求额外的专用配置：

| 配置 | 默认值 |
| --- | --- |
| Namespace | `deepseek-harness` |
| 数据目录 | `$DSH_HOME/a-memorix` |
| 自动创建 Namespace | 开启 |
| MCP 断线重连 | 开启，最多尝试10次 |
| 运行模式 | `standard` |
| Provider、向量池或首次连接失败 | 阻止启动 |

每个 Namespace 的关系抽取、关系向量、段落向量、稀疏检索、Episode 和画像功能默认开启。标准模式要求元数据、稀疏索引、图存储、Embedding、LLM、段落向量池和关系向量池全部就绪。运行期间 Provider 故障会在 `namespace_health` 中显示降级原因，不会伪装成健康状态。

只有明确接受能力缺失时才使用 `A_MEMORIX_MCP_MODE=degraded`。该模式允许服务在缺少 Provider 或 Faiss 时提供仍可用的元数据、稀疏检索能力，不属于本插件的标准功能保证。

## 环境变量

| 变量 | 用途 |
| --- | --- |
| `A_MEMORIX_COMMAND` | 覆盖 `a-memorix` 可执行文件 |
| `A_MEMORIX_NAMESPACE` | 覆盖固定 Namespace |
| `A_MEMORIX_DATA_DIR` | 覆盖持久化数据目录 |
| `A_MEMORIX_CONFIG` | 指定 A_memorix TOML 配置文件 |
| `A_MEMORIX_MCP_MODE` | 选择 `standard` 或显式降级的 `degraded` |
| `A_MEMORIX_MCP_PROBE_LLM` | 是否在启动时探测 LLM，默认开启 |
| `A_MEMORIX_EMBEDDING_ENDPOINT` | OpenAI 兼容 Embedding 地址 |
| `A_MEMORIX_EMBEDDING_MODEL` | Embedding 模型 |
| `A_MEMORIX_EMBEDDING_API_KEY` | Embedding 密钥，不进入配置输出 |
| `A_MEMORIX_EMBEDDING_API_KEY_FILE` | Embedding 密钥文件，可替代环境密钥 |
| `A_MEMORIX_EMBEDDING_DIMENSION` | 实际向量维度，默认1024 |
| `A_MEMORIX_LLM_ENDPOINT` | OpenAI 兼容 Chat Completions 地址 |
| `A_MEMORIX_LLM_MODEL` | 文本生成模型 |
| `A_MEMORIX_LLM_API_KEY` | LLM 密钥，不进入配置输出 |
| `A_MEMORIX_LLM_API_KEY_FILE` | LLM 密钥文件，可替代环境密钥 |
| `A_MEMORIX_LOG_LEVEL` | 设置 A_memorix 日志级别 |
| `A_MEMORIX_LOG_FORMAT` | 选择 `json` 或 `text` 日志格式 |

每个适配器实例始终绑定一个 Namespace。需要隔离时，应使用另一个 DSH profile，或者复制配置行并指定不同 Namespace，不能通过模型工具参数动态切换。

## 可用功能

固定 Namespace MCP 服务目前提供单条写入、批量写入、混合及语义检索、直接读取、按记忆删除、按来源创建删除任务、查询任务和 Namespace 健康检查。标准写入会同步维护元数据、稀疏索引、段落向量、实体关系图和关系向量；删除会清理这些存储中的对应数据。DeepSeek Harness 会为工具添加 `mcp__a-memorix__` 前缀。

当前版本由模型根据工具描述和提示规则决定何时检索、写入，并不会静默归档每一条会话消息。确定性的自动召回、自动归档需要接入 Harness 的持久化会话事件，后续应作为可配置策略层加入，而不是隐藏在 MCP 传输层中。

## 许可证

适配器 bundle 使用 MIT 许可证。A_memorix 作为独立软件按 AGPL-3.0-only 分发，DeepSeek Harness 按其自身许可证独立分发。
