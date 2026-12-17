const { PRESET_STYLES } = require('../lib/prompts');
const { sendJson } = require('../lib/ark');

module.exports = async function handler(req, res) {
  const hasServerKey = Boolean((process.env.ARK_API_KEY || '').trim());
  const requiresInviteCode = Boolean((process.env.APP_INVITE_CODE || '').trim());
  sendJson(res, 200, {
    ok: true,
    hasServerKey,
    requiresInviteCode,
    vlmModel: process.env.VLM_MODEL_ID || 'doubao-seed-evolving',
    seedreamModel: process.env.SEEDREAM_MODEL_ID || 'doubao-seedream-5-5-261028',
    presets: Object.values(PRESET_STYLES)
  });
};
