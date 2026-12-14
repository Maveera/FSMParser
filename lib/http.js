import { NextResponse } from 'next/server';

export const json = (data, status = 200) =>
  NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
export const fail = (message, status = 400, code = 'BAD_REQUEST') =>
  json({ error: { message, code } }, status);

const MAX_BODY = 2 * 1024 * 1024;
export async function readJson(req) {
  const text = await req.text();
  if (text.length > MAX_BODY)
    throw Object.assign(new Error('Request is too large (max 2 MB).'), { status: 413 });
  try {
    return JSON.parse(text || '{}');
  } catch {
    throw Object.assign(new Error('Invalid JSON body.'), { status: 400 });
  }
}

const buckets = new Map();
export function rateLimit(req, key, limit = 20, windowMs = 60000) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'local';
  const k = `${key}:${ip}`;
  const t = Date.now();
  const b = (buckets.get(k) || []).filter((x) => t - x < windowMs);
  if (b.length >= limit) return false;
  b.push(t);
  buckets.set(k, b);
  return true;
}

export function requireAdmin(req) {
  const tok = process.env.ADMIN_TOKEN;
  if (!tok) return true;
  return req.headers.get('x-admin-token') === tok;
}

export function handle(fn) {
  return async (req, ctx) => {
    try {
      return await fn(req, ctx);
    } catch (e) {
      console.error('[api]', e?.code || '', e?.message);
      return fail(e.message || 'Server error', e.status || 500, e.code || 'SERVER_ERROR');
    }
  };
}
