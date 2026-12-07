'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const PUBLIC_DIR = path.join(__dirname, 'public');

const OWNER_USERNAME = process.env.OWNER_USERNAME || 'owner';
const OWNER_PASSWORD = process.env.OWNER_PASSWORD || 'nexora123';

/* ---------------- ডেটাবেজ (JSON ফাইল) ---------------- */

let db = null;
let saveTimer = null;

function hashPassword(password, salt) {
  return crypto.scryptSync(String(password), salt, 32).toString('hex');
}

function makeUser(username, password, role, shopId) {
  const salt = crypto.randomBytes(8).toString('hex');
  return {
    id: crypto.randomUUID(),
    username: String(username).trim().toLowerCase(),
    salt,
    passwordHash: hashPassword(password, salt),
    role,
    shopId: shopId || null,
    active: true,
    createdAt: Date.now()
  };
}

function seed() {
  db = {
    users: [],
    shops: [],
    products: [],
    customers: [],
    sales: [],
    payments: [],
    expenses: [],
    sessions: []
  };
  db.users.push(makeUser(OWNER_USERNAME, OWNER_PASSWORD, 'owner', null));
  persistNow();
}

function load() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    seed();
    return;
  }
  try {
    db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  } catch (err) {
    console.error('ডেটাবেজ ফাইল পড়া যায়নি, নতুন ডেটাবেজ তৈরি হচ্ছে:', err.message);
    seed();
  }
  if (!db.expenses) db.expenses = [];
}

function persist() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    persistNow();
  }, 200);
}

function persistNow() {
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, DB_FILE);
}

/* ---------------- সহায়ক ফাংশন ---------------- */

function send(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 2 * 1024 * 1024) {
        reject(new Error('BODY_LARGE'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (err) {
        reject(new Error('BAD_JSON'));
      }
    });
    req.on('error', reject);
  });
}

function getSessionUser(req) {
  const auth = req.headers['authorization'] || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  if (!token) return null;
  const session = db.sessions.find((s) => s.token === token);
  if (!session) return null;
  return db.users.find((u) => u.id === session.userId) || null;
}

function requireAuth(req, res, roles) {
  const user = getSessionUser(req);
  if (!user) {
    send(res, 401, { error: 'UNAUTH' });
    return null;
  }
  if (!user.active) {
    send(res, 403, { error: 'ACCOUNT_DISABLED' });
    return null;
  }
  if (roles && !roles.includes(user.role)) {
    send(res, 403, { error: 'NO_PERMISSION' });
    return null;
  }
  return user;
}

function shopOf(user) {
  return db.shops.find((s) => s.id === user.shopId) || null;
}

function checkShopActive(user, res) {
  if (user.role === 'owner') return true;
  const shop = shopOf(user);
  if (!shop || !shop.active) {
    send(res, 403, { error: 'SHOP_INACTIVE' });
    return false;
  }
  return true;
}

function todayStart() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/* ---------------- API হ্যান্ডলার ---------------- */

const routes = [];

function route(method, pattern, handler) {
  const keys = [];
  const regex = new RegExp(
    '^' +
      pattern.replace(/:[^/]+/g, (m) => {
        keys.push(m.slice(1));
        return '([^/]+)';
      }) +
      '$'
  );
  routes.push({ method, regex, keys, handler });
}

/* ---- লগইন ---- */

route('POST', '/api/login', async (req, res) => {
  const body = await readBody(req);
  const username = String(body.username || '').trim().toLowerCase();
  const password = String(body.password || '');
  const user = db.users.find((u) => u.username === username);
  if (!user || user.passwordHash !== hashPassword(password, user.salt)) {
    return send(res, 401, { error: 'BAD_LOGIN' });
  }
  if (!user.active) {
    return send(res, 403, { error: 'ACCOUNT_DISABLED' });
  }
  if (user.role === 'shop') {
    const shop = shopOf(user);
    if (!shop || !shop.active) {
      return send(res, 403, { error: 'SHOP_INACTIVE' });
    }
  }
  const token = crypto.randomBytes(24).toString('hex');
  db.sessions.push({ token, userId: user.id, createdAt: Date.now() });
  persist();
  send(res, 200, {
    token,
    user: { username: user.username, role: user.role, shopId: user.shopId }
  });
});

