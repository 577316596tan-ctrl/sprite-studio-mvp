import { PROMPT_ACTION_EXPANDER, getCfConfig, callArkVLM, jsonResponse } from './_shared.js';

export async function onRequestPost({ request, env }) {
  try {
    const body = await request.json();
    const { rawInput = '', userApiKey = '', inviteCode = '' } = body;
    if (!rawInput.trim()) return jsonResponse({ error: '请先输入歌词、情绪或简单动作想法' }, 400);

    const cfg = getCfConfig(env, userApiKey, inviteCode);
    const startMs = Date.now();
    const resVlm = await callArkVLM({
      cfg,
      promptText: `${PROMPT_ACTION_EXPANDER}\n\n用户输入：“${rawInput.trim()}”`
    });
    return jsonResponse({
      ok: true,
      elapsedMs: Date.now() - startMs,
      action_prompt: resVlm.parsed?.action_prompt || ''
    });
  } catch (err) {
    return jsonResponse({ error: err.message || '动作扩写失败' }, err.status || 500);
  }
}
