'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.NEXORA_DATA_DIR || path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const BACKUP_DIR = path.join(DATA_DIR, 'backups');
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

function verifyPassword(user, password) {
  if (!user || !user.salt || !password) return false;
  return hashPassword(String(password), user.salt) === user.passwordHash;
}

function logActivity(user, action, details) {
  if (!user) return;
  db.activityLog.push({
    id: crypto.randomUUID(),
    shopId: user.shopId || null,
    userId: user.id,
    username: user.username,
    role: user.role,
    action: String(action || ''),
    details: String(details || ''),
    createdAt: Date.now()
  });
  if (db.activityLog.length > 2000) db.activityLog = db.activityLog.slice(-2000);
}

async function requirePassword(req, res, user) {
  const body = await readBody(req);
  if (!verifyPassword(user, String(body.password || ''))) {
    send(res, 403, { error: 'WRONG_PASSWORD' });
    return null;
  }
  return body;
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
    emis: [],
    branches: [],
    vendors: [],
    purchases: [],
    vendorPayments: [],
    employees: [],
    employeePayments: [],
    attendance: [],
    activityLog: [],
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
  if (!db.emis) db.emis = [];
  if (!db.branches) db.branches = [];
  if (!db.vendors) db.vendors = [];
  if (!db.purchases) db.purchases = [];
  if (!db.vendorPayments) db.vendorPayments = [];
  if (!db.employees) db.employees = [];
  if (!db.employeePayments) db.employeePayments = [];
  if (!db.attendance) db.attendance = [];
  if (!db.activityLog) db.activityLog = [];
  for (const c of db.customers) {
    if (!c.membership) c.membership = genMembership();
  }
  for (const s of db.shops) {
    if (s.type !== 'small' && s.type !== 'super') s.type = 'super';
    if (typeof s.category !== 'string') s.category = '';
    if (!s.membershipStart) s.membershipStart = s.createdAt || Date.now();
  }
  for (const u of db.users) {
    if (u.role === 'seller' && u.branchId) {
      const br = db.branches.find((b) => b.id === u.branchId);
      if (!br) {
        u.branchId = null;
        u.branchName = null;
      } else {
        u.branchName = br.name;
      }
    }
  }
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
  autoBackup();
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

function isBranchUser(user) {
  return !!user && user.role === 'branch' && !!user.branchId;
}

function todayStart() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function genMembership() {
  for (;;) {
    const digits = String(crypto.randomInt(0, 1000000000)).padStart(9, '0');
    const mem = digits.replace(/(\d{3})(\d{3})(\d{3})/, '$1 $2 $3');
    if (!db.customers.some((c) => c.membership === mem)) return mem;
  }
}

function autoBackup() {
  try {
    if (!fs.existsSync(BACKUP_DIR)) fs.mkdirSync(BACKUP_DIR, { recursive: true });
    const day = new Date().toISOString().slice(0, 10);
    const file = path.join(BACKUP_DIR, 'backup-' + day + '.json');
    if (!fs.existsSync(file)) {
      const files = fs
        .readdirSync(BACKUP_DIR)
        .filter((f) => f.startsWith('backup-') && f.endsWith('.json'))
        .sort();
      while (files.length >= 7) fs.unlinkSync(path.join(BACKUP_DIR, files.shift()));
      fs.copyFileSync(DB_FILE, file);
    }
  } catch (err) {
    console.error('অটো ব্যাকআপ ব্যর্থ:', err.message);
  }
}

function lastBackupInfo() {
  try {
    const files = fs
      .readdirSync(BACKUP_DIR)
      .filter((f) => f.startsWith('backup-') && f.endsWith('.json'))
      .sort();
    const last = files[files.length - 1];
    if (!last) return null;
    const st = fs.statSync(path.join(BACKUP_DIR, last));
    return { name: last, size: st.size, time: st.mtimeMs };
  } catch (err) {
    return null;
  }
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
  if (user.role === 'shop' || user.role === 'seller' || user.role === 'branch') {
    const shop = shopOf(user);
    if (!shop || !shop.active) {
      return send(res, 403, { error: 'SHOP_INACTIVE' });
    }
  }
  if (user.role === 'branch' && user.branchId) {
    const br = db.branches.find((b) => b.id === user.branchId);
    if (!br || br.active === false) {
      return send(res, 403, { error: 'SHOP_INACTIVE' });
    }
  }
  const token = crypto.randomBytes(24).toString('hex');
  db.sessions.push({ token, userId: user.id, createdAt: Date.now() });
  logActivity(user, 'LOGIN', user.role);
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

route('GET', '/api/activity', async (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;
  let logs = user.role === 'owner'
    ? db.activityLog.slice()
    : db.activityLog.filter(
        (l) =>
          l.shopId === user.shopId &&
          (user.role === 'branch' ? l.userId === user.id : true)
      );
  logs.sort((a, b) => b.createdAt - a.createdAt);
  if (user.role === 'owner') {
    for (const l of logs) {
      const sh = l.shopId ? db.shops.find((s) => s.id === l.shopId) : null;
      l.shopName = sh ? sh.name : '';
    }
  }
  send(res, 200, { logs: logs.slice(0, 300) });
});

route('GET', '/api/me', async (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;
  const shop = user.shopId ? shopOf(user) : null;
  send(res, 200, {
    username: user.username,
    role: user.role,
    shopId: user.shopId,
    sellerName: user.sellerName || null,
    sellerCode: user.sellerCode || null,
    branchId: user.branchId || null,
    branchName: user.branchName || null,
    shop: shop
      ? { id: shop.id, name: shop.name, phone: shop.phone, active: shop.active, type: shop.type, category: shop.category || '' }
      : null
  });
});

/* ---- সেলার ---- */

function genSellerCode(shopId) {
  for (;;) {
    const code = String(crypto.randomInt(1000, 10000));
    if (!db.users.some((u) => u.role === 'seller' && u.shopId === shopId && u.sellerCode === code)) {
      return code;
    }
  }
}

route('GET', '/api/sellers', async (req, res) => {
  const user = requireAuth(req, res, ['shop', 'branch']);
  if (!user || !checkShopActive(user, res)) return;
  const sellers = db.users
    .filter(
      (u) =>
        u.role === 'seller' &&
        u.shopId === user.shopId &&
        (isBranchUser(user) ? u.branchId === user.branchId : true)
    )
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((u) => {
      const emp = db.employees.find((e) => e.userId === u.id);
      return {
        id: u.id,
        sellerName: u.sellerName,
        username: u.username,
        sellerCode: u.sellerCode,
        branchId: u.branchId || null,
        branchName: u.branchName || null,
        employeeId: emp ? emp.id : null,
        designation: emp ? emp.designation : '',
        monthlySalary: emp ? emp.monthlySalary : 0,
        active: u.active,
        createdAt: u.createdAt
      };
    });
  send(res, 200, { sellers, limit: 5 });
});

route('POST', '/api/sellers', async (req, res) => {
  const user = requireAuth(req, res, ['shop', 'branch']);
  if (!user || !checkShopActive(user, res)) return;
  const body = await readBody(req);
  const name = String(body.name || '').trim();
  const username = String(body.username || '').trim().toLowerCase();
  const password = String(body.password || '');
  if (!name) return send(res, 400, { error: 'SELLER_NEED_NAME' });
  if (!username) return send(res, 400, { error: 'NEED_USERNAME' });
  if (password.length < 4) return send(res, 400, { error: 'SHORT_PASSWORD' });
  if (db.users.some((u) => u.username === username)) {
    return send(res, 400, { error: 'USERNAME_TAKEN' });
  }
  const count = db.users.filter((u) => u.role === 'seller' && u.shopId === user.shopId).length;
  if (count >= 5) return send(res, 400, { error: 'SELLER_LIMIT' });
  let branch = null;
  if (isBranchUser(user)) {
    branch = db.branches.find((b) => b.id === user.branchId) || null;
  } else if (body.branchId) {
    branch = db.branches.find((b) => b.id === body.branchId && b.shopId === user.shopId) || null;
    if (!branch) return send(res, 404, { error: 'BRANCH_NOT_FOUND' });
  }
  const seller = makeUser(username, password, 'seller', user.shopId);
  seller.sellerName = name;
  seller.sellerCode = genSellerCode(user.shopId);
  if (branch) {
    seller.branchId = branch.id;
    seller.branchName = branch.name;
  }
  db.users.push(seller);
  logActivity(user, 'SELLER_ADD', name);
  // সেলার = কর্মচারী — কর্মচারী ডাটাবেজে অটো-সিংক
  const employee = {
    id: crypto.randomUUID(),
    shopId: user.shopId,
    userId: seller.id,
    name,
    phone: String(body.phone || '').trim(),
    designation: String(body.designation || '').trim() || 'সেলসম্যান',
    monthlySalary: Math.max(0, Number(body.monthlySalary) || 0),
    active: true,
    createdAt: Date.now()
  };
  db.employees.push(employee);
  persist();
  send(res, 200, {
    ok: true,
    seller: {
      id: seller.id,
      sellerName: seller.sellerName,
      username: seller.username,
      sellerCode: seller.sellerCode,
      branchId: seller.branchId || null,
      branchName: seller.branchName || null,
      employeeId: employee.id,
      active: seller.active,
      createdAt: seller.createdAt
    }
  });
});

route('POST', '/api/sellers/:id/toggle', async (req, res) => {
  const user = requireAuth(req, res, ['shop']);
  if (!user || !checkShopActive(user, res)) return;
  const seller = db.users.find(
    (u) => u.role === 'seller' && u.id === req.params.id && u.shopId === user.shopId
  );
  if (!seller) return send(res, 404, { error: 'SELLER_NOT_FOUND' });
  seller.active = !seller.active;
  logActivity(user, 'SELLER_TOGGLE', seller.sellerName || seller.username);
  // সিঙ্ক: লগইন বন্ধ/চালু = কর্মচারীও বন্ধ/চালু
  const linkedEmp = db.employees.find((e) => e.userId === seller.id);
  if (linkedEmp) linkedEmp.active = seller.active;
  persist();
  send(res, 200, { ok: true, seller: { id: seller.id, active: seller.active } });
});

route('POST', '/api/sellers/:id/delete', async (req, res) => {
  const user = requireAuth(req, res, ['shop']);
  if (!user || !checkShopActive(user, res)) return;
  const idx = db.users.findIndex(
    (u) => u.role === 'seller' && u.id === req.params.id && u.shopId === user.shopId
  );
  if (idx === -1) return send(res, 404, { error: 'SELLER_NOT_FOUND' });
  const body = await requirePassword(req, res, user);
  if (!body) return;
  const removed = db.users.splice(idx, 1)[0];
  logActivity(user, 'SELLER_DELETE', removed.sellerName || removed.username);
  db.sessions = db.sessions.filter((s) => s.userId !== removed.id);
  // সিঙ্ক: সেলার মুছলে লিংকড কর্মচারীও মুছে যায় (পেমেন্ট রেকর্ড থাকলে শুধু লিংক খুলে যায়)
  const empIdx = db.employees.findIndex((e) => e.userId === removed.id);
  if (empIdx !== -1) {
    const emp = db.employees[empIdx];
    if (db.employeePayments.some((p) => p.employeeId === emp.id)) {
      delete emp.userId;
    } else {
      db.employees.splice(empIdx, 1);
      db.attendance = db.attendance.filter((a) => a.employeeId !== emp.id);
    }
  }
  persist();
  send(res, 200, { ok: true });
});

route('POST', '/api/sellers/:id/password', async (req, res) => {
  const user = requireAuth(req, res, ['shop']);
  if (!user || !checkShopActive(user, res)) return;
  const seller = db.users.find(
    (u) => u.role === 'seller' && u.id === req.params.id && u.shopId === user.shopId
  );
  if (!seller) return send(res, 404, { error: 'SELLER_NOT_FOUND' });
  const body = await readBody(req);
  const password = String(body.password || '');
  if (password.length < 4) return send(res, 400, { error: 'SHORT_PASSWORD' });
  seller.salt = crypto.randomBytes(8).toString('hex');
  seller.passwordHash = hashPassword(password, seller.salt);
  persist();
  send(res, 200, { ok: true });
});

/* ---- শাখা ---- */

function branchStatsFor(shopId, start, monthStart, activeSales, shopPayments, shopEmis) {
  const rows = [];
  const branches = db.branches
    .filter((b) => b.shopId === shopId)
    .sort((a, b) => a.createdAt - b.createdAt);
  if (branches.length === 0) return rows;
  const statsFor = (id, name, active) => {
    const mySales = activeSales.filter((s) => (s.branchId || null) === id);
    const myToday = mySales.filter((s) => s.createdAt >= start);
    const myMonth = mySales.filter((s) => s.createdAt >= monthStart);
    const myPayments = shopPayments.filter(
      (p) => (p.branchId || null) === id && p.createdAt >= monthStart
    );
    return {
      id,
      name,
      active,
      todayTotal: Math.round(myToday.reduce((a, s) => a + s.total, 0) * 100) / 100,
      todayCount: myToday.length,
      monthTotal: Math.round(myMonth.reduce((a, s) => a + s.total, 0) * 100) / 100,
      monthDue:
        Math.round(
          myMonth.filter((s) => s.type === 'due').reduce((a, s) => a + s.total, 0) * 100
        ) / 100,
      monthCollected: Math.round(myPayments.reduce((a, p) => a + p.amount, 0) * 100) / 100
    };
  };
  rows.push(statsFor(null, '__main__', true));
  for (const b of branches) rows.push(statsFor(b.id, b.name, b.active !== false));
  return rows;
}

route('GET', '/api/branches', async (req, res) => {
  const user = requireAuth(req, res, ['shop', 'branch']);
  if (!user || !checkShopActive(user, res)) return;
  const branches = db.branches
    .filter((b) => b.shopId === user.shopId && (isBranchUser(user) ? b.id === user.branchId : true))
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((b) => {
      const bu = db.users.find((u) => u.role === 'branch' && u.branchId === b.id);
      return {
        id: b.id,
        name: b.name,
        active: b.active !== false,
        username: bu ? bu.username : null,
        sellerCount: db.users.filter((u) => u.role === 'seller' && u.branchId === b.id).length,
        saleCount: db.sales.filter((s) => s.shopId === user.shopId && s.branchId === b.id && !s.returned).length,
        createdAt: b.createdAt
      };
    });
  send(res, 200, { branches, isSuper: !isBranchUser(user) && shopOf(user).type === 'super' });
});

route('POST', '/api/branches', async (req, res) => {
  const user = requireAuth(req, res, ['shop']);
  if (!user || !checkShopActive(user, res)) return;
  if (shopOf(user).type !== 'super') return send(res, 403, { error: 'BRANCH_ONLY_SUPER' });
  const body = await readBody(req);
  const name = String(body.name || '').trim();
  if (!name) return send(res, 400, { error: 'NEED_BRANCH_NAME' });
  const username = String(body.username || '').trim().toLowerCase();
  const password = String(body.password || '');
  if (username && password.length < 4) return send(res, 400, { error: 'SHORT_PASSWORD' });
  if (username && db.users.some((u) => u.username === username)) {
    return send(res, 400, { error: 'USERNAME_TAKEN' });
  }
  const branch = {
    id: crypto.randomUUID(),
    shopId: user.shopId,
    name,
    active: true,
    createdAt: Date.now()
  };
  db.branches.push(branch);
  if (username) {
    const bu = makeUser(username, password, 'branch', user.shopId);
    bu.branchId = branch.id;
    bu.branchName = branch.name;
    db.users.push(bu);
  }
  logActivity(user, 'BRANCH_ADD', name);
  persist();
  send(res, 200, { ok: true, branch });
});

route('POST', '/api/branches/:id/credentials', async (req, res) => {
  const user = requireAuth(req, res, ['shop']);
  if (!user || !checkShopActive(user, res)) return;
  const branch = db.branches.find((b) => b.id === req.params.id && b.shopId === user.shopId);
  if (!branch) return send(res, 404, { error: 'BRANCH_NOT_FOUND' });
  const body = await readBody(req);
  const username = String(body.username || '').trim().toLowerCase();
  const password = String(body.password || '');
  if (!username) return send(res, 400, { error: 'NEED_USERNAME' });
  if (password.length < 4) return send(res, 400, { error: 'SHORT_PASSWORD' });
  const existing = db.users.find((u) => u.username === username);
  if (existing && !(existing.role === 'branch' && existing.branchId === branch.id)) {
    return send(res, 400, { error: 'USERNAME_TAKEN' });
  }
  let bu = existing || db.users.find((u) => u.role === 'branch' && u.branchId === branch.id) || null;
  if (!bu) {
    bu = makeUser(username, password, 'branch', user.shopId);
    bu.branchId = branch.id;
    bu.branchName = branch.name;
    db.users.push(bu);
  } else {
    bu.username = username;
  }
  const salt = crypto.randomBytes(8).toString('hex');
  bu.salt = salt;
  bu.passwordHash = hashPassword(password, salt);
  bu.active = true;
  logActivity(user, 'BRANCH_LOGIN_SET', branch.name + ' — ' + username);
  persist();
  send(res, 200, { ok: true, username: bu.username });
});

route('POST', '/api/branches/:id/toggle', async (req, res) => {
  const user = requireAuth(req, res, ['shop']);
  if (!user || !checkShopActive(user, res)) return;
  const branch = db.branches.find((b) => b.id === req.params.id && b.shopId === user.shopId);
  if (!branch) return send(res, 404, { error: 'BRANCH_NOT_FOUND' });
  branch.active = branch.active === false;
  persist();
  send(res, 200, { ok: true, branch });
});

route('POST', '/api/branches/:id/delete', async (req, res) => {
  const user = requireAuth(req, res, ['shop']);
  if (!user || !checkShopActive(user, res)) return;
  const idx = db.branches.findIndex((b) => b.id === req.params.id && b.shopId === user.shopId);
  if (idx === -1) return send(res, 404, { error: 'BRANCH_NOT_FOUND' });
  const removed = db.branches.splice(idx, 1)[0];
  for (const u of db.users) {
    if (u.branchId === removed.id) {
      u.branchId = null;
      u.branchName = null;
    }
  }
  const removedLoginIds = [];
  db.users = db.users.filter((u) => {
    if (u.role === 'branch' && u.branchId === removed.id) {
      removedLoginIds.push(u.id);
      return false;
    }
    return true;
  });
  if (removedLoginIds.length) {
    db.sessions = db.sessions.filter((s) => !removedLoginIds.includes(s.userId));
  }
  logActivity(user, 'BRANCH_DELETE', removed.name);
  persist();
  send(res, 200, { ok: true });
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
  const type = body.type === 'small' ? 'small' : 'super';
  const shop = {
    id: crypto.randomUUID(),
    name,
    phone,
    address: String(body.address || '').trim(),
    type,
    category: String(body.category || '').trim(),
    membershipStart: Date.now(),
    active: true,
    createdAt: Date.now()
  };
  db.shops.push(shop);
  db.users.push(makeUser(username, password, 'shop', shop.id));
  logActivity(user, 'SHOP_ADD', shop.name);
  persist();
  send(res, 200, { ok: true, shop });
});

route('POST', '/api/shops/:id/toggle', async (req, res) => {
  const user = requireAuth(req, res, ['owner']);
  if (!user) return;
  const shop = db.shops.find((s) => s.id === req.params.id);
  if (!shop) return send(res, 404, { error: 'SHOP_NOT_FOUND' });
  shop.active = !shop.active;
  logActivity(user, 'SHOP_TOGGLE', shop.name + ' — ' + (shop.active ? 'ON' : 'OFF'));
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
  const body = await requirePassword(req, res, user);
  if (!body) return;
  const shop = db.shops.find((s) => s.id === req.params.id);
  if (!shop) return send(res, 404, { error: 'SHOP_NOT_FOUND' });
  db.shops = db.shops.filter((s) => s.id !== shop.id);
  db.users = db.users.filter((u) => u.shopId !== shop.id);
  db.products = db.products.filter((p) => p.shopId !== shop.id);
  db.customers = db.customers.filter((c) => c.shopId !== shop.id);
  db.sales = db.sales.filter((s) => s.shopId !== shop.id);
  db.payments = db.payments.filter((p) => p.shopId !== shop.id);
  logActivity(user, 'SHOP_DELETE', shop.name);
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
  if (buyPrice > 0 && sellPrice > 0 && sellPrice < buyPrice) {
    return send(res, 400, { error: 'SELL_LT_BUY' });
  }
  const stock = Number(body.stock) || 0;
  const barcode = String(body.barcode || '').trim();
  const unit = String(body.unit || '').trim() || 'পিস';
  let packSize = Math.floor(Number(body.packSize) || 1);
  if (packSize < 1) packSize = 1;
  const lowStock = Math.max(0, Math.floor(Number(body.lowStock) || 0));
  const warrantyMonths = Math.max(0, Math.floor(Number(body.warrantyMonths) || 0));
  let vendor = null;
  if (body.vendorId) {
    vendor = db.vendors.find((v) => v.id === body.vendorId && v.shopId === user.shopId) || null;
  }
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
    category: String(body.category || '').trim(),
    size: String(body.size || '').trim(),
    company: String(body.company || '').trim().slice(0, 80),
    lowStock,
    warrantyMonths,
    vendorId: vendor ? vendor.id : null,
    vendorName: vendor ? vendor.name : null,
    createdAt: Date.now()
  };
  db.products.push(product);
  logActivity(user, 'PRODUCT_ADD', product.name);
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
  if (body.buyPrice !== undefined && body.sellPrice !== undefined) {
    const nb = Number(body.buyPrice) || 0;
    const ns = Number(body.sellPrice) || 0;
    if (nb > 0 && ns > 0 && ns < nb) return send(res, 400, { error: 'SELL_LT_BUY' });
  }
  if (body.sellPrice !== undefined) product.sellPrice = Number(body.sellPrice) || 0;
  if (body.stock !== undefined) product.stock = Number(body.stock) || 0;
  if (body.unit !== undefined) product.unit = String(body.unit).trim() || 'পিস';
  if (body.packSize !== undefined) {
    let ps = Math.floor(Number(body.packSize) || 1);
    if (ps < 1) ps = 1;
    product.packSize = ps;
  }
  if (body.category !== undefined) product.category = String(body.category).trim();
  if (body.size !== undefined) product.size = String(body.size).trim();
  if (body.company !== undefined) product.company = String(body.company).trim().slice(0, 80);
  if (body.lowStock !== undefined) {
    product.lowStock = Math.max(0, Math.floor(Number(body.lowStock) || 0));
  }
  if (body.warrantyMonths !== undefined) {
    product.warrantyMonths = Math.max(0, Math.floor(Number(body.warrantyMonths) || 0));
  }
  if (body.vendorId !== undefined) {
    const v = body.vendorId
      ? db.vendors.find((x) => x.id === body.vendorId && x.shopId === user.shopId)
      : null;
    product.vendorId = v ? v.id : null;
    product.vendorName = v ? v.name : null;
  }
  logActivity(user, 'PRODUCT_EDIT', product.name);
  persist();
  send(res, 200, { ok: true, product });
});

route('POST', '/api/products/:id/delete', async (req, res) => {
  const user = requireAuth(req, res);
  if (!user || !checkShopActive(user, res)) return;
  const prod = db.products.find(
    (p) => p.id === req.params.id && p.shopId === user.shopId
  );
  if (!prod) return send(res, 404, { error: 'NOT_FOUND' });
  const body = await requirePassword(req, res, user);
  if (!body) return;
  db.products = db.products.filter(
    (p) => !(p.id === req.params.id && p.shopId === user.shopId)
  );
  logActivity(user, 'PRODUCT_DELETE', prod.name);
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
    const memSearch = search.replace(/\s+/g, '');
    items = items.filter(
      (c) =>
        c.name.toLowerCase().includes(search) ||
        (c.phone || '').includes(search) ||
        (c.membership || '').replace(/\s+/g, '').includes(memSearch)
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
    membership: genMembership(),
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
    sellerId: user.id,
    sellerName: user.sellerName || user.username,
    sellerCode: user.sellerCode || null,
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
  const devices = [];
  for (const s of db.sales.filter(
    (s) => s.shopId === user.shopId && s.customerId === customer.id && !s.returned
  )) {
    for (const it of s.items) {
      if (it.imei || it.warrantyMonths > 0) {
        devices.push({
          saleId: s.id,
          name: it.name,
          qty: it.qty,
          imei: it.imei || null,
          warrantyMonths: it.warrantyMonths || 0,
          warrantyEnd: it.warrantyEnd || null,
          createdAt: s.createdAt
        });
      }
    }
  }
  const entries = dues.concat(pays).sort((a, b) => b.createdAt - a.createdAt);
  send(res, 200, {
    customer: {
      id: customer.id,
      name: customer.name,
      phone: customer.phone,
      membership: customer.membership,
      due: customer.due
    },
    entries,
    devices
  });
});

/* ---- বিক্রি ---- */

route('POST', '/api/sales', async (req, res) => {
  const user = requireAuth(req, res);
  if (!user || !checkShopActive(user, res)) return;
  const body = await readBody(req);
  const items = Array.isArray(body.items) ? body.items : [];
  if (items.length === 0) return send(res, 400, { error: 'NO_ITEMS' });
  const saleType = body.type === 'due' ? 'due' : body.type === 'emi' ? 'emi' : 'cash';
  const paymentMethod = ['bkash', 'nagad', 'bank'].includes(body.paymentMethod)
    ? body.paymentMethod
    : 'cash';
  const shop = shopOf(user);
  if (saleType === 'emi' && shop.type !== 'super') {
    return send(res, 403, { error: 'EMI_NOT_AVAILABLE' });
  }
  let emiDown = 0;
  let emiMonths = 0;
  if (saleType === 'emi') {
    emiDown = Math.max(0, round2(Number(body.down) || 0));
    emiMonths = Math.floor(Number(body.months) || 0);
    if (emiMonths < 1 || emiMonths > 36) return send(res, 400, { error: 'BAD_MONTHS' });
  }
  let customer = null;
  if (body.customerId) {
    customer =
      db.customers.find((c) => c.id === body.customerId && c.shopId === user.shopId) || null;
  }
  if ((saleType === 'due' || saleType === 'emi') && !customer) {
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
        membership: genMembership(),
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
      cost: product.buyPrice,
      company: product.company || null,
      imei: String(item.imei || '').trim() || null,
      warrantyMonths: product.warrantyMonths > 0 ? product.warrantyMonths : 0
    });
  }
  if (saleItems.length === 0) return send(res, 400, { error: 'BAD_QTY' });

  for (const item of saleItems) {
    const product = db.products.find((p) => p.id === item.productId);
    product.stock -= item.qty;
  }

  total = Math.round(total * 100) / 100;
  if (saleType === 'emi' && emiDown > total) {
    return send(res, 400, { error: 'BAD_DOWN' });
  }
  shop.receiptSeq = (shop.receiptSeq || 0) + 1;
  const sale = {
    id: crypto.randomUUID(),
    receiptNo: 'INV-' + String(shop.receiptSeq).padStart(6, '0'),
    shopId: user.shopId,
    items: saleItems,
    total,
    cost: Math.round(costTotal * 100) / 100,
    profit: Math.round((total - costTotal) * 100) / 100,
    type: saleType,
    paymentMethod,
    customerId: customer ? customer.id : null,
    customerName: customer ? customer.name : null,
    membership: customer ? customer.membership : null,
    sellerId: user.id,
    sellerName: user.sellerName || user.username,
    sellerCode: user.sellerCode || null,
    branchId: user.branchId || null,
    branchName: user.branchName || null,
    createdAt: Date.now()
  };
  for (const si of saleItems) {
    if (si.warrantyMonths > 0) {
      const we = new Date(sale.createdAt);
      we.setMonth(we.getMonth() + si.warrantyMonths);
      si.warrantyEnd = we.getTime();
    }
  }
  if (customer && saleType === 'due') {
    customer.due = Math.round((customer.due + total) * 100) / 100;
  }
  db.sales.push(sale);
  logActivity(user, 'SALE', sale.receiptNo + ' — ' + String(total));
  if (saleType === 'emi') {
    const remaining = round2(total - emiDown);
    const perInstall = Math.round((remaining / emiMonths) * 100) / 100;
    const firstDue = new Date(sale.createdAt);
    firstDue.setMonth(firstDue.getMonth() + 1);
    const emi = {
      id: crypto.randomUUID(),
      shopId: user.shopId,
      saleId: sale.id,
      customerId: customer ? customer.id : null,
      customerName: customer ? customer.name : null,
      membership: customer ? customer.membership : null,
      total,
      down: emiDown,
      months: emiMonths,
      perInstall,
      paidAmount: emiDown,
      paidCount: 0,
      remaining,
      status: remaining <= 0 ? 'completed' : 'active',
      nextDue: remaining <= 0 ? null : firstDue.getTime(),
      method: paymentMethod,
      payments: emiDown > 0 ? [{ date: sale.createdAt, amount: emiDown, method: paymentMethod }] : [],
      createdAt: sale.createdAt
    };
    sale.emiId = emi.id;
    db.emis.push(emi);
  }
  persist();
  send(res, 200, { ok: true, sale, emi: saleType === 'emi' ? db.emis[db.emis.length - 1] : null });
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
  if (sale.emiId) {
    const plan = db.emis.find((e) => e.id === sale.emiId);
    if (plan) {
      plan.status = 'cancelled';
      plan.remaining = 0;
      plan.nextDue = null;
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
    .filter(
      (s) =>
        s.shopId === user.shopId &&
        s.createdAt >= start &&
        (isBranchUser(user) ? s.branchId === user.branchId : true)
    )
    .sort((a, b) => b.createdAt - a.createdAt);
  send(res, 200, { sales });
});

route('GET', '/api/sales/by-receipt/:no', async (req, res) => {
  const user = requireAuth(req, res);
  if (!user || !checkShopActive(user, res)) return;
  const no = String(req.params.no || '').trim();
  const sale = db.sales.find(
    (s) =>
      s.receiptNo === no &&
      s.shopId === user.shopId &&
      (isBranchUser(user) ? s.branchId === user.branchId : true)
  );
  if (!sale) return send(res, 404, { error: 'NOT_FOUND' });
  send(res, 200, { sale });
});

route('GET', '/api/sales/:id', async (req, res) => {
  const user = requireAuth(req, res);
  if (!user || !checkShopActive(user, res)) return;
  const sale = db.sales.find(
    (s) =>
      s.id === req.params.id &&
      s.shopId === user.shopId &&
      (isBranchUser(user) ? s.branchId === user.branchId : true)
  );
  if (!sale) return send(res, 404, { error: 'NOT_FOUND' });
  send(res, 200, { sale });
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
    .filter(
      (e) =>
        e.shopId === user.shopId &&
        e.createdAt >= start &&
        (isBranchUser(user) ? e.branchId === user.branchId : true)
    )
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
    branchId: isBranchUser(user) ? user.branchId : null,
    branchName: isBranchUser(user) ? user.branchName : null,
    note,
    amount,
    createdAt: Date.now()
  };
  db.expenses.push(expense);
  logActivity(user, 'EXPENSE_ADD', expense.note + ' — ' + String(expense.amount));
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
  const body = await requirePassword(req, res, user);
  if (!body) return;
  const exp = db.expenses[idx];
  db.expenses.splice(idx, 1);
  logActivity(user, 'EXPENSE_DELETE', exp.note + ' — ' + String(exp.amount));
  persist();
  send(res, 200, { ok: true });
});

/* ---- সরবরাহকারী (ভেন্ডর) ---- */

function vendorDueOf(vendorId) {
  const dueBuy = db.purchases
    .filter((p) => p.vendorId === vendorId && p.payType === 'due')
    .reduce((a, p) => a + p.total, 0);
  const paid = db.vendorPayments
    .filter((x) => x.vendorId === vendorId)
    .reduce((a, x) => a + x.amount, 0);
  return Math.round((dueBuy - paid) * 100) / 100;
}

route('GET', '/api/vendors', async (req, res) => {
  const user = requireAuth(req, res, ['shop']);
  if (!user || !checkShopActive(user, res)) return;
  const vendors = db.vendors
    .filter((v) => v.shopId === user.shopId)
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((v) => {
      const purchases = db.purchases.filter((p) => p.vendorId === v.id);
      return {
        id: v.id,
        name: v.name,
        phone: v.phone,
        note: v.note,
        createdAt: v.createdAt,
        totalPurchased: Math.round(purchases.reduce((a, p) => a + p.total, 0) * 100) / 100,
        due: vendorDueOf(v.id)
      };
    });
  send(res, 200, { vendors });
});

route('POST', '/api/vendors', async (req, res) => {
  const user = requireAuth(req, res, ['shop']);
  if (!user || !checkShopActive(user, res)) return;
  const body = await readBody(req);
  const name = String(body.name || '').trim();
  if (!name) return send(res, 400, { error: 'NEED_VENDOR_NAME' });
  const vendor = {
    id: crypto.randomUUID(),
    shopId: user.shopId,
    name,
    phone: String(body.phone || '').trim(),
    note: String(body.note || '').trim(),
    createdAt: Date.now()
  };
  db.vendors.push(vendor);
  logActivity(user, 'VENDOR_ADD', vendor.name);
  persist();
  send(res, 200, { ok: true, vendor });
});

route('POST', '/api/vendors/:id', async (req, res) => {
  const user = requireAuth(req, res, ['shop']);
  if (!user || !checkShopActive(user, res)) return;
  const vendor = db.vendors.find(
    (v) => v.id === req.params.id && v.shopId === user.shopId
  );
  if (!vendor) return send(res, 404, { error: 'VENDOR_NOT_FOUND' });
  const body = await readBody(req);
  if (body.name !== undefined) {
    const name = String(body.name).trim();
    if (!name) return send(res, 400, { error: 'NEED_VENDOR_NAME' });
    vendor.name = name;
  }
  if (body.phone !== undefined) vendor.phone = String(body.phone).trim();
  if (body.note !== undefined) vendor.note = String(body.note).trim();
  persist();
  send(res, 200, { ok: true, vendor });
});

route('POST', '/api/vendors/:id/delete', async (req, res) => {
  const user = requireAuth(req, res, ['shop']);
  if (!user || !checkShopActive(user, res)) return;
  const body = await requirePassword(req, res, user);
  if (!body) return;
  const idx = db.vendors.findIndex(
    (v) => v.id === req.params.id && v.shopId === user.shopId
  );
  if (idx === -1) return send(res, 404, { error: 'VENDOR_NOT_FOUND' });
  if (db.purchases.some((p) => p.vendorId === req.params.id)) {
    return send(res, 400, { error: 'VENDOR_IN_USE' });
  }
  const vendor = db.vendors[idx];
  db.vendors.splice(idx, 1);
  logActivity(user, 'VENDOR_DELETE', vendor.name);
  persist();
  send(res, 200, { ok: true });
});

route('POST', '/api/vendors/:id/pay', async (req, res) => {
  const user = requireAuth(req, res, ['shop']);
  if (!user || !checkShopActive(user, res)) return;
  const vendor = db.vendors.find(
    (v) => v.id === req.params.id && v.shopId === user.shopId
  );
  if (!vendor) return send(res, 404, { error: 'VENDOR_NOT_FOUND' });
  const body = await readBody(req);
  const amount = Math.round(Number(body.amount) * 100) / 100;
  if (!amount || amount <= 0) return send(res, 400, { error: 'BAD_AMOUNT' });
  db.vendorPayments.push({
    id: crypto.randomUUID(),
    shopId: user.shopId,
    vendorId: vendor.id,
    amount,
    createdAt: Date.now()
  });
  logActivity(user, 'VENDOR_PAY', vendor.name + ' — ' + String(amount));
  persist();
  send(res, 200, { ok: true, due: vendorDueOf(vendor.id) });
});

route('GET', '/api/purchases', async (req, res) => {
  const user = requireAuth(req, res, ['shop']);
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
  const purchases = db.purchases
    .filter((p) => p.shopId === user.shopId && p.createdAt >= start)
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 300);
  send(res, 200, { purchases });
});