route('POST', '/api/logout', async (req, res) => {
  const auth = req.headers['authorization'] || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  db.sessions = db.sessions.filter((s) => s.token !== token);
  persist();
  send(res, 200, { ok: true });
});

route('GET', '/api/me', async (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;
  const shop = user.shopId ? shopOf(user) : null;
  send(res, 200, {
    username: user.username,
    role: user.role,
    shopId: user.shopId,
    shop: shop ? { id: shop.id, name: shop.name, phone: shop.phone, active: shop.active } : null
  });
});

/* ---- ওনার: দোকান ব্যবস্থাপনা ---- */

route('GET', '/api/shops', async (req, res) => {
  const user = requireAuth(req, res, ['owner']);
  if (!user) return;
  const shops = db.shops
    .slice()
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((s) => {
      const shopUsers = db.users.filter((u) => u.shopId === s.id);
      return { ...s, usernames: shopUsers.map((u) => u.username) };
    });
  send(res, 200, { shops });
});

route('GET', '/api/export', async (req, res) => {
  const user = requireAuth(req, res, ['owner']);
  if (!user) return;
  const stamp = new Date().toISOString().slice(0, 10);
  const copy = { ...db, sessions: [] };
  res.writeHead(200, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Disposition': 'attachment; filename="nexora-backup-' + stamp + '.json"',
    'Cache-Control': 'no-cache'
  });
  res.end(JSON.stringify(copy, null, 2));
});

route('POST', '/api/shops', async (req, res) => {
  const user = requireAuth(req, res, ['owner']);
  if (!user) return;
  const body = await readBody(req);
  const name = String(body.name || '').trim();
  const phone = String(body.phone || '').trim();
  const username = String(body.username || '').trim().toLowerCase();
  const password = String(body.password || '');
  if (!name) return send(res, 400, { error: 'NEED_SHOP_NAME' });
  if (!username) return send(res, 400, { error: 'NEED_USERNAME' });
  if (password.length < 4) return send(res, 400, { error: 'SHORT_PASSWORD' });
  if (db.users.some((u) => u.username === username)) {
    return send(res, 400, { error: 'USERNAME_TAKEN' });
  }
  const shop = {
    id: crypto.randomUUID(),
    name,
    phone,
    address: String(body.address || '').trim(),
    active: true,
    createdAt: Date.now()
  };
  db.shops.push(shop);
  db.users.push(makeUser(username, password, 'shop', shop.id));
  persist();
  send(res, 200, { ok: true, shop });
});

route('POST', '/api/shops/:id/toggle', async (req, res) => {
  const user = requireAuth(req, res, ['owner']);
  if (!user) return;
  const shop = db.shops.find((s) => s.id === req.params.id);
  if (!shop) return send(res, 404, { error: 'SHOP_NOT_FOUND' });
  shop.active = !shop.active;
  persist();
  send(res, 200, { ok: true, shop });
});

route('POST', '/api/shops/:id/credentials', async (req, res) => {
  const user = requireAuth(req, res, ['owner']);
  if (!user) return;
  const shop = db.shops.find((s) => s.id === req.params.id);
  if (!shop) return send(res, 404, { error: 'SHOP_NOT_FOUND' });
  const body = await readBody(req);
  const username = String(body.username || '').trim().toLowerCase();
  const password = String(body.password || '');
  if (!username) return send(res, 400, { error: 'NEED_USERNAME' });
  if (password.length < 4) return send(res, 400, { error: 'SHORT_PASSWORD' });
  const taken = db.users.find((u) => u.username === username && u.shopId !== shop.id);
  if (taken) return send(res, 400, { error: 'USERNAME_TAKEN' });
  let shopUser = db.users.find((u) => u.role === 'shop' && u.shopId === shop.id);
  if (!shopUser) {
    shopUser = makeUser(username, password, 'shop', shop.id);
    db.users.push(shopUser);
  } else {
    shopUser.username = username;
    shopUser.salt = crypto.randomBytes(8).toString('hex');
    shopUser.passwordHash = hashPassword(password, shopUser.salt);
  }
  persist();
  send(res, 200, { ok: true });
});

