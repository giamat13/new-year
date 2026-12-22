// The old design lives on its own subdomain. Everything else is served as static files.
export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (url.hostname.startsWith('2026.')) url.pathname = '/classic';
    return env.ASSETS.fetch(new Request(url, request));
  },
};
