// Assert-based check of the shared catalog/orders backend. Throwaway port + data file.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const cp = require('child_process');

const port = 3198;
const base = 'http://127.0.0.1:' + port;
const shopFile = path.join(os.tmpdir(), 'rv-shop-test-' + process.pid + '.json');
const child = cp.spawn(process.execPath, [path.join(__dirname, 'server.js')], {
  cwd: __dirname,
  env: Object.assign({}, process.env, { PORT: String(port), SHOP_DATA_FILE: shopFile, AUTH_DATA_FILE: path.join(os.tmpdir(), 'rv-shop-auth-' + process.pid + '.json') }),
  stdio: ['ignore', 'pipe', 'pipe']
});
let log = '';
child.stdout.on('data', d => { log += d; });
child.stderr.on('data', d => { log += d; });

async function call(method, url, body) {
  const r = await fetch(base + url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined
  });
  return { status: r.status, data: await r.json().catch(() => ({})) };
}
function check(name, cond) { assert.ok(cond, name); console.log('PASS ' + name); }

(async () => {
  for (let i = 0; i < 60; i++) {
    try { await call('GET', '/api/catalog'); break; } catch (e) { await new Promise(r => setTimeout(r, 100)); }
  }
  check('server boots', /auth server on/.test(log));

  let r = await call('GET', '/api/catalog');
  check('empty catalog returns null (does not wipe browser copy)', r.status === 200 && r.data.products === null && r.data.orders === null);

  const product = { id: 99, name: 'New Test Lehenga', category: 'evening', price: 7777, stock: 2, active: true, occasion: ['wedding'], style: ['classic'] };
  r = await call('PUT', '/api/catalog', { products: [product] });
  check('product list saved', r.status === 200 && r.data.products === 1);
  r = await call('GET', '/api/catalog');
  check('new product readable by every browser', r.data.products.length === 1 && r.data.products[0].name === product.name);
  check('unset orders stay null', r.data.orders === null);

  const html = await (await fetch(base + '/index.html')).text();
  check('catalog seeded into served HTML', html.indexOf('window.__CATALOG__') > 0 && html.indexOf('New Test Lehenga') > 0);
  check('seed escapes closing script tag', html.indexOf('</script>', html.indexOf('window.__CATALOG__')) > html.indexOf('New Test Lehenga'));

  const order = { id: 1, productId: 99, status: 'Pending', startDate: '2026-12-20', endDate: '2026-12-22' };
  r = await call('PUT', '/api/catalog', { orders: [order] });
  check('order list saved', r.status === 200 && r.data.orders === 1);
  r = await call('GET', '/api/catalog');
  check('orders readable by every browser', r.data.orders.length === 1 && r.data.orders[0].productId === 99);

  const onDisk = JSON.parse(fs.readFileSync(shopFile, 'utf8'));
  check('catalog persisted to disk', onDisk.products.length === 1 && onDisk.orders.length === 1);

  r = await call('PUT', '/api/catalog', {});
  check('empty write is a no-op', r.status === 200);
  r = await call('GET', '/api/catalog');
  check('data survives empty write', r.data.products.length === 1 && r.data.orders.length === 1);

  console.log('ALL SHOP TESTS PASSED');
})().catch(e => { console.error('FAIL:', e.message, '\n' + log); process.exitCode = 1; })
  .finally(() => { child.kill(); for (const f of [shopFile]) { try { fs.unlinkSync(f); } catch (e) {} } });
