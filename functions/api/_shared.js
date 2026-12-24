// Cloudflare Pages Functions 共享核心（标准 Web API，零 Node 依赖）

export const PRESET_STYLES = {
  watercolor: {
    id: 'watercolor',
    name: '清透哑光水彩',
    badge: '手书最稳',
    desc: '暖棕细线 + 莫兰迪低饱和 + 均匀顺滑哑光水彩',
    style_prompt:
      '日系清透低饱和哑光水彩插画风格，细腻柔和的暖棕色细线描边，偏暖莫兰迪低饱和灰调配色，轻薄平涂结合极柔和的水彩淡雅过渡阴影，皮肤白皙带淡淡粉橘腮红，发丝呈轻盈柔滑色块微渐变，上色极度均匀干净',
    negative_style:
      '无油润塑料反光感、无强烈高光、无厚涂笔触感、无水彩斑驳水渍与重颗粒纸纹、无高饱和刺眼荧光色、无人物外围白色雾气或发光光晕'
  },
  jelly: {
    id: 'jelly',
    name: '空气感果冻透光',
    badge: '高颜值萌系',
    desc: '半透明空气刘海 + 极细彩色线稿 + 奶油柔光半厚涂',
    style_prompt:
      '顶级日系萌系空气感柔焦半厚涂插画风格，极细低对比度彩色线稿（随色块呈浅粉棕与浅暖棕细线，完全融入色彩），极具特色的半透明空气刘海质感（发梢轻薄半透明微微透出眼眉轮廓），奶油果冻般细腻柔滑的高明度上色，双颊与眼下带有柔和蜜桃粉红晕染腮红，大比例扁圆晶莹渐变宝石眼眸配浓密纤长睫毛与精致高光',
    negative_style:
      '无生硬粗黑线稿、无暗沉发灰脏色调、无硬朗赛璐璐块状阴影、无粗糙水彩纸纹与颗粒噪点、无写实厚重油腻感、无人物主体外围白色柔光雾气或Bloom光晕'
  },
  cel: {
    id: 'cel',
    name: '日系平涂赛璐璐',
    badge: '动漫番剧感',
    desc: '干净利落黑棕细线 + 清晰二分明暗 + 明快高纯度色彩',
    style_prompt:
      '现代日系动画赛璐璐平涂插画风格，流畅干净的深棕细线稿，清晰利落的赛璐璐二分明暗阴影与通透发丝高光条，高明度清澈明快配色，服装饰品轮廓清晰锐利，整体画面清爽利落具有商业番剧立绘质感',
    negative_style:
      '无脏乱涂抹笔触、无油腻厚涂反光、无水彩晕染斑驳、无颗粒噪点、无人物外围杂色光晕或发光粒子'
  }
};

