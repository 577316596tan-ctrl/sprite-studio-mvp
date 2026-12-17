// Cloudflare Workers + Static Assets 统一入口
import { onRequestGet as healthGet } from './functions/api/health.js';
import { onRequestPost as analyzePost } from './functions/api/analyze.js';
import { onRequestPost as expandPost } from './functions/api/expand-action.js';
import { onRequestPost as generatePost } from './functions/api/generate.js';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const { pathname } = url;

    if (pathname === '/api/health' && request.method === 'GET') {
      return healthGet({ request, env, ctx });
    }
    if (pathname === '/api/analyze' && request.method === 'POST') {
      return analyzePost({ request, env, ctx });
    }
    if (pathname === '/api/expand-action' && request.method === 'POST') {
      return expandPost({ request, env, ctx });
    }
    if (pathname === '/api/generate' && request.method === 'POST') {
      return generatePost({ request, env, ctx });
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response('Not Found', { status: 404 });
  }
};