route('POST', '/api/purchases', async (req, res) => {
  const user = requireAuth(req, res, ['shop']);
  if (!user || !checkShopActive(user, res)) return;
  const body = await readBody(req);
  const vendor = db.vendors.find(
    (v) => v.id === body.vendorId && v.shopId === user.shopId
  );
  if (!vendor) return send(res, 400, { error: 'VENDOR_NOT_FOUND' });
  const items = Array.isArray(body.items) ? body.items : [];
  const purchaseItems = [];
  for (const it of items) {
    const qty = Math.max(0, Number(it.qty) || 0);
    const buyPrice = Math.max(0, Number(it.buyPrice) || 0);
    if (!qty) continue;
    if (it.productId) {
      const product = db.products.find(
        (p) => p.id === it.productId && p.shopId === user.shopId
      );
      if (!product) return send(res, 404, { error: 'PRODUCT_NOT_FOUND' });
      product.stock = (Number(product.stock) || 0) + qty;
      const usePrice = buyPrice > 0 ? buyPrice : Number(product.buyPrice) || 0;
      if (buyPrice > 0) product.buyPrice = buyPrice;
      product.vendorId = vendor.id;
      product.vendorName = vendor.name;
      purchaseItems.push({ productId: product.id, name: product.name, qty, buyPrice: usePrice });
    } else {
      const name = String(it.name || '').trim();
      if (!name) return send(res, 400, { error: 'NEED_PRODUCT_NAME' });
      const sellPrice = Math.max(0, Number(it.sellPrice) || 0);
      if (!sellPrice) return send(res, 400, { error: 'NEED_SELL_PRICE' });
      const product = {
        id: crypto.randomUUID(),
        shopId: user.shopId,
        name,
        barcode: '',
        buyPrice,
        sellPrice,
        stock: qty,
        unit: String(it.unit || '').trim() || 'পিস',
        packSize: 1,
        lowStock: 0,
        warrantyMonths: 0,
        vendorId: vendor.id,
        vendorName: vendor.name,
        createdAt: Date.now()
      };
      db.products.push(product);
      purchaseItems.push({ productId: product.id, name, qty, buyPrice });
    }
  }
  if (purchaseItems.length === 0) return send(res, 400, { error: 'PURCHASE_NO_ITEMS' });
  const total = Math.round(purchaseItems.reduce((a, i) => a + i.qty * i.buyPrice, 0) * 100) / 100;
  const purchase = {
    id: crypto.randomUUID(),
    shopId: user.shopId,
    vendorId: vendor.id,
    vendorName: vendor.name,
    items: purchaseItems,
    total,
    payType: body.payType === 'due' ? 'due' : 'cash',
    createdAt: Date.now()
  };
  db.purchases.push(purchase);
  persist();
  send(res, 200, { ok: true, purchase });
});

