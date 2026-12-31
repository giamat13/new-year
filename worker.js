// <year>.newyear.giamat13.com shows that year's design from archive/<year>/.
// Anonymous events from the Garmin watch app, stored in D1.
async function watchEvent(request, env, ctx) {
  const text = (await request.text()).slice(0, 500);
  let data;
  try { data = JSON.parse(text); } catch { data = Object.fromEntries(new URLSearchParams(text)); }
  const { e, d, m = '', i = '' } = data || {};
  if (!['open', 'design', 'midnight', 'phone'].includes(e) || !['normal', '2026'].includes(d) || !/^[\w-]{0,20}$/.test(m) || !/^\d{0,12}(\.\d{1,12})?$/.test(i))
    return Response.json({}, { status: 400 });
  await env.DB.prepare('INSERT INTO events (event, design, model, country) VALUES (?, ?, ?, ?)')
    .bind(e, d, m, request.cf?.country ?? null).run();
  // Also to Google Analytics, next to the website events. GA_SECRET is a Worker secret.
  if (env.GA_SECRET) {
    ctx.waitUntil(fetch('https://www.google-analytics.com/mp/collect?measurement_id=G-Q8D562W094&api_secret=' + env.GA_SECRET, {
      method: 'POST',
      body: JSON.stringify({
        client_id: i || crypto.randomUUID(),
        user_location: request.cf?.country ? { country_id: request.cf.country } : undefined,
        events: [{ name: 'garmin_' + e, params: { design: d, watch_model: m, session_id: i || '1', engagement_time_msec: 1 } }],
      }),
    }));
  }
  return Response.json({});
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/watch' && request.method === 'POST') return watchEvent(request, env, ctx);
    const year = url.hostname.match(/^(\d{4})\./)?.[1];
    if (year) url.pathname = `/archive/${year}/`;
    const response = await env.ASSETS.fetch(new Request(url, request));
    // A year with no archived design yet shows the current one.
    if (year && response.status === 404) return Response.redirect('https://newyear.giamat13.com/', 302);
    return response;
  },
};