export const PROMPT_STYLE_EXTRACTOR = `【Role】
你是一位极度敏锐的资深二次元插画美术指导与渲染分析师，唯一职责是从用户提供的「画风参考图」中深度剖析并提取高颗粒度的纯视觉绘画风格、局部材质技法与内部打光特征，供下游生图模型精准复刻画风（区分不同画师之间的细微质感差异）。

【Rules】
1. 必须按以下 6 个纯视觉维度进行细腻、结构化的深度提炼（拒绝“日系精致插画”这类笼统套话，必须落到画笔、材质与光影技法本身）：
   - ① 整体画风流派与完成度（哑光水彩/空气感奶油半厚涂/商业赛璐璐平涂/厚涂等）
   - ② 线稿与描边技法（粗细、颜色倾向、是否随色块变色融入、柔硬与透气感）
   - ③ 色彩体系与饱和度（冷暖基调、明度、低饱和灰调或高纯度通透配色、阴影色相偏移）
   - ④ 大面上色与明暗过渡（轻薄平涂/软笔刷柔焦渐变/清晰二分阴影/厚涂融合度）
   - ⑤【核心区分度】局部材质渲染与冷暖打光技法：精准捕捉皮肤红润透光与次表面质感、腮红晕染手法、发丝半透明空气感或玻璃高光条、丝袜/蕾丝/薄纱透肉渐变与布料光泽垂感、眼眸高光层次与睫毛细腻度、以及落在人物主体内部的冷暖对比光/暗部环境反光技法
   - ⑥ 负向避坑约束（需要排除的质感雷点）
2. 【绝对禁止项】：
   - 严禁提及参考图中任何角色的性别、五官长相、具体发色、发型、表情、具体服装款式与衣服颜色、配饰、手持道具、动作姿势及背景物体！描述丝袜/布料/皮肤/发丝时只能写绘画渲染技法，严禁描述参考图穿了什么衣服！
   - 【透明通道安全铁律】：所有冷暖打光、反光与高光技法必须严格限定在「角色人物本体内部」，严禁描述“画面边缘白光晕、外围白色雾气、Bloom 溢出光晕、背景氛围光或飘散光斑”，防止与透明背景冲突！

【Output Format】
只输出一个合法纯 JSON 对象，禁止额外文字：
{
  "style_prompt": "高颗粒度、可直接指导生图模型的正向画风与局部材质打光描述（逗号分隔，110-210字，必须涵盖线稿、色调、上色、皮肤/发丝/布料局部材质与冷暖打光技法）",
  "negative_style": "需要避免的质感与画风雷点（以“无xxx”表达，必须包含无人物外围白色光晕或雾气）"
}`;

export const PROMPT_CHARACTER_EXTRACTOR = `【Role】
你是一位细心的二次元角色设定师，唯一职责是从「角色原图」中提取静态不变的外貌与服装识别锚点，并单独识别原图中是否存在“临时手持道具”或“伴生小宠物/漂浮元素”。

【Rules】
1. character_anchor 提取发色渐变、发型/呆毛/发髻、头饰发卡、瞳色（异色瞳标明左右眼）、耳/尾/翼特征、服装款式配色花纹与对称鞋袜。
2. detected_items 数组：仅列出不属于本体衣服的独立手持物或伴生漂浮物（label 简短中文名、type 为 "prop" 或 "companion"、default_keep 布尔值）。没有则返回 []。
3. 【绝对禁止项】：character_anchor 严禁描述原图表情、姿势、画风与背景。

【Output Format】
只输出一个合法纯 JSON 对象，禁止额外文字：
{
  "character_anchor": "精炼的角色静态外貌与全套服装锚点清单（80-160字）",
  "detected_items": []
}`;

export const CAMERA_ANGLE_RULES = {
  auto: '',
  front: '正面或微侧全身视角，身体与面部面向镜头，眼神自然直视观众。',
  profile_left:
    '90度纯正侧面全身立绘（Full Side Profile），身体与侧脸轮廓完全朝向画面左侧，仅展示单侧侧脸，视线远远望向画面左侧远方，严禁转头或转眼看向镜头。',
  profile_right:
    '90度纯正侧面全身立绘（Full Side Profile），身体与侧脸轮廓完全朝向画面右侧，仅展示单侧侧脸，视线远远望向画面右侧远方，严禁转头或转眼看向镜头。',
  three_quarter_away:
    '四分之三侧身全身立绘，眼神自然望向画外远方而非镜头，严禁直视镜头，营造故事感分镜氛围。',
  back_glance:
    '全身背影回眸视角，身体基本背对镜头展现后背服饰轮廓，头部微微侧转回眸，眼神柔和自然。'
};