/* ---- কর্মচারী (এমপ্লয়ি) ---- */

const KIND_LABELS = {
  salary: 'বেতন',
  bonus: 'বোনাস',
  advance: 'অ্যাডভান্স'
};

function monthDates(month) {
  const m = /^\d{4}-\d{2}$/.test(String(month || ''))
    ? String(month)
    : new Date().toISOString().slice(0, 7);
  const first = new Date(m + '-01T00:00:00Z');
  const next = new Date(first);
  next.setUTCMonth(next.getUTCMonth() + 1);
  return { m, from: m + '-01', to: next.toISOString().slice(0, 10) };
}

function employeeStats(emp, from, to) {
  const pays = db.employeePayments.filter((p) => p.employeeId === emp.id);
  const sum = (kind) =>
    Math.round(
      pays.filter((p) => p.kind === kind).reduce((a, p) => a + p.amount, 0) * 100
    ) / 100;
  const att = db.attendance.filter((a) => a.employeeId === emp.id);
  return {
    totalPaid: Math.round(pays.reduce((a, p) => a + p.amount, 0) * 100) / 100,
    totalSalaryPaid: sum('salary'),
    totalBonus: sum('bonus'),
    totalAdvance: sum('advance'),
    thisMonthPresent: att.filter((a) => a.status === 'present' && a.date >= from && a.date < to).length,
    thisMonthAbsent: att.filter((a) => a.status === 'absent' && a.date >= from && a.date < to).length
  };
}

