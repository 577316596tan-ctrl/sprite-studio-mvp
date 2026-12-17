import {
  PRESET_STYLES,
  PROMPT_STYLE_EXTRACTOR,
  PROMPT_CHARACTER_EXTRACTOR,
  getCfConfig,
  callArkVLM,
  jsonResponse
} from './_shared.js';

export async function onRequestPost({ request, env }) {
  try {
    const body = await request.json();
    const {
      characterImage,
      styleMode = 'preset',
      presetId = 'watercolor',
      styleImage = null,
      userApiKey = '',
      inviteCode = ''
    } = body;

    if (!characterImage) return jsonResponse({ error: '请先上传角色原图' }, 400);
    if (styleMode === 'custom' && !styleImage) return jsonResponse({ error: '自定义画风请先上传画风图' }, 400);

    const cfg = getCfConfig(env, userApiKey, inviteCode);
    const startMs = Date.now();
    const tasks = [callArkVLM({ cfg, promptText: PROMPT_CHARACTER_EXTRACTOR, imageDataUrl: characterImage })];
    if (styleMode === 'custom') {
      tasks.push(callArkVLM({ cfg, promptText: PROMPT_STYLE_EXTRACTOR, imageDataUrl: styleImage }));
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
      const p = PRESET_STYLES[presetId] || PRESET_STYLES.watercolor;
      styleRes = { style_prompt: p.style_prompt, negative_style: p.negative_style };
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

    return jsonResponse({
      ok: true,
      elapsedMs: Date.now() - startMs,
      character_anchor: charRes.character_anchor || '',
      detected_items: detectedItems,
      style_prompt: styleRes.style_prompt || '',
      negative_style: styleRes.negative_style || ''
    });
  } catch (err) {
    return jsonResponse({ error: err.message || '并行解析失败' }, err.status || 500);
  }
}
