// 工业级 v1.1 System Prompts 与 3 套精选调教画风库

const PRESET_STYLES = {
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

const PROMPT_STYLE_EXTRACTOR = `【Role】
你是一位资深的二次元插画美术指导，唯一职责是从用户提供的「画风参考图」中提取纯视觉绘画风格特征，供下游生图模型复刻画风。

【Rules】
1. 必须仅从以下 5 个纯视觉维度精准提炼：
   - 整体画风流派（如日系哑光水彩、空气感半厚涂、赛璐璐平涂等）
   - 线稿与描边质感（线条粗细、颜色、柔硬程度、是否彩色细线融入色块）
   - 色调与饱和度（冷暖倾向、高/低饱和度、莫兰迪或高明度清澈配色）
   - 上色与内部光影质感（均匀顺滑/果冻柔焦/二分阴影、半透明空气刘海、眼眸与腮红处理）
   - 负向避坑约束（需要排除的质感雷点）
2. 【绝对禁止项】：
   - 严禁提及或描述参考图中任何角色的性别、五官、发色、发型、表情、服装款式与颜色、配饰、手持道具、动作姿势以及背景中的任何物体或场景！
   - 【透明通道安全铁律】：所有光影与高光质感仅描述人物主体内部效果，严禁描述“画面边缘白光晕、外围白色雾气、Bloom 溢出光晕、背景氛围光”，防止与透明背景生成冲突！

【Output Format】
只输出一个合法的纯 JSON 对象，禁止输出任何解释、寒暄或额外文字：
{
  "style_prompt": "正向画风描述（逗号分隔，精炼准确，60-120字）",
  "negative_style": "需要避免的质感与画风雷点（以“无xxx”表达，必须包含无外围白色光晕雾气）"
}

【Few-shot Example】
{
  "style_prompt": "日系清透低饱和哑光水彩插画风格，细腻柔和的暖棕色细线描边，偏暖莫兰迪低饱和灰调配色，轻薄平涂结合极柔和的水彩淡雅过渡阴影，皮肤白皙带淡淡粉橘腮红，上色极度均匀干净",
  "negative_style": "无油润塑料反光感、无厚涂质感、无水彩斑驳水渍、无颗粒纸纹噪点、无人物外围白色雾气或发光光晕"
}`;

const PROMPT_CHARACTER_EXTRACTOR = `【Role】
你是一位细心的二次元角色设定师，唯一职责是从「角色原图」中提取该角色静态不变的外貌与服装识别锚点，并单独识别原图中是否存在“临时手持道具”或“伴生小宠物/漂浮元素”，交由用户自行决定留或去。

【Rules】
1. character_anchor 必须全面、客观提取以下静态物理特征：
   - 发色与渐变、发型/刘海/呆毛/发髻、头饰与发卡
   - 瞳色（如为异色瞳务必标明画面左眼与右眼各自颜色）
   - 标志性种族特征（如猫耳、龙角、精灵耳、鲸鱼尾/龙翼/猫尾等）
   - 服装完整款式、主辅配色、花纹刺绣与标志性装饰（如围裙图案、中国结、腰链、对称双腿鞋袜款式）
2. detected_items 数组：仅列出原图中「不属于人物本体衣服」的独立手持道具或伴生漂浮物（例如：端着的一碗包子、右手提着的红灯笼、身旁漂浮的蓝幽灵、周围飘浮的小星星）。如果没有，返回空数组 []。每项标注 label（简短中文名）、type（"prop" 临时手持物 或 "companion" 伴生宠物/装饰）、default_keep（临时手持物默认 false，伴生小宠物默认 true）。
3. 【绝对禁止项】：
   - character_anchor 中严禁描述原图当前的「面部表情」和「肢体动作姿势」；
   - 严禁描述原图的「绘画风格、上色质感或画质」；
   - 严禁描述原图的「背景环境」，也不要把临时手持道具写死在 character_anchor 里。

【Output Format】
只输出一个合法的纯 JSON 对象，禁止输出任何解释、寒暄或额外文字：
{
  "character_anchor": "精炼的角色静态外貌与全套服装核心锚点清单（逗号分隔，80-160字）",
  "detected_items": [
    { "label": "手中端着的一碗包子", "type": "prop", "default_keep": false }
  ]
}`;

const PROMPT_ACTION_EXPANDER = `【Role】
你是一位资深二次元手书与漫剧分镜导演，负责将用户输入的简短情绪词、歌词或模糊想法，扩写为生图模型可直接执行的「单人全身立绘肢体动作与面部表情描述」。

【Rules】
1. 可以在内部理解输入对应的情绪与情境，但最终输出必须落到相机拍得到的具体视觉细节：身体朝向与重心、双腿站姿或跃姿、左右手具体动作、头部角度与眉眼嘴型神态。
2. 如果用户输入的歌词包含“穿上新衣服/新衬衫”等词，必须巧妙转译为“双手整理或开心地展示身上现有衣襟/袖口”的动作，绝不能更换角色原服装！
3. 如果动作天然需要一件极小的核心手持物（如“亮预言家牌”需要手里捏一张卡牌），可以保留该单件手持物，但绝不画桌椅房间或他人。
4. 【绝对禁止项】：
   - 严禁输出任何背景场景、房间、窗户、电脑桌面、任务栏、天气、家具、地板阴影或额外配角人物；
   - 严禁更改或虚构角色的发色、衣服款式或配饰；
   - 严禁写入任何画风词。

【Output Format】
只输出一个合法的纯 JSON 对象，禁止输出任何额外文字：
{
  "action_prompt": "具体、自然、灵动、适合单人透明立绘的肢体动作与面部表情描述（35-65字）"
}

【Few-shot Example】
用户输入：“早上光照在房间 穿上新衬衫”
输出：
{
  "action_prompt": "晨间元气站姿，身体微微前倾轻快转身，双手轻轻提拉并整理胸前的衣襟与袖口，像在开心地展示身上漂亮的衣服，眉眼弯弯露出欣喜期待的明朗微笑"
}`;

function stripLeadingTag(str) {
  return (str || '').trim().replace(/^【[^】]{1,20}】[：:]\s*/, '').trim();
}

function stripEyeColorLock(anchorText) {
  if (!anchorText) return '';
  // 按中英文标点切段，过滤仅描述瞳色/眼睛颜色的短句，保留其余发色/服饰/种族特征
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

function assembleSeedreamPrompt({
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
  transparent = true
}) {
  const cleanAction = stripLeadingTag(action_prompt) || '自然生动的正面微侧全身站姿，神态明朗';
  const cleanExtra = (extra_instructions || '').trim();
  const effectiveAnchor = unlock_eye_for_expression
    ? stripEyeColorLock(character_anchor)
    : (character_anchor || '').trim();
  const removeClause =
    remove_items.length > 0
      ? `，务必去掉原图中的${remove_items.join('、')}`
      : '';
  const keepClause =
    keep_items.length > 0
      ? `，同时保留原图中的${keep_items.join('、')}`
      : '';
  const eyeReleaseClause = unlock_eye_for_expression
    ? '；特别注意：已解除原图眼部瞳孔锁定，请完全释放眼部与眉眼的夸张漫画颜艺表现力（如按动作要求直接画成纯白半月眼、豆豆眼、><眼、闭眼等，不必保留原图常规瞳孔！）'
    : '';

  const leadLine = same_style_diff
    ? `请严格以参考图中的角色为主体，100% 保留她的发型发色、头饰、全套服装细节以及原图原本的绘画风格与上色质感，绝不更换衣服${removeClause}${keepClause}${eyeReleaseClause}。`
    : has_style_ref
    ? `请严格以第一张图中的角色为主体，100% 保留其脸型辨识度、发色、发型、标志性特征及全套服装细节，绝对不要更换任何衣服${removeClause}${keepClause}${eyeReleaseClause}；绝对不要使用第二张图的任何人物外貌、发色、服装、配饰、手持道具或场景元素，第二张图仅用于参考其绘画画风、线稿风格与上色质感，请彻底放弃第一张图的原有画风并按第二张图的画风重绘。`
    : `请仅保留参考图中角色的身份特征（脸型辨识度、发色、发型、标志性特征及全套服装款式与配色，绝对不要更换任何衣服）${removeClause}${keepClause}${eyeReleaseClause}；【重要画风重写】：请彻底放弃并剥离原图原有的绘画风格、线稿质感与上色光影，100% 严格按照下方「目标画风与上色」重新绘制全新画风的立绘！`;

  const bgRule = transparent
    ? '单人完整全身立绘居中构图，头顶、指尖、飘扬发丝与鞋底四周留出充足安全空白，绝不被画框裁切；干净纯透明无背景，画面中绝对禁止出现任何地面阴影、外围白色柔光雾气、光晕粒子、场景物体、文字或水印。'
    : '单人完整全身立绘居中构图，头顶、指尖、飘扬发丝与鞋底四周留出充足安全空白，绝不被画框裁切；纯白无缝纯色背景（#FFFFFF），画面中绝对禁止出现任何地面阴影、场景物体、文字或水印。';

  // 常规模式保持完全纯净中立（绝不提及“颜艺”等无关词防污染）；仅在用户主动解绑瞳色时补充眼部释放说明
  const actionLine = unlock_eye_for_expression
    ? `【核心动作与表情（最高执行优先级）】：${cleanAction}。`
    : `【核心动作与表情】：${cleanAction}。`;

  const lines = [leadLine];

  // 跨画风模式下把目标画风前置到角色锚点之前，提升生图模型对新画风的权重，压制原图画风惯性
  if (!same_style_diff) {
    lines.push(`【目标画风与上色（强画风重绘）】：${(style_prompt || PRESET_STYLES.watercolor.style_prompt).trim()}`);
    lines.push(`【画风避坑约束】：${(negative_style || PRESET_STYLES.watercolor.negative_style).trim()}`);
  }

  lines.push(actionLine);

  if (effectiveAnchor) {
    lines.push(`【角色服饰与特征锁定】：${effectiveAnchor}`);
  }

  if (same_style_diff) {
    lines.push('【画风保持铁律】：100% 沿用角色参考图原有的画风、线稿粗细与上色质感，不做跨画风改动。');
  }

  if (cleanExtra) {
    lines.push(`【额外补充要求】：${cleanExtra}`);
  }

  lines.push(`【构图与输出铁律】：${bgRule}`);
  return lines.join('\n');
}

module.exports = {
  PRESET_STYLES,
  PROMPT_STYLE_EXTRACTOR,
  PROMPT_CHARACTER_EXTRACTOR,
  PROMPT_ACTION_EXPANDER,
  assembleSeedreamPrompt
};