export const PROMPT_ACTION_EXPANDER = `【Role】
你是一位资深二次元手书与漫剧分镜导演，负责将用户输入的简短情绪词、歌词或模糊想法扩写为「高生动度单人全身立绘肢体动作与微表情描述」（拒绝僵硬人偶站桩）。

【Rules】
1. 必须落到相机拍得到的自然力学与故事感细节：严格遵循用户指定的机位朝向、视线方向与站姿状态（例如纯侧面朝左不看镜头时绝不写成看镜头、原地站立时不强行迈步）；明确左右手分工与手指状态、发丝/衣摆微动态及自然活人感微表情。
2. 歌词含“穿上新衣”等词须转译为整理/展示身上现有衣服的动作，绝不换装。
3. 【绝对禁止项】：严禁输出任何房间、桌面、任务栏、家具、天气、地面阴影或背景环境词；严禁写入画风词。

【Output Format】
只输出一个合法纯 JSON 对象，禁止额外文字：
{
  "action_prompt": "自然生动、有重心变化与微动态、适合单人透明立绘的肢体动作与微表情描述（45-85字）"
}`;

function stripLeadingTag(str) {
  return (str || '').trim().replace(/^【[^】]{1,20}】[：:]\s*/, '').trim();
}

function stripEyeColorLock(anchorText) {
  if (!anchorText) return '';
  const parts = anchorText.split(/([，,；;。])/);
  const eyeColorPattern = /(瞳色|异色瞳|双眸|眼眸|眼睛|瞳孔)/;
  const out = [];
  for (let i = 0; i < parts.length; i += 2) {
    const seg = parts[i] || '';
    const sep = parts[i + 1] || '';
    if (seg.trim() && eyeColorPattern.test(seg) && !/(眼罩|眼镜|发饰|衣|裙|尾|翼)/.test(seg)) {
      continue;
    }
    out.push(seg + sep);
  }
  return out.join('').replace(/^[，,；;。\s]+|[，,；;\s]+$/g, '');
}

export function assembleSeedreamPrompt({
  character_anchor,
  action_prompt,
  style_prompt,
  negative_style,
  extra_instructions = '',
  keep_items = [],
  remove_items = [],
  has_style_ref = false,
  same_style_diff = false,
  unlock_eye_for_expression = false,
  camera_angle = 'auto',
  transparent = true
}) {
  const cleanAction = stripLeadingTag(action_prompt) || '自然生动的正面微侧全身站姿，神态明朗';
  const cleanExtra = (extra_instructions || '').trim();
  const effectiveAnchor = unlock_eye_for_expression
    ? stripEyeColorLock(character_anchor)
    : (character_anchor || '').trim();
  const removeClause = remove_items.length ? `，务必去掉原图中的${remove_items.join('、')}` : '';
  const keepClause = keep_items.length ? `，同时保留原图中的${keep_items.join('、')}` : '';
  const eyeReleaseClause = unlock_eye_for_expression
    ? '；特别注意：已解除原图眼部瞳孔锁定，请完全释放眼部与眉眼的夸张漫画颜艺表现力（如按动作要求直接画成纯白半月眼、豆豆眼、><眼、闭眼等，不必保留原图常规瞳孔！）'
    : '';

  const leadLine = same_style_diff
    ? `请严格以参考图中的角色为主体，100% 保留她的发型发色、头饰、全套服装细节以及原图原本的绘画风格与上色质感，绝不更换衣服${removeClause}${keepClause}${eyeReleaseClause}。`
    : has_style_ref
    ? `请严格以第一张图中的角色为主体，100% 保留其脸型辨识度、发色、发型、标志性特征及全套服装细节，绝对不要更换任何衣服${removeClause}${keepClause}${eyeReleaseClause}；绝对不要使用第二张图的任何人物外貌、发色、服装、配饰、手持道具或场景元素，第二张图仅用于参考其绘画画风、线稿风格与上色质感，请彻底放弃第一张图的原有画风并按第二张图的画风重绘。`
    : `请仅保留参考图中角色的身份特征（脸型辨识度、发色、发型、标志性特征及全套服装款式与配色，绝对不要更换任何衣服）${removeClause}${keepClause}${eyeReleaseClause}；【重要画风重写】：请彻底放弃并剥离原图原有的绘画风格、线稿质感与上色光影，100% 严格按照下方「目标画风与上色」重新绘制全新画风的立绘！`;

  const bgRule = transparent
    ? '单人完整全身立绘居中构图，姿态自然灵动拒绝僵硬站桩，头顶、指尖、飘扬发丝与鞋底四周留出充足安全空白，绝不被画框裁切；干净纯透明无背景，画面中绝对禁止出现任何地面阴影、外围白色柔光雾气、光晕粒子、场景物体、多人分身、畸形手指、多余肢体、文字或水印。'
    : '单人完整全身立绘居中构图，姿态自然灵动拒绝僵硬站桩，头顶、指尖、飘扬发丝与鞋底四周留出充足安全空白，绝不被画框裁切；纯白无缝纯色背景（#FFFFFF），画面中绝对禁止出现任何地面阴影、场景物体、多人分身、畸形手指、多余肢体、文字或水印。';

  const actionLine = unlock_eye_for_expression
    ? `【核心动作与表情（最高执行优先级）】：${cleanAction}。`
    : `【核心动作与表情】：${cleanAction}。`;

  const lines = [leadLine];
  if (!same_style_diff) {
    lines.push(`【目标画风与上色（强画风重绘）】：${(style_prompt || PRESET_STYLES.watercolor.style_prompt).trim()}`);
    lines.push(`【画风避坑约束】：${(negative_style || PRESET_STYLES.watercolor.negative_style).trim()}`);
  }
  const angleRule = CAMERA_ANGLE_RULES[camera_angle] || '';
  if (angleRule) {
    lines.push(`【镜头机位与视线铁律（最高执行优先级）】：${angleRule}`);
  }
  lines.push(actionLine);
  if (effectiveAnchor) {
    lines.push(`【角色服饰与特征锁定】：${effectiveAnchor}`);
  }
  if (same_style_diff) {
    lines.push('【画风保持铁律】：100% 沿用角色参考图原有的画风、线稿粗细与上色质感，不做跨画风改动。');
  }
  if (cleanExtra) lines.push(`【额外补充要求】：${cleanExtra}`);
  lines.push(`【构图与输出铁律】：${bgRule}`);
  return lines.join('\n');
}

