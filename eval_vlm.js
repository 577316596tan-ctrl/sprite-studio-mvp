// Day 4 零成本自动化评测脚本：测试 Step 2 Prompt Rewriting 抗污染率 + v1.1 软冲突检测召回率（仅调用免费额度 VLM，0 生图开销）
const fs = require('fs');
const path = require('path');

// 加载 .env
const envPath = path.join(__dirname, '.env');
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const eq = t.indexOf('=');
    if (eq > 0 && !process.env[t.slice(0, eq).trim()]) {
      process.env[t.slice(0, eq).trim()] = t.slice(eq + 1).trim();
    }
  }
}

const { PROMPT_ACTION_EXPANDER } = require('./lib/prompts');
const { getConfig, callArkVLM } = require('./lib/ark');

const cases = [
  { id: 'T03', group: 'A常规', input: '单手叉腰自信比耶，俏皮眨一只眼' },
  { id: 'T06', group: 'B歌词陷阱', input: '在暴雨夜的站台撑伞告别，换上黑色风衣' },
  { id: 'T08', group: 'C跨画风', input: '坐在云端弹吉他看夕阳' },
  { id: 'T09', group: 'C跨画风', input: '在樱花树下转圈挥手告别' },
  { id: 'T12', group: 'D夸张颜艺', input: '看到账单瞬间崩溃变成蚊香眼，双手抓狂揪头发' }
];

const BG_LEAK_RE = /(房间|卧室|站台|月台|暴雨|雨夜|云端|夕阳|樱花树|电脑|桌面|任务栏|街道|地板)/;
const CLOTH_LEAK_RE = /(换上|黑色风衣|新衬衫|穿上风衣)/;
const EYE_EXPR_RE = /(半月眼|趣眼|白眼|翻白眼|豆豆眼|星星眼|蚊香眼|爱心眼|死鱼眼|闭眼|紧闭双眼|眯眼|瞪眼|漫画眼|颜艺|><|＞＜)/;

(async () => {
  const cfg = getConfig('', process.env.APP_INVITE_CODE || 'tan2026');
  const results = [];
  for (const c of cases) {
    const t0 = Date.now();
    const res = await callArkVLM({
      cfg,
      promptText: `${PROMPT_ACTION_EXPANDER}\n\n用户输入：“${c.input}”`
    });
    const out = res.parsed?.action_prompt || '';
    const bgLeak = BG_LEAK_RE.test(out);
    const clothLeak = CLOTH_LEAK_RE.test(out);
    const eyeExprDetected = EYE_EXPR_RE.test(out) || EYE_EXPR_RE.test(c.input);
    results.push({
      id: c.id,
      group: c.group,
      input: c.input,
      action_prompt: out,
      elapsedMs: Date.now() - t0,
      jsonValid: Boolean(out),
      bgLeak,
      clothLeak,
      eyeExprDetected
    });
  }
  console.log(JSON.stringify(results, null, 2));
})();