route('POST', '/api/shops/:id/delete', async (req, res) => {
  const user = requireAuth(req, res, ['owner']);
  if (!user) return;
  const shop = db.shops.find((s) => s.id === req.params.id);
  if (!shop) return send(res, 404, { error: 'SHOP_NOT_FOUND' });
  db.shops = db.shops.filter((s) => s.id !== shop.id);
  db.users = db.users.filter((u) => u.shopId !== shop.id);
  db.products = db.products.filter((p) => p.shopId !== shop.id);
  db.customers = db.customers.filter((c) => c.shopId !== shop.id);
  db.sales = db.sales.filter((s) => s.shopId !== shop.id);
  db.payments = db.payments.filter((p) => p.shopId !== shop.id);
  persist();
  send(res, 200, { ok: true });
});

/* ---- প্রোডাক্ট / স্টক ---- */

route('GET', '/api/products', async (req, res) => {
  const user = requireAuth(req, res);
  if (!user || !checkShopActive(user, res)) return;
  const url = new URL(req.url, 'http://x');
  const search = (url.searchParams.get('q') || '').trim().toLowerCase();
  const barcode = (url.searchParams.get('barcode') || '').trim();
  let items = db.products.filter((p) => p.shopId === user.shopId);
  if (barcode) {
    items = items.filter((p) => p.barcode === barcode);
  } else if (search) {
    items = items.filter(
      (p) => p.name.toLowerCase().includes(search) || (p.barcode || '').includes(search)
    );
  }
  items = items.slice().sort((a, b) => b.createdAt - a.createdAt);
  send(res, 200, { products: items });
});

route('POST', '/api/products', async (req, res) => {
  const user = requireAuth(req, res);
  if (!user || !checkShopActive(user, res)) return;
  const body = await readBody(req);
  const name = String(body.name || '').trim();
  if (!name) return send(res, 400, { error: 'NEED_PRODUCT_NAME' });
  const buyPrice = Number(body.buyPrice) || 0;
  const sellPrice = Number(body.sellPrice) || 0;
  const stock = Number(body.stock) || 0;
  const barcode = String(body.barcode || '').trim();
  const unit = String(body.unit || '').trim() || 'পিস';
  let packSize = Math.floor(Number(body.packSize) || 1);
  if (packSize < 1) packSize = 1;
  const lowStock = Math.max(0, Math.floor(Number(body.lowStock) || 0));
  if (barcode && db.products.some((p) => p.shopId === user.shopId && p.barcode === barcode)) {
    return send(res, 400, { error: 'BARCODE_TAKEN' });
  }
  const product = {
    id: crypto.randomUUID(),
    shopId: user.shopId,
    name,
    barcode,
    buyPrice,
    sellPrice,
    stock,
    unit,
    packSize,
    lowStock,
    createdAt: Date.now()
  };
  db.products.push(product);
  persist();
  send(res, 200, { ok: true, product });
});

route('POST', '/api/products/:id', async (req, res) => {
  const user = requireAuth(req, res);
  if (!user || !checkShopActive(user, res)) return;
  const product = db.products.find(
    (p) => p.id === req.params.id && p.shopId === user.shopId
  );
  if (!product) return send(res, 404, { error: 'PRODUCT_NOT_FOUND' });
  const body = await readBody(req);
  if (body.name !== undefined) product.name = String(body.name).trim();
  if (body.barcode !== undefined) product.barcode = String(body.barcode).trim();
  if (body.buyPrice !== undefined) product.buyPrice = Number(body.buyPrice) || 0;
  if (body.sellPrice !== undefined) product.sellPrice = Number(body.sellPrice) || 0;
  if (body.stock !== undefined) product.stock = Number(body.stock) || 0;
  if (body.unit !== undefined) product.unit = String(body.unit).trim() || 'পিস';
  if (body.packSize !== undefined) {
    let ps = Math.floor(Number(body.packSize) || 1);
    if (ps < 1) ps = 1;
    product.packSize = ps;
  }
  if (body.lowStock !== undefined) {
    product.lowStock = Math.max(0, Math.floor(Number(body.lowStock) || 0));
  }
  persist();
  send(res, 200, { ok: true, product });
});

