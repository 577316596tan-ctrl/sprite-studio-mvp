const { assembleSeedreamPrompt } = require('../lib/prompts');
const {
  getConfig,
  consumeServerQuota,
  callSeedream,
  sendJson,
  readJsonBody
} = require('../lib/ark');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Method Not Allowed' });
  }

  try {
    const body = await readJsonBody(req);
    const {
      characterImage,
      styleImage = null,
      useDualRef = true,
      sameStyleDiff = false,
      unlockEyeForExpression = false,
      cameraAngle = 'auto',
      character_anchor = '',
      action_prompt = '',
      style_prompt = '',
      negative_style = '',
      extra_instructions = '',
      keep_items = [],
      remove_items = [],
      size = '2K',
      transparent = true,
      userApiKey = '',
      inviteCode = ''
    } = body;

    if (!characterImage) {
      return sendJson(res, 400, { error: '请先上传角色原图' });
    }

    const cfg = getConfig(userApiKey, inviteCode);
    consumeServerQuota(cfg);

    const hasStyleRef = Boolean(!sameStyleDiff && useDualRef && styleImage);
    const finalPrompt = assembleSeedreamPrompt({
      character_anchor,
      action_prompt,
      style_prompt,
      negative_style,
      extra_instructions,
      keep_items,
      remove_items,
      has_style_ref: hasStyleRef,
      same_style_diff: Boolean(sameStyleDiff),
      unlock_eye_for_expression: Boolean(unlockEyeForExpression),
      camera_angle: cameraAngle,
      transparent
    });

    const images = hasStyleRef ? [characterImage, styleImage] : [characterImage];
    const result = await callSeedream({
      cfg,
      prompt: finalPrompt,
      images,
      size,
      transparent
    });

    sendJson(res, 200, {
      ok: true,
      imageDataUrl: result.imageDataUrl,
      elapsedMs: result.elapsedMs,
      width: result.width,
      height: result.height,
      hasAlpha: result.hasAlpha,
      sizeBytes: result.sizeBytes,
      finalPrompt,
      usedDualRef: hasStyleRef,
      remainingQuota: cfg.usingUserKey ? null : Math.max(0, cfg.remainingQuota - 1)
    });
  } catch (err) {
    sendJson(res, err.statusCode || 500, {
      error: err.message || '立绘生成失败，请稍后重试'
    });
  }
};
