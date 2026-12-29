// One file from the web, for a trail an AI builds.
//
// The address comes from outside, so the server must not become a way into its
// own house: only https on the usual port, only names that lead to a public
// address (looked at again at the moment of connecting, so a name can not change
// its mind in between), at most three redirects with the same rules, a limit on
// time and size, and nothing is sent along that says who we are.
const fs = require('fs');
const net = require('net');
const dns = require('dns');
const https = require('https');

class FetchError extends Error {}

const MAX_HOPS = 3, WAIT = 20000, WHOLE = 90000;
const inside = new net.BlockList();
for (const [a, n] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4]]) inside.addSubnet(a, n, 'ipv4');
// Of the new addresses only the ones that are given out to the world, without
// those that carry an old address inside.
const outside6 = new net.BlockList(), odd6 = new net.BlockList();
outside6.addSubnet('2000::', 3, 'ipv6');
for (const [a, n] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]]) odd6.addSubnet(a, n, 'ipv6');
function isPublic(ip) {
  const v = net.isIP(ip);
  if (v === 4) return !inside.check(ip, 'ipv4');
  return v === 6 && outside6.check(ip, 'ipv6') && !odd6.check(ip, 'ipv6');
}

// Every address of the name has to be a public one, not only the first.
const safeLookup = resolve => (host, options, done) => resolve(host, { all: true, verbatim: true }, (err, list) => {
  if (err) return done(err);
  if (!list.length || !list.every(a => isPublic(a.address))) return done(Object.assign(new Error('private'), { code: 'EPRIVATE' }));
  return options && options.all ? done(null, list) : done(null, list[0].address, list[0].family);
});

function addressOf(v) {
  let u; try { u = new URL(String(v)); } catch (e) { throw new FetchError('This is no web address.'); }
  if (u.protocol !== 'https:') throw new FetchError('Only addresses that begin with https:// can be fetched.');
  if (u.port || u.username || u.password) throw new FetchError('An address with a port or a password can not be fetched.');
  if (net.isIP(u.hostname.replace(/^\[|\]$/g, ''))) throw new FetchError('An address needs a name, not only numbers.');
  return u;
}

// `ask` and `resolve` are the real ones, except in a test.
function createFetcher({ ask = https.request, resolve = dns.lookup, wait = WAIT, whole = WHOLE } = {}) {
  const one = (u, file, max, until) => new Promise((yes, no) => {
    let over = false;
    const end = (e, v) => { if (over) return; over = true; clearTimeout(clock); if (e) { req.destroy(); no(e); } else yes(v); };
    const req = ask(u, { method: 'GET', lookup: safeLookup(resolve), agent: false, timeout: wait, headers: { 'User-Agent': 'Mozilla/5.0 (compatible; file fetcher)', Accept: '*/*', 'Accept-Encoding': 'identity' } }, res => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) { res.resume(); return end(null, { to: res.headers.location }); }
      if (res.statusCode !== 200) return end(new FetchError(`The address answered with ${res.statusCode}. Nothing was fetched.`));
      if (Number(res.headers['content-length']) > max) return end(new FetchError(`The file is larger than ${Math.round(max / 1048576)} MB.`));
      const out = fs.createWriteStream(file); let n = 0;
      res.on('data', d => { n += d.length; if (n > max) { out.destroy(); end(new FetchError(`The file is larger than ${Math.round(max / 1048576)} MB.`)); } });
      res.on('aborted', () => { out.destroy(); end(new FetchError('The connection broke off.')); });
      res.on('error', () => { out.destroy(); end(new FetchError('The connection broke off.')); });
      out.on('error', e => end(e)); out.on('finish', () => end(null, { size: n }));
      res.pipe(out);
    });
    const clock = setTimeout(() => end(new FetchError('The address took too long to answer.')), Math.max(1, until - Date.now()));
    req.on('timeout', () => end(new FetchError('The address took too long to answer.')));
    req.on('error', e => end(new FetchError(e.code === 'EPRIVATE' ? 'This address does not lead into the public web.' : e.code === 'ENOTFOUND' || e.code === 'EAI_AGAIN' ? 'There is no such address.' : 'The address can not be reached.')));
    req.end();
  });
  return async function fetchFile(address, file, max) {
    const until = Date.now() + whole;
    let u = addressOf(address);
    for (let hop = 0; hop <= MAX_HOPS; hop++) {
      const r = await one(u, file, max, until);
      if (!r.to) return r.size;
      try { u = addressOf(new URL(r.to, u).href); } catch (e) { throw e instanceof FetchError ? new FetchError('The address leads on to one that can not be fetched. ' + e.message) : new FetchError('The address leads on to one that can not be fetched.'); }
    }
    throw new FetchError('The address leads on too many times.');
  };
}

module.exports = { fetchFile: createFetcher(), createFetcher, isPublic, FetchError };