route('POST', '/api/products/:id/delete', async (req, res) => {
  const user = requireAuth(req, res);
  if (!user || !checkShopActive(user, res)) return;
  db.products = db.products.filter(
    (p) => !(p.id === req.params.id && p.shopId === user.shopId)
  );
  persist();
  send(res, 200, { ok: true });
});

/* ---- কাস্টমার ও বাকি ---- */

route('GET', '/api/customers', async (req, res) => {
  const user = requireAuth(req, res);
  if (!user || !checkShopActive(user, res)) return;
  const url = new URL(req.url, 'http://x');
  const search = (url.searchParams.get('q') || '').trim().toLowerCase();
  let items = db.customers.filter((c) => c.shopId === user.shopId);
  if (search) {
    items = items.filter(
      (c) => c.name.toLowerCase().includes(search) || (c.phone || '').includes(search)
    );
  }
  items = items.slice().sort((a, b) => b.createdAt - a.createdAt);
  send(res, 200, { customers: items });
});

route('POST', '/api/customers', async (req, res) => {
  const user = requireAuth(req, res);
  if (!user || !checkShopActive(user, res)) return;
  const body = await readBody(req);
  const name = String(body.name || '').trim();
  if (!name) return send(res, 400, { error: 'NEED_CUSTOMER_NAME' });
  const customer = {
    id: crypto.randomUUID(),
    shopId: user.shopId,
    name,
    phone: String(body.phone || '').trim(),
    address: String(body.address || '').trim(),
    due: 0,
    createdAt: Date.now()
  };
  db.customers.push(customer);
  persist();
  send(res, 200, { ok: true, customer });
});

route('POST', '/api/customers/:id/payment', async (req, res) => {
  const user = requireAuth(req, res);
  if (!user || !checkShopActive(user, res)) return;
  const customer = db.customers.find(
    (c) => c.id === req.params.id && c.shopId === user.shopId
  );
  if (!customer) return send(res, 404, { error: 'CUSTOMER_NOT_FOUND' });
  const body = await readBody(req);
  const amount = Number(body.amount) || 0;
  if (amount <= 0) return send(res, 400, { error: 'BAD_AMOUNT' });
  customer.due = Math.round((customer.due - amount) * 100) / 100;
  db.payments.push({
    id: crypto.randomUUID(),
    shopId: user.shopId,
    customerId: customer.id,
    customerName: customer.name,
    amount,
    createdAt: Date.now()
  });
  persist();
  send(res, 200, { ok: true, customer });
});

route('GET', '/api/customers/:id/ledger', async (req, res) => {
  const user = requireAuth(req, res);
  if (!user || !checkShopActive(user, res)) return;
  const customer = db.customers.find(
    (c) => c.id === req.params.id && c.shopId === user.shopId
  );
  if (!customer) return send(res, 404, { error: 'CUSTOMER_NOT_FOUND' });
  const dues = db.sales
    .filter((s) => s.shopId === user.shopId && s.customerId === customer.id && s.type === 'due')
    .map((s) => ({ type: 'due', amount: s.total, createdAt: s.createdAt }));
  const pays = db.payments
    .filter((p) => p.customerId === customer.id)
    .map((p) => ({ type: 'payment', amount: p.amount, createdAt: p.createdAt }));
  const entries = dues.concat(pays).sort((a, b) => b.createdAt - a.createdAt);
  send(res, 200, {
    customer: { id: customer.id, name: customer.name, phone: customer.phone, due: customer.due },
    entries
  });
});

/* ---- বিক্রি ---- */