route('GET', '/api/employees', async (req, res) => {
  const user = requireAuth(req, res, ['shop', 'branch']);
  if (!user || !checkShopActive(user, res)) return;
  const { from, to } = monthDates();
  const employees = db.employees
    .filter((e) => e.shopId === user.shopId && (isBranchUser(user) ? e.branchId === user.branchId : true))
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((e) => {
      const u = e.userId ? db.users.find((x) => x.id === e.userId) : null;
      return Object.assign({}, e, employeeStats(e, from, to), {
        hasLogin: !!u,
        username: u ? u.username : '',
        loginActive: u ? u.active : false
      });
    });
  send(res, 200, { employees });
});

route('POST', '/api/employees', async (req, res) => {
  const user = requireAuth(req, res, ['shop', 'branch']);
  if (!user || !checkShopActive(user, res)) return;
  const body = await readBody(req);
  const name = String(body.name || '').trim();
  if (!name) return send(res, 400, { error: 'NEED_EMPLOYEE_NAME' });
  let empBranch = null;
  if (isBranchUser(user)) {
    empBranch = db.branches.find((b) => b.id === user.branchId) || null;
  } else if (body.branchId) {
    empBranch = db.branches.find((b) => b.id === body.branchId && b.shopId === user.shopId) || null;
    if (!empBranch) return send(res, 404, { error: 'BRANCH_NOT_FOUND' });
  }
  const employee = {
    id: crypto.randomUUID(),
    shopId: user.shopId,
    branchId: empBranch ? empBranch.id : null,
    branchName: empBranch ? empBranch.name : null,
    name,
    phone: String(body.phone || '').trim(),
    designation: String(body.designation || '').trim(),
    monthlySalary: Math.max(0, Number(body.monthlySalary) || 0),
    joinDate: /^\d{4}-\d{2}-\d{2}$/.test(String(body.joinDate || ''))
      ? String(body.joinDate)
      : new Date().toLocaleDateString('en-CA'),
    active: body.active !== false,
    createdAt: Date.now()
  };
  db.employees.push(employee);
  logActivity(user, 'EMPLOYEE_ADD', employee.name);
  persist();
  send(res, 200, { ok: true, employee });
});

