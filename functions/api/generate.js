import { assembleSeedreamPrompt, getCfConfig, callSeedream, jsonResponse } from './_shared.js';

export async function onRequestPost({ request, env }) {
  try {
    const body = await request.json();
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

    if (!characterImage) return jsonResponse({ error: '请先上传角色原图' }, 400);

    const cfg = getCfConfig(env, userApiKey, inviteCode);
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
    const result = await callSeedream({ cfg, prompt: finalPrompt, images, size, transparent });

    return jsonResponse({
      ok: true,
      imageDataUrl: result.imageDataUrl,
      elapsedMs: result.elapsedMs,
      width: result.width,
      height: result.height,
      hasAlpha: result.hasAlpha,
      sizeBytes: result.sizeBytes,
      finalPrompt,
      usedDualRef: hasStyleRef
    });
  } catch (err) {
    return jsonResponse({ error: err.message || '立绘生成失败' }, err.status || 500);
  }
}