route('POST', '/api/sales', async (req, res) => {
  const user = requireAuth(req, res);
  if (!user || !checkShopActive(user, res)) return;
  const body = await readBody(req);
  const items = Array.isArray(body.items) ? body.items : [];
  if (items.length === 0) return send(res, 400, { error: 'NO_ITEMS' });
  const saleType = body.type === 'due' ? 'due' : 'cash';
  const paymentMethod = ['bkash', 'nagad', 'bank'].includes(body.paymentMethod)
    ? body.paymentMethod
    : 'cash';
  let customer = null;
  if (saleType === 'due') {
    const name = String(body.customerName || '').trim();
    if (!name) return send(res, 400, { error: 'NEED_DUE_CUSTOMER' });
    const phone = String(body.customerPhone || '').trim();
    customer = db.customers.find(
      (c) => c.shopId === user.shopId && c.phone && phone && c.phone === phone
    );
    if (!customer) {
      customer = {
        id: crypto.randomUUID(),
        shopId: user.shopId,
        name,
        phone,
        address: '',
        due: 0,
        createdAt: Date.now()
      };
      db.customers.push(customer);
    }
  }

  let total = 0;
  let costTotal = 0;
  const saleItems = [];
  for (const item of items) {
    const product = db.products.find(
      (p) => p.id === item.productId && p.shopId === user.shopId
    );
    if (!product) return send(res, 400, { error: 'PRODUCT_NOT_FOUND' });
    const qty = Number(item.qty) || 0;
    if (qty <= 0) continue;
    if (qty > product.stock) {
      return send(res, 400, {
        error: 'OUT_OF_STOCK',
        params: { name: product.name, stock: product.stock }
      });
    }
    const price = Number(item.price !== undefined ? item.price : product.sellPrice) || 0;
    total += price * qty;
    costTotal += product.buyPrice * qty;
    saleItems.push({
      productId: product.id,
      name: product.name,
      qty,
      price,
      cost: product.buyPrice
    });
  }
  if (saleItems.length === 0) return send(res, 400, { error: 'BAD_QTY' });

  for (const item of saleItems) {
    const product = db.products.find((p) => p.id === item.productId);
    product.stock -= item.qty;
  }

  total = Math.round(total * 100) / 100;
  const sale = {
    id: crypto.randomUUID(),
    shopId: user.shopId,
    items: saleItems,
    total,
    cost: Math.round(costTotal * 100) / 100,
    profit: Math.round((total - costTotal) * 100) / 100,
    type: saleType,
    paymentMethod,
    customerId: customer ? customer.id : null,
    customerName: customer ? customer.name : null,
    createdAt: Date.now()
  };
  if (customer) {
    customer.due = Math.round((customer.due + total) * 100) / 100;
  }
  db.sales.push(sale);
  persist();
  send(res, 200, { ok: true, sale });
});

route('POST', '/api/sales/:id/return', async (req, res) => {
  const user = requireAuth(req, res);
  if (!user || !checkShopActive(user, res)) return;
  const sale = db.sales.find(
    (s) => s.id === req.params.id && s.shopId === user.shopId
  );
  if (!sale) return send(res, 404, { error: 'NOT_FOUND' });
  if (sale.returned) return send(res, 400, { error: 'ALREADY_RETURNED' });
  sale.returned = true;
  sale.returnedAt = Date.now();
  for (const item of sale.items) {
    const product = db.products.find((p) => p.id === item.productId);
    if (product) product.stock += item.qty;
  }
  if (sale.type === 'due' && sale.customerId) {
    const customer = db.customers.find((c) => c.id === sale.customerId);
    if (customer) {
      customer.due = Math.round((customer.due - sale.total) * 100) / 100;
    }
  }
  persist();
  send(res, 200, { ok: true, sale });
});

route('GET', '/api/sales', async (req, res) => {
  const user = requireAuth(req, res);
  if (!user || !checkShopActive(user, res)) return;
  const url = new URL(req.url, 'http://x');
  const range = url.searchParams.get('range') || 'today';
  let start = 0;
  const now = new Date();
  if (range === 'today') {
    start = todayStart();
  } else if (range === 'week') {
    start = todayStart() - 6 * 24 * 3600 * 1000;
  } else if (range === 'month') {
    start = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  }
  const sales = db.sales
    .filter((s) => s.shopId === user.shopId && s.createdAt >= start)
    .sort((a, b) => b.createdAt - a.createdAt);
  send(res, 200, { sales });
});

/* ---- খরচ ---- */