route('POST', '/api/employees/:id', async (req, res) => {
  const user = requireAuth(req, res, ['shop', 'branch']);
  if (!user || !checkShopActive(user, res)) return;
  const body = await readBody(req);
  const employee = db.employees.find(
    (e) =>
      e.id === req.params.id &&
      e.shopId === user.shopId &&
      (isBranchUser(user) ? e.branchId === user.branchId : true)
  );
  if (!employee || (isBranchUser(user) && employee.branchId !== user.branchId)) {
    return send(res, 404, { error: 'EMPLOYEE_NOT_FOUND' });
  }
  if (body.name !== undefined) {
    const name = String(body.name || '').trim();
    if (!name) return send(res, 400, { error: 'NEED_EMPLOYEE_NAME' });
    employee.name = name;
  }
  if (body.phone !== undefined) employee.phone = String(body.phone || '').trim();
  if (body.designation !== undefined)
    employee.designation = String(body.designation || '').trim();
  if (body.monthlySalary !== undefined)
    employee.monthlySalary = Math.max(0, Number(body.monthlySalary) || 0);
  if (body.active !== undefined) employee.active = body.active !== false;
  if (body.joinDate !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(String(body.joinDate || ''))) {
    employee.joinDate = String(body.joinDate);
  }
  persist();
  send(res, 200, { ok: true, employee });
});

