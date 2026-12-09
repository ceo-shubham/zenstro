/**
 * Cloudflare Pages Function: /api/social-feed
 * Returns authorised social posts as a JSON array when available.
 * No authorised feed source is configured yet, so this returns an empty
 * array and the insights page falls back to the official profile cards
 * from config.js (see social.js).
 */

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Content-Type': 'application/json',
  'Cache-Control': 'public, max-age=300'
};

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestGet() {
  return new Response(JSON.stringify([]), { status: 200, headers: CORS_HEADERS });
}