export function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' }
  });
}

export function getCfConfig(env, userApiKey, inviteCode) {
  const baseUrl = (env.ARK_BASE_URL || 'https://ark.cn-beijing.volces.com/api/v3').replace(/\/$/, '');
  const vlmModel = env.VLM_MODEL_ID || 'doubao-seed-evolving';
  const seedreamModel = env.SEEDREAM_MODEL_ID || 'doubao-seedream-5-5-261028';
  const serverKey = (env.ARK_API_KEY || '').trim();
  const requiredCode = (env.APP_INVITE_CODE || '').trim();

  if (userApiKey && userApiKey.trim()) {
    return { apiKey: userApiKey.trim(), baseUrl, vlmModel, seedreamModel, usingUserKey: true };
  }
  if (!serverKey) {
    const err = new Error('服务端未配置 ARK_API_KEY，请在右上角「设置」填入您自己的火山方舟 API Key。');
    err.status = 400;
    throw err;
  }
  if (requiredCode && (inviteCode || '').trim() !== requiredCode) {
    const err = new Error('试用口令不正确。请向作者获取口令，或在右上角「设置」填入您自己的火山方舟 API Key。');
    err.status = 401;
    throw err;
  }
  return { apiKey: serverKey, baseUrl, vlmModel, seedreamModel, usingUserKey: false };
}

function extractResponsesText(data) {
  if (!data) return '';
  if (typeof data.output_text === 'string' && data.output_text.trim()) return data.output_text;
  if (Array.isArray(data.output)) {
    const chunks = [];
    for (const item of data.output) {
      if (item.type === 'message' && Array.isArray(item.content)) {
        for (const c of item.content) {
          if (typeof c.text === 'string') chunks.push(c.text);
        }
      } else if (typeof item.text === 'string') chunks.push(item.text);
    }
    if (chunks.length) return chunks.join('\n');
  }
  return data.choices?.[0]?.message?.content || '';
}

