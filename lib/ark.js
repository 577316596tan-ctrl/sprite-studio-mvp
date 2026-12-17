// 火山方舟 Ark API 统一封装（零外部依赖，兼容本地 Node 18+ 与 Vercel Serverless）

const DEFAULT_BASE_URL = 'https://ark.cn-beijing.volces.com/api/v3';

// 进程内轻量计数器（防止试用链接被意外刷爆余额）
let serverGenCount = 0;

function getConfig(userApiKey, inviteCode) {
  const baseUrl = (process.env.ARK_BASE_URL || DEFAULT_BASE_URL).replace(/\/$/, '');
  const vlmModel = process.env.VLM_MODEL_ID || 'doubao-seed-evolving';
  const seedreamModel = process.env.SEEDREAM_MODEL_ID || 'doubao-seedream-5-5-261028';
  const serverKey = process.env.ARK_API_KEY || '';
  const requiredCode = (process.env.APP_INVITE_CODE || '').trim();
  const maxGens = Number(process.env.MAX_DEMO_GENERATIONS || 30);

  if (userApiKey && userApiKey.trim()) {
    return {
      apiKey: userApiKey.trim(),
      baseUrl,
      vlmModel,
      seedreamModel,
      usingUserKey: true,
      remainingQuota: 999
    };
  }

  if (!serverKey) {
    const err = new Error('服务端未配置 ARK_API_KEY，请在右上角「设置」中填入您自己的火山方舟 API Key。');
    err.statusCode = 400;
    throw err;
  }

  if (requiredCode && (inviteCode || '').trim() !== requiredCode) {
    const err = new Error('试用口令不正确。请向作者获取口令，或在右上角「设置」填入您自己的火山方舟 API Key。');
    err.statusCode = 401;
    throw err;
  }

  return {
    apiKey: serverKey,
    baseUrl,
    vlmModel,
    seedreamModel,
    usingUserKey: false,
    remainingQuota: Math.max(0, maxGens - serverGenCount),
    maxGens
  };
}

function consumeServerQuota(cfg) {
  if (cfg.usingUserKey) return;
  if (serverGenCount >= cfg.maxGens) {
    const err = new Error(`本轮演示免费生图额度（${cfg.maxGens} 张）已用完，保护作者钱包已暂停～可在右上角「设置」填入您自己的火山方舟 API Key 继续无限畅用！`);
    err.statusCode = 429;
    throw err;
  }
  serverGenCount += 1;
}

// 从火山方舟 /api/v3/responses 返回体中健壮提取纯文本
function extractResponsesText(data) {
  if (!data) return '';
  if (typeof data.output_text === 'string' && data.output_text.trim()) {
    return data.output_text;
  }
  if (Array.isArray(data.output)) {
    const chunks = [];
    for (const item of data.output) {
      if (item.type === 'message' && Array.isArray(item.content)) {
        for (const c of item.content) {
          if (typeof c.text === 'string') chunks.push(c.text);
        }
      } else if (typeof item.text === 'string') {
        chunks.push(item.text);
      }
    }
    if (chunks.length) return chunks.join('\n');
  }
  if (Array.isArray(data.choices) && data.choices[0]?.message?.content) {
    return data.choices[0].message.content;
  }
  return '';
}

// 健壮解析大模型输出的 JSON（自动剥离 ```json 围栏或首尾多余文字）
function safeParseJson(rawText) {
  const cleaned = (rawText || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error(`模型未返回合法 JSON，原始输出：${cleaned.slice(0, 220)}`);
  }
}