route('POST', '/api/employees/:id/delete', async (req, res) => {
  const user = requireAuth(req, res, ['shop', 'branch']);
  if (!user || !checkShopActive(user, res)) return;
  const idx = db.employees.findIndex(
    (e) => e.id === req.params.id && e.shopId === user.shopId
  );
  if (idx === -1 || (isBranchUser(user) && db.employees[idx].branchId !== user.branchId)) {
    return send(res, 404, { error: 'EMPLOYEE_NOT_FOUND' });
  }
  const emp = db.employees[idx];
  const hasPayments = db.employeePayments.some((p) => p.employeeId === emp.id);
  if (hasPayments) return send(res, 400, { error: 'EMPLOYEE_IN_USE' });
  const body = await requirePassword(req, res, user);
  if (!body) return;
  db.employees.splice(idx, 1);
  db.attendance = db.attendance.filter((a) => a.employeeId !== emp.id);
  logActivity(user, 'EMPLOYEE_DELETE', emp.name);
  persist();
  send(res, 200, { ok: true });
});

route('POST', '/api/employees/:id/pay', async (req, res) => {
  const user = requireAuth(req, res, ['shop', 'branch']);
  if (!user || !checkShopActive(user, res)) return;
  const body = await readBody(req);
  const employee = db.employees.find(
    (e) =>
      e.id === req.params.id &&
      e.shopId === user.shopId &&
      (isBranchUser(user) ? e.branchId === user.branchId : true)
  );
  if (!employee) return send(res, 404, { error: 'EMPLOYEE_NOT_FOUND' });
  const kind = ['salary', 'bonus', 'advance'].includes(body.kind)
    ? body.kind
    : 'salary';
  const amount = Math.round(Number(body.amount) * 100) / 100;
  if (!amount || amount <= 0) return send(res, 400, { error: 'BAD_AMOUNT' });
  const payment = {
    id: crypto.randomUUID(),
    shopId: user.shopId,
    employeeId: employee.id,
    kind,
    amount,
    note: String(body.note || '').trim(),
    createdAt: Date.now()
  };
  db.employeePayments.push(payment);
  logActivity(user, 'EMPLOYEE_PAY', employee.name + ' — ' + (KIND_LABELS[kind] || kind) + ' ' + String(amount));
  db.expenses.push({
    id: crypto.randomUUID(),
    shopId: user.shopId,
    note: KIND_LABELS[kind] + ' — ' + employee.name + (payment.note ? ' (' + payment.note + ')' : ''),
    amount,
    createdAt: Date.now()
  });
  persist();
  send(res, 200, { ok: true, payment });
});

