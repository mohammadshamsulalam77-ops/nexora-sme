'use strict';

const { spawn } = require('child_process');

const BASE = 'http://127.0.0.1:3999';
let token = null;

async function api(method, path, body, useToken = true) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(useToken && token ? { Authorization: 'Bearer ' + token } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json();
  return { status: res.status, data };
}

function assert(cond, label) {
  if (cond) console.log('✅', label);
  else {
    console.error('❌', label);
    process.exitCode = 1;
  }
}

async function run() {
  const server = spawn('node', ['server.js'], {
    env: { ...process.env, PORT: '3999', OWNER_USERNAME: 'owner', OWNER_PASSWORD: 'nexora123' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  server.stderr.on('data', (d) => console.error('server stderr:', d.toString()));

  await new Promise((r) => setTimeout(r, 800));

  try {
    // লগইন
    let r = await api('POST', '/api/login', { username: 'owner', password: 'nexora123' }, false);
    assert(r.status === 200, 'ওনার লগইন');
    token = r.data.token;

    r = await api('POST', '/api/login', { username: 'owner', password: 'ভুল' }, false);
    assert(r.status === 401, 'ভুল পাসওয়ার্ডে প্রত্যাখ্যান');

    // দোকান তৈরি
    r = await api('POST', '/api/shops', {
      name: 'রহমান স্টোর', phone: '01711111111', username: 'rahman', password: 'shop123'
    });
    assert(r.status === 200 && r.data.shop.active === true, 'নতুন দোকান তৈরি (অ্যাক্টিভ অবস্থায়)');
    const shopId = r.data.shop.id;

    r = await api('POST', '/api/shops', {
      name: 'X', username: 'rahman', password: 'shop123'
    });
    assert(r.status === 400, 'ডুপ্লিকেট ইউজারনেম প্রত্যাখ্যান');

    // দোকানের ইউজার লগইন
    const ownerToken = token;
    r = await api('POST', '/api/login', { username: 'rahman', password: 'shop123' }, false);
    assert(r.status === 200, 'দোকান ইউজার লগইন');
    token = r.data.token;

    // প্রোডাক্ট
    r = await api('POST', '/api/products', {
      name: 'আতা চাল ১ কেজি', barcode: '8901234567890', buyPrice: 70, sellPrice: 85, stock: 50
    });
    assert(r.status === 200 && r.data.product.stock === 50, 'প্রোডাক্ট যোগ');
    const riceId = r.data.product.id;

    r = await api('POST', '/api/products', { name: 'চা', barcode: '8901234567890', buyPrice: 1, sellPrice: 2, stock: 1 });
    assert(r.status === 400, 'ডুপ্লিকেট বারকোড প্রত্যাখ্যান');

    r = await api('GET', '/api/products?barcode=8901234567890');
    assert(r.status === 200 && r.data.products.length === 1, 'বারকোড দিয়ে প্রোডাক্ট খোঁজা');

    // নগদ বিক্রি
    r = await api('POST', '/api/sales', { items: [{ productId: riceId, qty: 5 }], type: 'cash' });
    assert(r.status === 200 && r.data.sale.total === 425 && r.data.sale.profit === 75, 'নগদ বিক্রি (৳৪২৫, লাভ ৳৭৫)');

    // বাকি বিক্রি
    r = await api('POST', '/api/sales', {
      items: [{ productId: riceId, qty: 10 }], type: 'due',
      customerName: 'করিম উদ্দিন', customerPhone: '01822222222'
    });
    assert(r.status === 200 && r.data.sale.total === 850 && r.data.sale.type === 'due', 'বাকি বিক্রি (৳৮৫০)');
    const karimPhoneSale = r.data.sale;

    // কাস্টমারে বাকি যুক্ত হয়েছে?
    r = await api('GET', '/api/customers');
    const karim = r.data.customers.find((c) => c.phone === '01822222222');
    assert(karim && karim.due === 850, 'কাস্টমারের বাকি ৳৮৫০ দেখাচ্ছে');

    // একই নাম্বারে আরেকবার বাকি — একই কাস্টমারে যোগ হবে
    r = await api('POST', '/api/sales', {
      items: [{ productId: riceId, qty: 2 }], type: 'due',
      customerName: 'করিম উদ্দিন', customerPhone: '01822222222'
    });
    assert(r.status === 200, 'দ্বিতীয় বাকি বিক্রি');

    // বাকি পরিশোধ — ৳১০২০ বাকি থেকে ৳৩০০ দিলে বাকি = ৳৭২০
    r = await api('POST', '/api/customers/' + karim.id + '/payment', { amount: 300 });
    assert(r.status === 200 && r.data.customer.due === 720, 'বাকি পরিশোধে বকেয়া কমে ৳৭২০ হয়েছে');

    // স্টক কমেছে? ৫০ - ৫ - ১০ - ২ = ৩৩
    r = await api('GET', '/api/products?barcode=8901234567890');
    assert(r.data.products[0].stock === 33, 'বিক্রির পর স্টক কমে ৩৩ হয়েছে');

    // স্টকের চেয়ে বেশি বিক্রি প্রত্যাখ্যান
    r = await api('POST', '/api/sales', { items: [{ productId: riceId, qty: 999 }], type: 'cash' });
    assert(r.status === 400, 'স্টকের চেয়ে বেশি বিক্রি প্রত্যাখ্যান');

    // রিপোর্ট
    r = await api('GET', '/api/reports');
    assert(r.status === 200 && r.data.today.total === 1445, 'আজকের বিক্রির রিপোর্ট ৳১৪৪৫');
    assert(r.data.today.cash === 425 && r.data.today.due === 1020, 'নগদ ৳৪২৫, বাকি ৳১০২০');
    assert(r.data.today.profit === 255, 'আজকের লাভ ৳২৫৫');
    assert(r.data.totalDue === 720, 'মোট পাওনা ৳৭২০');

    // বিক্রির তালিকা
    r = await api('GET', '/api/sales?range=today');
    assert(r.status === 200 && r.data.sales.length === 3, 'বিক্রির তালিকায় ৩টি বিল');

    // দোকানি ওনার API ব্যবহার করতে পারবে না
    r = await api('GET', '/api/shops');
    assert(r.status === 403, 'দোকান ইউজার ওনার API-তে ঢুকতে পারে না');

    // ওনার: ডিঅ্যাক্টিভ → দোকান ইউজার ব্লক
    token = ownerToken;
    r = await api('POST', '/api/shops/' + shopId + '/toggle');
    assert(r.status === 200 && r.data.shop.active === false, 'দোকান ডিঅ্যাক্টিভ');

    const savedToken = token;
    r = await api('POST', '/api/login', { username: 'rahman', password: 'shop123' }, false);
    assert(r.status === 403, 'ডিঅ্যাক্টিভ দোকানের ইউজার লগইন করতে পারে না');
    token = savedToken;

    r = await api('POST', '/api/shops/' + shopId + '/toggle');
    assert(r.status === 200 && r.data.shop.active === true, 'দোকান আবার অ্যাক্টিভ');

    // ওনার: ইউজারনেম/পাসওয়ার্ড পরিবর্তন
    r = await api('POST', '/api/shops/' + shopId + '/credentials', {
      username: 'rahman', password: 'newpass9'
    });
    assert(r.status === 200, 'ওনার পাসওয়ার্ড পরিবর্তন');

    r = await api('POST', '/api/login', { username: 'rahman', password: 'newpass9' }, false);
    assert(r.status === 200, 'নতুন পাসওয়ার্ডে লগইন হয়');

    // স্ট্যাটিক ফাইল
    const page = await fetch(BASE + '/');
    const html = await page.text();
    assert(page.status === 200 && html.includes('নেক্সোরা'), 'ফ্রন্টপেজ লোড হয়');

    console.log('\nসব টেস্ট শেষ।');
  } finally {
    server.kill();
  }
}

run().catch((err) => {
  console.error('টেস্ট চলতে সমস্যা:', err);
  process.exitCode = 1;
});
