const { PROMPT_ACTION_EXPANDER, CAMERA_ANGLE_RULES } = require('../lib/prompts');
const { getConfig, callArkVLM, sendJson, readJsonBody } = require('../lib/ark');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Method Not Allowed' });
  }

  try {
    const body = await readJsonBody(req);
    const { rawInput = '', cameraAngle = 'auto', userApiKey = '', inviteCode = '' } = body;

    if (!rawInput.trim()) {
      return sendJson(res, 400, { error: '请先输入一句歌词、情绪或简单动作想法' });
    }

    const cfg = getConfig(userApiKey, inviteCode);
    const startMs = Date.now();
    const angleRule = CAMERA_ANGLE_RULES[cameraAngle] || '';
    const anglePrompt = angleRule ? `\n用户指定镜头机位要求（务必严格遵守）：${angleRule}` : '';
    const promptText = `${PROMPT_ACTION_EXPANDER}${anglePrompt}\n\n用户输入：“${rawInput.trim()}”`;
    const resVlm = await callArkVLM({ cfg, promptText });

    sendJson(res, 200, {
      ok: true,
      elapsedMs: Date.now() - startMs,
      action_prompt: resVlm.parsed?.action_prompt || ''
    });
  } catch (err) {
    sendJson(res, err.statusCode || 500, {
      error: err.message || '动作扩写失败，请稍后重试'
    });
  }
};
