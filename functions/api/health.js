import { PRESET_STYLES, jsonResponse } from './_shared.js';

export async function onRequestGet({ env }) {
  return jsonResponse({
    ok: true,
    hasServerKey: Boolean((env.ARK_API_KEY || '').trim()),
    requiresInviteCode: Boolean((env.APP_INVITE_CODE || '').trim()),
    vlmModel: env.VLM_MODEL_ID || 'doubao-seed-evolving',
    seedreamModel: env.SEEDREAM_MODEL_ID || 'doubao-seedream-5-5-261028',
    presets: Object.values(PRESET_STYLES)
  });
}
