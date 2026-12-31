// <year>.newyear.giamat13.com shows that year's design from archive/<year>/.
// Anonymous events from the Garmin watch app, stored in D1.
async function watchEvent(request, env) {
  const text = (await request.text()).slice(0, 500);
  let data;
  try { data = JSON.parse(text); } catch { data = Object.fromEntries(new URLSearchParams(text)); }
  const { e, d, m = '' } = data || {};
  if (!['open', 'design', 'midnight', 'phone'].includes(e) || !['normal', '2026'].includes(d) || !/^[\w-]{0,20}$/.test(m))
    return Response.json({}, { status: 400 });
  await env.DB.prepare('INSERT INTO events (event, design, model, country) VALUES (?, ?, ?, ?)')
    .bind(e, d, m, request.cf?.country ?? null).run();
  return Response.json({});
}

export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/watch' && request.method === 'POST') return watchEvent(request, env);
    const year = url.hostname.match(/^(\d{4})\./)?.[1];
    if (year) url.pathname = `/archive/${year}/`;
    return env.ASSETS.fetch(new Request(url, request));
  },
};
