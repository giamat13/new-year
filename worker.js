// <year>.newyear.giamat13.com shows that year's design from archive/<year>/.
export default {
  fetch(request, env) {
    const url = new URL(request.url);
    const year = url.hostname.match(/^(\d{4})\./)?.[1];
    if (year) url.pathname = `/archive/${year}/`;
    return env.ASSETS.fetch(new Request(url, request));
  },
};