// 调用火山方舟 Doubao-Seed-Evolving (/api/v3/responses) 支持纯文本或图文多模态
async function callArkVLM({ cfg, promptText, imageDataUrl = null }) {
  const content = [];
  if (imageDataUrl) {
    content.push({
      type: 'input_image',
      image_url: imageDataUrl
    });
  }
  content.push({
    type: 'input_text',
    text: promptText
  });

  const payload = {
    model: cfg.vlmModel,
    input: [
      {
        role: 'user',
        content
      }
    ]
  };

  const res = await fetch(`${cfg.baseUrl}/responses`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.apiKey}`
    },
    body: JSON.stringify(payload)
  });

  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`火山方舟 VLM 接口返回非 JSON (${res.status}): ${text.slice(0, 200)}`);
  }

  if (!res.ok) {
    const msg = json?.error?.message || json?.message || text.slice(0, 200);
    throw new Error(`VLM 调用失败 (${res.status}): ${msg}`);
  }

  const outText = extractResponsesText(json);
  return {
    rawText: outText,
    parsed: safeParseJson(outText),
    usage: json.usage || null
  };
}

// 规范化 Data URI（确保 image/<小写格式>）
function normalizeDataUrl(url) {
  if (!url) return url;
  return url.replace(/^data:image\/([A-Za-z0-9+.-]+);base64,/i, (_, ext) => {
    const lower = ext.toLowerCase() === 'jpg' ? 'jpeg' : ext.toLowerCase();
    return `data:image/${lower};base64,`;
  });
}

// 读取 PNG IHDR 检查宽高与色彩类型（colorType 4 或 6 表示原生含 Alpha 透明通道！）
function inspectPngBuffer(buf) {
  if (!buf || buf.length < 26) return { isPng: false, hasAlpha: false, width: null, height: null };
  const sig = buf.subarray(0, 8);
  const pngSig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (!sig.equals(pngSig)) {
    return { isPng: false, hasAlpha: false, width: null, height: null };
  }
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const colorType = buf[25]; // 6 = RGBA, 4 = Grayscale+Alpha
  return {
    isPng: true,
    hasAlpha: colorType === 6 || colorType === 4,
    colorType,
    width,
    height
  };
}

// 调用 Seedream 5.5 图像生成接口（支持单图/双图参考 + 2K 原生透明 PNG）
async function callSeedream({
  cfg,
  prompt,
  images = [],
  size = '2K',
  transparent = true
}) {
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

  const validImages = images.filter(Boolean).map(normalizeDataUrl);
  if (validImages.length === 1) {
    payload.image = validImages[0];
  } else if (validImages.length > 1) {
    payload.image = validImages;
  }

  const startMs = Date.now();
  const res = await fetch(`${cfg.baseUrl}/images/generations`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.apiKey}`
    },
    body: JSON.stringify(payload)
  });

  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`Seedream 接口返回非 JSON (${res.status}): ${text.slice(0, 200)}`);
  }

  if (!res.ok) {
    const rawMsg = json?.error?.message || json?.message || text.slice(0, 240);
    if (res.status === 429 && /Safe Experience Mode/i.test(rawMsg)) {
      throw new Error('火山方舟开启了「安心体验」防扣费锁，请前往火山方舟控制台 → 开通管理 → 关闭 Doubao-Seedream-5.5 的安心体验开关后重试！');
    }
    throw new Error(`Seedream 生成失败 (${res.status}): ${rawMsg}`);
  }

  const first = Array.isArray(json.data) ? json.data[0] : null;
  if (!first) {
    throw new Error('Seedream 返回成功但未包含图片数据');
  }

  let imgBuffer;
  let mime = 'image/png';
  if (first.b64_json) {
    imgBuffer = Buffer.from(first.b64_json, 'base64');
  } else if (first.url) {
    // 服务端直接拉回原图，绕过浏览器 CORS 限制，支持前端“指定目录保存”和本地资产库持久化！
    const imgRes = await fetch(first.url);
    if (!imgRes.ok) {
      throw new Error(`下载生成原图失败 (${imgRes.status})`);
    }
    const contentType = imgRes.headers.get('content-type');
    if (contentType && contentType.startsWith('image/')) {
      mime = contentType.split(';')[0].trim();
    }
    imgBuffer = Buffer.from(await imgRes.arrayBuffer());
  } else {
    throw new Error('Seedream 响应中既无 url 也无 b64_json');
  }

  const pngInfo = inspectPngBuffer(imgBuffer);
  if (pngInfo.isPng) mime = 'image/png';

  return {
    imageDataUrl: `data:${mime};base64,${imgBuffer.toString('base64')}`,
    elapsedMs: Date.now() - startMs,
    width: pngInfo.width,
    height: pngInfo.height,
    hasAlpha: pngInfo.hasAlpha,
    sizeBytes: imgBuffer.length,
    remoteUrl: first.url || null
  };
}

function sendJson(res, status, obj) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(obj));
}

async function readJsonBody(req, maxBytes = 25 * 1024 * 1024) {
  if (req.body && typeof req.body === 'object') return req.body;
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('请求体超过 25MB 限制，请压缩图片后重试'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('请求 JSON 格式错误'));
      }
    });
    req.on('error', reject);
  });
}

module.exports = {
  getConfig,
  consumeServerQuota,
  callArkVLM,
  callSeedream,
  sendJson,
  readJsonBody
};
