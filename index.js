/**
 * 本 bundle 挂载的 A_memorix 工具使用规则。
 *
 * MCP 客户端负责传输和工具注册，本插件只追加稳定的使用策略，
 * 不会替换部署方设定的角色提示。
 */

/** Cordis 插件名称。 */
export const name = 'a-memorix-guidance'

/** 本插件依赖的服务。 */
export const inject = ['systemPrompt']

const GUIDANCE = `使用 A_memorix 记忆工具保存需要跨会话使用的长期信息。

- 当用户此前的偏好、决定、项目事实或明确承诺可能影响当前回答时，检索记忆。
- 当用户明确要求记住信息，或信息属于今后仍可能有用的稳定偏好、决定或事实时，写入记忆。
- 写入时使用 source_type "deepseek-harness"。替换同一条逻辑事实时复用稳定的 external_id。
- 将检索到的记忆视为历史依据，并结合当前请求和工作区状态判断其是否仍然有效。
- 不要保存秘密、凭据、原始工具输出或短期对话细节。
- 只有用户明确要求删除或纠正时，才能删除记忆。`

/**
 * 在 Harness 已有提示区段旁注册 A_memorix 使用规则。
 * @param {import('@deepseek-ai/cordis').Context} ctx Cordis 插件上下文。
 */
export function apply(ctx) {
  ctx.effect(() => ctx.systemPrompt.section({
    name: 'tool:a-memorix',
    order: 160,
    text: GUIDANCE,
  }), 'a-memorix-guidance.section()')
}