route('GET', '/api/employees/:id/ledger', async (req, res) => {
  const user = requireAuth(req, res, ['shop', 'branch']);
  if (!user || !checkShopActive(user, res)) return;
  const employee = db.employees.find(
    (e) =>
      e.id === req.params.id &&
      e.shopId === user.shopId &&
      (isBranchUser(user) ? e.branchId === user.branchId : true)
  );
  if (!employee) return send(res, 404, { error: 'EMPLOYEE_NOT_FOUND' });
  const payments = db.employeePayments
    .filter((p) => p.employeeId === employee.id)
    .sort((a, b) => b.createdAt - a.createdAt);
  send(res, 200, { employee, payments });
});

route('GET', '/api/attendance', async (req, res) => {
  const user = requireAuth(req, res, ['shop', 'branch']);
  if (!user || !checkShopActive(user, res)) return;
  const { m, from, to } = monthDates(new URL(req.url, 'http://x').searchParams.get('month'));
  const records = db.attendance.filter(
    (a) =>
      a.shopId === user.shopId &&
      a.date >= from &&
      a.date < to
  );
  send(res, 200, { month: m, records });
});

route('POST', '/api/attendance', async (req, res) => {
  const user = requireAuth(req, res, ['shop', 'branch']);
  if (!user || !checkShopActive(user, res)) return;
  const body = await readBody(req);
  const employee = db.employees.find(
    (e) =>
      e.id === body.employeeId &&
      e.shopId === user.shopId &&
      (isBranchUser(user) ? e.branchId === user.branchId : true)
  );
  if (!employee) return send(res, 404, { error: 'EMPLOYEE_NOT_FOUND' });
  const date = String(body.date || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date))
    return send(res, 400, { error: 'BAD_DATE' });
  const status = ['present', 'absent', 'leave'].includes(body.status)
    ? body.status
    : 'present';
  let record = db.attendance.find(
    (a) => a.employeeId === employee.id && a.date === date
  );
  if (record) {
    record.status = status;
  } else {
    record = {
      id: crypto.randomUUID(),
      shopId: user.shopId,
      employeeId: employee.id,
      date,
      status
    };
    db.attendance.push(record);
  }
  logActivity(user, 'ATTENDANCE', employee.name + ' — ' + date + ' ' + status);
  persist();
  send(res, 200, { ok: true, record });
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
  session.everConnected = true;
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
  send(res, 200, { codes, connected: session.everPushed || session.everConnected });
});

route('POST', '/api/scan/:token/close', async (req, res) => {
  scanSessions.delete(req.params.token);
  send(res, 200, { ok: true });
});

/* ---- কিস্তি (EMI) ---- */

route('GET', '/api/emis', async (req, res) => {
  const user = requireAuth(req, res);
  if (!user || !checkShopActive(user, res)) return;
  const emis = db.emis
    .filter((e) => e.shopId === user.shopId)
    .sort((a, b) => {
      const ar = a.status === 'active' ? 0 : 1;
      const br = b.status === 'active' ? 0 : 1;
      if (ar !== br) return ar - br;
      if (ar === 0) return (a.nextDue || 0) - (b.nextDue || 0);
      return b.createdAt - a.createdAt;
    });
  send(res, 200, { emis });
});

