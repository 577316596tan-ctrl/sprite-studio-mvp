const {
  PRESET_STYLES,
  PROMPT_STYLE_EXTRACTOR,
  PROMPT_CHARACTER_EXTRACTOR
} = require('../lib/prompts');
const { getConfig, callArkVLM, sendJson, readJsonBody } = require('../lib/ark');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Method Not Allowed' });
  }

  try {
    const body = await readJsonBody(req);
    const {
      characterImage,
      styleMode = 'preset', // 'preset' | 'custom'
      presetId = 'watercolor',
      styleImage = null,
      userApiKey = '',
      inviteCode = ''
    } = body;

    if (!characterImage) {
      return sendJson(res, 400, { error: '请先上传角色原图' });
    }
    if (styleMode === 'custom' && !styleImage) {
      return sendJson(res, 400, { error: '自定义画风模式请先上传画风参考图' });
    }

    const cfg = getConfig(userApiKey, inviteCode);
    const startMs = Date.now();

    // 并行双分支解耦执行：Step 1A（画风提取） + Step 1B（角色锚点 & 附加物识别）
    const tasks = [
      callArkVLM({
        cfg,
        promptText: PROMPT_CHARACTER_EXTRACTOR,
        imageDataUrl: characterImage
      })
    ];

    if (styleMode === 'custom') {
      tasks.push(
        callArkVLM({
          cfg,
          promptText: PROMPT_STYLE_EXTRACTOR,
          imageDataUrl: styleImage
        })
      );
    }

    const results = await Promise.all(tasks);
    const charRes = results[0].parsed || {};
    let styleRes;
    if (styleMode === 'custom') {
      styleRes = results[1].parsed || {};
    } else if (styleMode === 'same') {
      styleRes = {
        style_prompt: '（同画风差分模式：100% 沿用角色原图画风与质感）',
        negative_style: '无外围白色柔光雾气或光晕'
      };
    } else {
      const preset = PRESET_STYLES[presetId] || PRESET_STYLES.watercolor;
      styleRes = {
        style_prompt: preset.style_prompt,
        negative_style: preset.negative_style
      };
    }

    const detectedItems = Array.isArray(charRes.detected_items)
      ? charRes.detected_items
          .filter((x) => x && typeof x.label === 'string' && x.label.trim())
          .map((x) => ({
            label: x.label.trim(),
            type: x.type === 'companion' ? 'companion' : 'prop',
            keep: Boolean(x.default_keep)
          }))
      : [];

    sendJson(res, 200, {
      ok: true,
      elapsedMs: Date.now() - startMs,
      character_anchor: charRes.character_anchor || '',
      detected_items: detectedItems,
      style_prompt: styleRes.style_prompt || '',
      negative_style: styleRes.negative_style || ''
    });
  } catch (err) {
    sendJson(res, err.statusCode || 500, {
      error: err.message || '并行解析失败，请稍后重试'
    });
  }
};
