/**
 * Model guidance for the A_memorix tools mounted by this bundle.
 *
 * The MCP client owns transport and tool registration. This plugin only adds
 * stable usage policy without replacing the deployment persona.
 */

/** Cordis plugin name. */
export const name = 'a-memorix-guidance'

/** Services required by this plugin. */
export const inject = ['systemPrompt']

const GUIDANCE = `Use the A_memorix memory tools for durable information that should remain available across sessions.

- Search memory when earlier preferences, decisions, project facts, or explicit commitments may affect the answer.
- Store information when the user explicitly asks you to remember it, or when it is a stable preference, decision, or fact likely to matter later.
- Use source_type "deepseek-harness" for writes. Reuse a stable external_id when replacing the same logical fact.
- Treat retrieved memories as historical evidence. Reconcile them with the current request and current workspace state.
- Do not store secrets, credentials, raw tool output, or short-lived conversational details.
- Delete memory only when the user clearly requests deletion or correction.`

/**
 * Register A_memorix guidance beside the existing Harness prompt sections.
 * @param {import('@deepseek-ai/cordis').Context} ctx Cordis plugin context.
 */
export function apply(ctx) {
  ctx.effect(() => ctx.systemPrompt.section({
    name: 'tool:a-memorix',
    order: 160,
    text: GUIDANCE,
  }), 'a-memorix-guidance.section()')
}