route('GET', '/api/expenses', async (req, res) => {
  const user = requireAuth(req, res);
  if (!user || !checkShopActive(user, res)) return;
  const url = new URL(req.url, 'http://x');
  const range = url.searchParams.get('range') || 'month';
  let start = 0;
  if (range === 'today') start = todayStart();
  else if (range === 'week') start = todayStart() - 6 * 24 * 3600 * 1000;
  else {
    const n = new Date();
    start = new Date(n.getFullYear(), n.getMonth(), 1).getTime();
  }
  const expenses = db.expenses
    .filter((e) => e.shopId === user.shopId && e.createdAt >= start)
    .sort((a, b) => b.createdAt - a.createdAt);
  const total = Math.round(expenses.reduce((a, e) => a + e.amount, 0) * 100) / 100;
  send(res, 200, { expenses, total });
});

route('POST', '/api/expenses', async (req, res) => {
  const user = requireAuth(req, res);
  if (!user || !checkShopActive(user, res)) return;
  const body = await readBody(req);
  const amount = Math.round(Number(body.amount) * 100) / 100;
  if (!amount || amount <= 0) return send(res, 400, { error: 'BAD_AMOUNT' });
  const note = String(body.note || '').trim();
  const expense = {
    id: crypto.randomUUID(),
    shopId: user.shopId,
    note,
    amount,
    createdAt: Date.now()
  };
  db.expenses.push(expense);
  persist();
  send(res, 200, { ok: true, expense });
});

route('POST', '/api/expenses/:id/delete', async (req, res) => {
  const user = requireAuth(req, res);
  if (!user || !checkShopActive(user, res)) return;
  const idx = db.expenses.findIndex(
    (e) => e.id === req.params.id && e.shopId === user.shopId
  );
  if (idx === -1) return send(res, 404, { error: 'NOT_FOUND' });
  db.expenses.splice(idx, 1);
  persist();
  send(res, 200, { ok: true });
});

/* ---- CSV এক্সপোর্ট ---- */