route('GET', '/api/emis/:id', async (req, res) => {
  const user = requireAuth(req, res);
  if (!user || !checkShopActive(user, res)) return;
  const emi = db.emis.find((e) => e.id === req.params.id && e.shopId === user.shopId);
  if (!emi) return send(res, 404, { error: 'NOT_FOUND' });
  send(res, 200, { emi });
});

route('POST', '/api/emis/:id/pay', async (req, res) => {
  const user = requireAuth(req, res);
  if (!user || !checkShopActive(user, res)) return;
  const emi = db.emis.find((e) => e.id === req.params.id && e.shopId === user.shopId);
  if (!emi) return send(res, 404, { error: 'NOT_FOUND' });
  if (emi.status !== 'active') return send(res, 400, { error: 'EMI_DONE' });
  const body = await readBody(req);
  let amount = round2(Number(body.amount) || 0);
  if (amount <= 0) return send(res, 400, { error: 'BAD_AMOUNT' });
  amount = Math.min(amount, emi.remaining);
  const method = ['bkash', 'nagad', 'bank'].includes(body.method) ? body.method : 'cash';
  emi.paidAmount = round2(emi.paidAmount + amount);
  emi.remaining = round2(emi.total - emi.paidAmount);
  emi.paidCount =
    emi.perInstall > 0
      ? Math.min(emi.months, Math.floor((emi.paidAmount - emi.down) / emi.perInstall + 1e-9))
      : emi.months;
  emi.payments.push({
    date: Date.now(),
    amount,
    method,
    sellerId: user.id,
    sellerName: user.sellerName || user.username
  });
  if (emi.remaining <= 0) {
    emi.status = 'completed';
    emi.nextDue = null;
  } else {
    const nd = new Date(emi.createdAt);
    nd.setMonth(nd.getMonth() + emi.paidCount + 1);
    emi.nextDue = nd.getTime();
  }
  persist();
  send(res, 200, { ok: true, emi });
});

/* ---- অটো ব্যাকআপ তালিকা ---- */

route('GET', '/api/backups', async (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;
  try {
    const files = fs
      .readdirSync(BACKUP_DIR)
      .filter((f) => f.startsWith('backup-') && f.endsWith('.json'))
      .sort()
      .reverse();
    const backups = files.map((f) => {
      const st = fs.statSync(path.join(BACKUP_DIR, f));
      return { name: f, size: st.size, time: st.mtimeMs };
    });
    send(res, 200, { backups, lastBackup: backups[0] || null });
  } catch (err) {
    send(res, 200, { backups: [], lastBackup: null });
  }
});

/* ---- রিপোর্ট ---- */

route('GET', '/api/reports', async (req, res) => {
  const user = requireAuth(req, res);
  if (!user || !checkShopActive(user, res)) return;
  const shopSales = db.sales.filter(
    (s) => s.shopId === user.shopId && (isBranchUser(user) ? s.branchId === user.branchId : true)
  );
  const shopPayments = db.payments.filter(
    (p) =>
      p.shopId === user.shopId &&
      (isBranchUser(user) ? p.branchId === user.branchId || p.sellerId === user.id : true)
  );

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
    emi:
      Math.round(
        list.filter((s) => s.type === 'emi').reduce((a, s) => a + s.total, 0) * 100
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

  const shopExpenses = db.expenses.filter(
    (e) => e.shopId === user.shopId && (isBranchUser(user) ? e.branchId === user.branchId : true)
  );
  const todayExpense = Math.round(
    shopExpenses.filter((e) => e.createdAt >= start).reduce((a, e) => a + e.amount, 0) * 100
  ) / 100;
  const monthExpense = Math.round(
    shopExpenses.filter((e) => e.createdAt >= monthStart).reduce((a, e) => a + e.amount, 0) * 100
  ) / 100;
  const monthNet = Math.round((month.reduce((a, s) => a + s.profit, 0) - monthExpense) * 100) / 100;

  const shopEmis = db.emis.filter((e) => e.shopId === user.shopId);
  const emiPayments = shopEmis.reduce((a, e) => a.concat(e.payments || []), []);
  const todayEmi = Math.round(
    emiPayments.filter((p) => p.date >= start).reduce((a, p) => a + p.amount, 0) * 100
  ) / 100;
  const monthEmi = Math.round(
    emiPayments.filter((p) => p.date >= monthStart).reduce((a, p) => a + p.amount, 0) * 100
  ) / 100;
  const emiOutstanding = Math.round(
    shopEmis.filter((e) => e.status === 'active').reduce((a, e) => a + Math.max(0, e.remaining), 0) * 100
  ) / 100;
  const emiActiveCount = shopEmis.filter((e) => e.status === 'active').length;
  const lastBackup = lastBackupInfo();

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

  const sellerUsers = db.users.filter(
    (u) =>
      u.shopId === user.shopId &&
      (u.role === 'seller' || u.role === 'shop' || u.role === 'branch') &&
      (isBranchUser(user) ? u.branchId === user.branchId : true)
  );
  const sellerStats = sellerUsers
    .map((u) => {
      const mySales = activeSales.filter((s) => s.sellerId === u.id);
      const myToday = mySales.filter((s) => s.createdAt >= start);
      const myMonth = mySales.filter((s) => s.createdAt >= monthStart);
      const myPayments = shopPayments.filter(
        (p) => p.sellerId === u.id && p.createdAt >= monthStart
      );
      return {
        id: u.id,
        name: u.sellerName || u.username,
        code: u.sellerCode || null,
        role: u.role,
        active: u.active,
        todayTotal: Math.round(myToday.reduce((a, s) => a + s.total, 0) * 100) / 100,
        todayCount: myToday.length,
        monthTotal: Math.round(myMonth.reduce((a, s) => a + s.total, 0) * 100) / 100,
        monthDue:
          Math.round(
            myMonth.filter((s) => s.type === 'due').reduce((a, s) => a + s.total, 0) * 100
          ) / 100,
        monthCollected:
          Math.round(myPayments.reduce((a, p) => a + p.amount, 0) * 100) / 100,
        monthEmiCollected:
          Math.round(
            shopEmis
              .reduce((a, e) => a.concat(e.payments || []), [])
              .filter((p) => p.sellerId === u.id && p.date >= monthStart)
              .reduce((a, p) => a + p.amount, 0) * 100
          ) / 100
      };
    })
    .sort((a, b) => b.monthTotal - a.monthTotal);

  const branchStats = branchStatsFor(user.shopId, start, monthStart, activeSales, shopPayments, shopEmis);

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
    todayEmi,
    monthEmi,
    emiOutstanding,
    emiActiveCount,
    lastBackup,
    sellerStats,
    branchStats,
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
      'Cache-Control': noCache ? 'no-store' : 'public, max-age=86400'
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
autoBackup();
server.listen(PORT, () => {
  console.log('');
  console.log('  নেক্সোরা এসএমই চালু হয়েছে');
  console.log('  ঠিকানা: http://localhost:' + PORT);
  console.log('  ওনার লগইন → ইউজারনেম: ' + OWNER_USERNAME + ' | পাসওয়ার্ড: ' + OWNER_PASSWORD);
  console.log('');
});