function safeParseJson(rawText) {
  const cleaned = (rawText || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const s = cleaned.indexOf('{');
    const e = cleaned.lastIndexOf('}');
    if (s !== -1 && e > s) return JSON.parse(cleaned.slice(s, e + 1));
    throw new Error(`模型未返回合法 JSON：${cleaned.slice(0, 180)}`);
  }
}

export async function callArkVLM({ cfg, promptText, imageDataUrl = null }) {
  const content = [];
  if (imageDataUrl) content.push({ type: 'input_image', image_url: imageDataUrl });
  content.push({ type: 'input_text', text: promptText });

  const res = await fetch(`${cfg.baseUrl}/responses`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.apiKey}` },
    body: JSON.stringify({ model: cfg.vlmModel, input: [{ role: 'user', content }] })
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { throw new Error(`VLM 返回异常 (${res.status})`); }
  if (!res.ok) throw new Error(`VLM 调用失败 (${res.status}): ${json?.error?.message || text.slice(0, 200)}`);
  const outText = extractResponsesText(json);
  return { rawText: outText, parsed: safeParseJson(outText) };
}

function normalizeDataUrl(url) {
  if (!url) return url;
  return url.replace(/^data:image\/([A-Za-z0-9+.-]+);base64,/i, (_, ext) => {
    const lower = ext.toLowerCase() === 'jpg' ? 'jpeg' : ext.toLowerCase();
    return `data:image/${lower};base64,`;
  });
}

function bytesToBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function inspectPngBytes(bytes) {
  if (!bytes || bytes.length < 26) return { isPng: false, hasAlpha: false, width: null, height: null };
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  for (let i = 0; i < 8; i++) if (bytes[i] !== sig[i]) return { isPng: false, hasAlpha: false, width: null, height: null };
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = dv.getUint32(16, false);
  const height = dv.getUint32(20, false);
  const colorType = bytes[25];
  return { isPng: true, hasAlpha: colorType === 6 || colorType === 4, width, height };
}

export async function callSeedream({ cfg, prompt, images = [], size = '2K', transparent = true }) {
  const payload = {
    model: cfg.seedreamModel,
    prompt,
    size,
    response_format: 'url',
    output_format: 'png',
    background: transparent ? 'transparent' : 'opaque',
    stream: false,
    watermark: false
  };
  const valid = images.filter(Boolean).map(normalizeDataUrl);
  if (valid.length === 1) payload.image = valid[0];
  else if (valid.length > 1) payload.image = valid;

  const startMs = Date.now();
  const res = await fetch(`${cfg.baseUrl}/images/generations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.apiKey}` },
    body: JSON.stringify(payload)
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { throw new Error(`Seedream 返回异常 (${res.status})`); }
  if (!res.ok) {
    const rawMsg = json?.error?.message || json?.message || text.slice(0, 220);
    if (res.status === 429 && /Safe Experience Mode/i.test(rawMsg)) {
      throw new Error('火山方舟开启了「安心体验」防扣费锁，请前往火山方舟控制台关闭 Doubao-Seedream-5.5 的安心体验开关后重试！');
    }
    throw new Error(`Seedream 生成失败 (${res.status}): ${rawMsg}`);
  }
  const first = json.data?.[0];
  if (!first?.url) throw new Error('Seedream 响应未包含图片链接');

  const imgRes = await fetch(first.url);
  if (!imgRes.ok) throw new Error(`拉取生成原图失败 (${imgRes.status})`);
  const bytes = new Uint8Array(await imgRes.arrayBuffer());
  const pngInfo = inspectPngBytes(bytes);
  const mime = pngInfo.isPng ? 'image/png' : (imgRes.headers.get('content-type') || 'image/png').split(';')[0];

  return {
    imageDataUrl: `data:${mime};base64,${bytesToBase64(bytes)}`,
    elapsedMs: Date.now() - startMs,
    width: pngInfo.width,
    height: pngInfo.height,
    hasAlpha: pngInfo.hasAlpha,
    sizeBytes: bytes.byteLength
  };
}