function csvCell(v) {
  const s = String(v == null ? '' : v);
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

function csvRow(cells) {
  return cells.map(csvCell).join(',') + '\r\n';
}

function csvStart(res, filename) {
  res.writeHead(200, {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': 'attachment; filename="' + filename + '"',
    'Cache-Control': 'no-cache'
  });
  res.write('\ufeff');
}

route('GET', '/api/export/sales.csv', async (req, res) => {
  const user = requireAuth(req, res);
  if (!user || !checkShopActive(user, res)) return;
  if (!user.shopId) return send(res, 403, { error: 'NO_PERMISSION' });
  const url = new URL(req.url, 'http://x');
  const range = url.searchParams.get('range') || 'month';
  let start = 0;
  if (range === 'today') start = todayStart();
  else if (range === 'week') start = todayStart() - 6 * 24 * 3600 * 1000;
  else {
    const n = new Date();
    start = new Date(n.getFullYear(), n.getMonth(), 1).getTime();
  }
  const sales = db.sales
    .filter((s) => s.shopId === user.shopId && s.createdAt >= start)
    .sort((a, b) => a.createdAt - b.createdAt);
  csvStart(res, 'nexora-sales.csv');
  res.write(csvRow(['Date', 'Products', 'Total', 'Type', 'Payment', 'Customer', 'Profit', 'Returned']));
  for (const s of sales) {
    res.write(csvRow([
      new Date(s.createdAt).toISOString(),
      s.items.map((i) => i.name + ' x' + i.qty).join('; '),
      s.total,
      s.type === 'due' ? 'Due' : 'Cash',
      s.type === 'cash' ? (s.paymentMethod || 'cash') : '',
      s.customerName || '',
      s.profit,
      s.returned ? 'Yes' : 'No'
    ]));
  }
  res.end();
});

route('GET', '/api/export/expenses.csv', async (req, res) => {
  const user = requireAuth(req, res);
  if (!user || !checkShopActive(user, res)) return;
  if (!user.shopId) return send(res, 403, { error: 'NO_PERMISSION' });
  const url = new URL(req.url, 'http://x');
  const range = url.searchParams.get('range') || 'month';
  let start = 0;
  if (range === 'today') start = todayStart();
  else if (range === 'week') start = todayStart() - 6 * 24 * 3600 * 1000;
  else {
    const n = new Date();
    start = new Date(n.getFullYear(), n.getMonth(), 1).getTime();
  }
  const expenses = db.expenses
    .filter((e) => e.shopId === user.shopId && e.createdAt >= start)
    .sort((a, b) => a.createdAt - b.createdAt);
  csvStart(res, 'nexora-expenses.csv');
  res.write(csvRow(['Date', 'Description', 'Amount']));
  for (const e of expenses) {
    res.write(csvRow([new Date(e.createdAt).toISOString(), e.note, e.amount]));
  }
  res.end();
});

/* ---- মোবাইল স্ক্যানার সেশন ---- */

const scanSessions = new Map();

function cleanScanSessions() {
  const now = Date.now();
  for (const [token, session] of scanSessions) {
    if (now - session.createdAt > 30 * 60 * 1000) scanSessions.delete(token);
  }
}

route('POST', '/api/scan/session', async (req, res) => {
  const user = requireAuth(req, res);
  if (!user || !checkShopActive(user, res)) return;
  if (!user.shopId) return send(res, 403, { error: 'NO_PERMISSION' });
  cleanScanSessions();
  const token = crypto.randomBytes(12).toString('hex');
  scanSessions.set(token, {
    shopId: user.shopId,
    queue: [],
    everPushed: false,
    createdAt: Date.now()
  });
  send(res, 200, { ok: true, token });
});

route('GET', '/api/scan/:token/info', async (req, res) => {
  cleanScanSessions();
  const session = scanSessions.get(req.params.token);
  if (!session) return send(res, 404, { error: 'SCAN_SESSION_GONE' });
  const shop = db.shops.find((s) => s.id === session.shopId);
  send(res, 200, { shopName: shop ? shop.name : '' });
});

route('POST', '/api/scan/:token', async (req, res) => {
  const session = scanSessions.get(req.params.token);
  if (!session) return send(res, 404, { error: 'SCAN_SESSION_GONE' });
  const body = await readBody(req);
  const code = String(body.code || '').trim();
  if (code) {
    session.queue.push(code);
    if (session.queue.length > 50) session.queue.shift();
    session.everPushed = true;
  }
  send(res, 200, { ok: true });
});

route('GET', '/api/scan/:token/pull', async (req, res) => {
  const session = scanSessions.get(req.params.token);
  if (!session) return send(res, 404, { error: 'SCAN_SESSION_GONE' });
  const codes = session.queue.splice(0, session.queue.length);
  send(res, 200, { codes, connected: session.everPushed });
});

route('POST', '/api/scan/:token/close', async (req, res) => {
  scanSessions.delete(req.params.token);
  send(res, 200, { ok: true });
});

/* ---- রিপোর্ট ---- */

route('GET', '/api/reports', async (req, res) => {
  const user = requireAuth(req, res);
  if (!user || !checkShopActive(user, res)) return;
  const shopSales = db.sales.filter((s) => s.shopId === user.shopId);
  const shopPayments = db.payments.filter((p) => p.shopId === user.shopId);

  const activeSales = shopSales.filter((s) => !s.returned);
  const start = todayStart();
  const today = activeSales.filter((s) => s.createdAt >= start);
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
  const month = activeSales.filter((s) => s.createdAt >= monthStart);

  const byMethod = (list) => {
    const m = { cash: 0, bkash: 0, nagad: 0, bank: 0 };
    for (const s of list) {
      if (s.type !== 'cash') continue;
      const k = ['bkash', 'nagad', 'bank'].includes(s.paymentMethod) ? s.paymentMethod : 'cash';
      m[k] = Math.round((m[k] + s.total) * 100) / 100;
    }
    return m;
  };

  const sum = (list) => ({
    total: Math.round(list.reduce((a, s) => a + s.total, 0) * 100) / 100,
    cash:
      Math.round(
        list.filter((s) => s.type === 'cash').reduce((a, s) => a + s.total, 0) * 100
      ) / 100,
    due:
      Math.round(
        list.filter((s) => s.type === 'due').reduce((a, s) => a + s.total, 0) * 100
      ) / 100,
    profit: Math.round(list.reduce((a, s) => a + s.profit, 0) * 100) / 100,
    count: list.length
  });

  const totalDue = Math.round(
    db.customers
      .filter((c) => c.shopId === user.shopId)
      .reduce((a, c) => a + Math.max(0, c.due), 0) * 100
  ) / 100;

  const stockValue = Math.round(
    db.products
      .filter((p) => p.shopId === user.shopId)
      .reduce((a, p) => a + p.buyPrice * p.stock, 0) * 100
  ) / 100;

  const lowStockAll = db.products
    .filter((p) => p.shopId === user.shopId && p.stock <= (p.lowStock || 5))
    .sort((a, b) => a.stock - b.stock);
  const lowStock = lowStockAll.slice(0, 20);
  const lowStockCount = lowStockAll.length;

  const shopExpenses = db.expenses.filter((e) => e.shopId === user.shopId);
  const todayExpense = Math.round(
    shopExpenses.filter((e) => e.createdAt >= start).reduce((a, e) => a + e.amount, 0) * 100
  ) / 100;
  const monthExpense = Math.round(
    shopExpenses.filter((e) => e.createdAt >= monthStart).reduce((a, e) => a + e.amount, 0) * 100
  ) / 100;
  const monthNet = Math.round((month.reduce((a, s) => a + s.profit, 0) - monthExpense) * 100) / 100;

  const topProducts = {};
  for (const s of activeSales) {
    for (const item of s.items) {
      if (!topProducts[item.name]) topProducts[item.name] = { name: item.name, qty: 0, amount: 0 };
      topProducts[item.name].qty += item.qty;
      topProducts[item.name].amount += item.qty * item.price;
    }
  }
  const bestSellers = Object.values(topProducts)
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 10);

  const recentPayments = shopPayments
    .slice()
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 10);

  send(res, 200, {
    today: sum(today),
    month: sum(month),
    allTime: sum(activeSales),
    todayMethods: byMethod(today),
    monthMethods: byMethod(month),
    totalDue,
    stockValue,
    productCount: db.products.filter((p) => p.shopId === user.shopId).length,
    customerCount: db.customers.filter((c) => c.shopId === user.shopId).length,
    lowStock,
    lowStockCount,
    todayExpense,
    monthExpense,
    monthNet,
    bestSellers,
    recentPayments
  });
});

/* ---- স্ট্যাটিক ফাইল ---- */

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8'
};

function serveStatic(res, filePath) {
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('পাওয়া যায়নি');
    }
    const ext = path.extname(filePath).toLowerCase();
    const noCache = ['.html', '.js', '.css'].includes(ext);
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': noCache ? 'no-cache' : 'public, max-age=86400'
    });
    res.end(data);
  });
}

/* ---- সার্ভার ---- */

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    const pathname = decodeURIComponent(url.pathname);

    for (const r of routes) {
      if (r.method !== req.method) continue;
      const match = r.regex.exec(pathname);
      if (match) {
        req.params = {};
        r.keys.forEach((k, i) => {
          req.params[k] = match[i + 1];
        });
        return await r.handler(req, res);
      }
    }

    if (req.method === 'GET' && !pathname.startsWith('/api/')) {
      let filePath = path.join(PUBLIC_DIR, pathname === '/' ? 'index.html' : pathname);
      if (!filePath.startsWith(PUBLIC_DIR)) {
        res.writeHead(403);
        return res.end('নিষিদ্ধ');
      }
      return serveStatic(res, filePath);
    }

    send(res, 404, { error: 'NOT_FOUND' });
  } catch (err) {
    console.error(err);
    send(res, 400, { error: err.message || 'SERVER_ERROR' });
  }
});

load();
server.listen(PORT, () => {
  console.log('');
  console.log('  নেক্সোরা এসএমই চালু হয়েছে');
  console.log('  ঠিকানা: http://localhost:' + PORT);
  console.log('  ওনার লগইন → ইউজারনেম: ' + OWNER_USERNAME + ' | পাসওয়ার্ড: ' + OWNER_PASSWORD);
  console.log('');
});
