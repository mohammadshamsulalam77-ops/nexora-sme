'use strict';

const { spawn } = require('child_process');
const fs = require('fs');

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
    const shopToken = token;

    // শপ ইউজার ব্যাকআপ এক্সপোর্ট পারবে না
    r = await api('GET', '/api/export');
    assert(r.status === 403, 'শপ ইউজার ব্যাকআপ এক্সপোর্ট পারবে না');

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
    assert(/^INV-\d{6}$/.test(r.data.sale.receiptNo), 'সেলে রিসিট নম্বর (INV-xxxxxx)');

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

    // লেজার: তারিখসহ প্রতিটি বাকি ও জমা এন্ট্রি (২ বাকি + ১ জমা = ৩)
    r = await api('GET', '/api/customers/' + karim.id + '/ledger');
    assert(
      r.status === 200 && r.data.entries.length === 3 &&
      r.data.entries.filter((e) => e.type === 'due').length === 2 &&
      r.data.entries.filter((e) => e.type === 'payment').length === 1 &&
      r.data.entries.every((e) => e.createdAt > 0),
      'লেজারে তারিখসহ ৩টি এন্ট্রি (২ বাকি + ১ জমা)'
    );

    // স্টক কমেছে? ৫০ - ৫ - ১০ - ২ = ৩৩
    r = await api('GET', '/api/products?barcode=8901234567890');
    assert(r.data.products[0].stock === 33, 'বিক্রির পর স্টক কমে ৩৩ হয়েছে');

    // স্টকের চেয়ে বেশি বিক্রি প্রত্যাখ্যান
    r = await api('POST', '/api/sales', { items: [{ productId: riceId, qty: 999 }], type: 'cash' });
    assert(r.status === 400, 'স্টকের চেয়ে বেশি বিক্রি প্রত্যাখ্যান');

    // প্যাক/পিস (সিগারেট: ১ প্যাক = ২০ শলাকা) — ক্লায়েন্ট স্টক পিসে পাঠায় (৫ প্যাক × ২০ = ১০০)
    r = await api('POST', '/api/products', {
      name: 'সিগারেট', barcode: '8909999999999', buyPrice: 150, sellPrice: 160,
      stock: 100, unit: 'শলাকা', packSize: 20
    });
    assert(
      r.status === 200 && r.data.product.packSize === 20 && r.data.product.unit === 'শলাকা' && r.data.product.stock === 100,
      'প্যাক প্রোডাক্ট (১ প্যাক = ২০ শলাকা, স্টক ১০০ শলাকা)'
    );
    const cigId = r.data.product.id;

    // ২৫ শলাকা বিক্রি → স্টক ৭৫
    r = await api('POST', '/api/sales', { items: [{ productId: cigId, qty: 25 }], type: 'cash' });
    assert(r.status === 200 && r.data.sale.total === 4000, '২৫ শলাকা বিক্রি (৳১৬ × ২৫ = ৳৪০০০)');

    // ১ প্যাকেট বিক্রি (ক্লায়েন্ট ২০ শলাকা পাঠায়) → স্টক ৫৫
    r = await api('POST', '/api/sales', { items: [{ productId: cigId, qty: 20 }], type: 'cash' });
    assert(r.status === 200 && r.data.sale.total === 3200, '১ প্যাকেট বিক্রি (৳১৬ × ২০ = ৳৩২০০)');

    r = await api('GET', '/api/products?barcode=8909999999999');
    assert(r.data.products[0].stock === 55, 'প্যাক বিক্রির পর স্টক ৫৫ শলাকা');

    // ডিফল্ট: packSize ছাড়া প্রোডাক্ট → ১, ভুল packSize → ১
    r = await api('POST', '/api/products', { name: 'চকলেট', sellPrice: 10, stock: 5, packSize: 0 });
    assert(r.status === 200 && r.data.product.packSize === 1 && r.data.product.unit === 'পিস', 'ডিফল্ট প্যাক সাইজ ১, একক পিস');

    // রিপোর্ট
    r = await api('GET', '/api/reports');
    assert(r.status === 200 && r.data.today.total === 8645, 'আজকের বিক্রির রিপোর্ট ৳৮৬৪৫ (প্যাক বিক্রি সহ)');
    assert(r.data.today.cash === 7625 && r.data.today.due === 1020, 'নগদ ৳৭৬২৫, বাকি ৳১০২০');
    assert(r.data.today.profit === 705, 'আজকের লাভ ৳৭০৫ (সিগারেট লাভ ৳৪৫০ সহ)');
    assert(r.data.totalDue === 720, 'মোট পাওনা ৳৭২০');

    // বিক্রির তালিকা
    r = await api('GET', '/api/sales?range=today');
    assert(r.status === 200 && r.data.sales.length === 5, 'বিক্রির তালিকায় ৫টি বিল');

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

    // মোবাইল স্ক্যান সেশন
    token = await (async () => {
      const l = await api('POST', '/api/login', { username: 'rahman', password: 'shop123' }, false);
      return l.data.token;
    })();

    r = await api('POST', '/api/scan/session');
    assert(r.status === 200 && r.data.token, 'মোবাইল স্ক্যান সেশন তৈরি');
    const scanTok = r.data.token;

    r = await fetch(BASE + '/api/scan/' + scanTok + '/info').then((x) => x.json());
    assert(r.shopName === 'রহমান স্টোর', 'স্ক্যান সেশনে দোকানের নাম');

    r = await api('GET', '/api/scan/' + scanTok + '/pull');
    assert(r.data.connected === true, 'মোবাইল পেজ খুললেই ডেস্কটপ কানেক্টেড ধরা হয়');

    r = await fetch(BASE + '/api/scan/' + scanTok, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: '8901234567890' })
    }).then((x) => x.json());
    assert(r.ok === true, 'মোবাইল থেকে বারকোড পাঠানো');

    r = await api('GET', '/api/scan/' + scanTok + '/pull');
    assert(
      r.data.codes.length === 1 && r.data.codes[0] === '8901234567890' && r.data.connected === true,
      'ল্যাপটপে বারকোড পৌঁছেছে (কানেক্টেড)'
    );

    r = await api('GET', '/api/scan/' + scanTok + '/pull');
    assert(r.data.codes.length === 0, 'একবার পুল হওয়া কোড আবার আসে না');

    r = await api('POST', '/api/scan/' + scanTok + '/close');
    r = await api('GET', '/api/scan/' + scanTok + '/pull');
    assert(r.status === 404, 'বন্ধ করার পর সেশন নেই');

    r = await api('GET', '/api/scan/ভুলটোকেন/pull');
    assert(r.status === 404, 'ভুল টোকেনে সেশন নেই');

    // ওনার সেশন বানাতে পারবে না (দোকান নেই)
    token = ownerToken;
    r = await api('POST', '/api/scan/session');
    assert(r.status === 403, 'ওনার মোবাইল স্ক্যান সেশন খুলতে পারে না');

    // মোবাইল স্ক্যানার পেজ
    const scanPage = await fetch(BASE + '/scan.html');
    const scanHtml = await scanPage.text();
    assert(scanPage.status === 200 && scanHtml.includes('BarcodeDetector') && scanHtml.includes('ZXing'), 'মোবাইল স্ক্যানার পেজ লোড হয়');

    // QR লাইব্রেরি
    const qrLib = await fetch(BASE + '/js/vendor/qrcode.min.js');
    assert(qrLib.status === 200, 'QR লাইব্রেরি লোড হয়');

    // রিসিট প্রিন্ট মডিউল
    const rcpt = await fetch(BASE + '/js/receipt.js');
    const rcptTxt = await rcpt.text();
    assert(rcpt.status === 200 && rcptTxt.includes('canvasToEscPos') && rcptTxt.includes('printReceiptBt'), 'রিসিট প্রিন্ট মডিউল লোড হয়');
    assert(rcptTxt.includes("'method' + pm.charAt(0)") && rcptTxt.includes('rc-meta') && rcptTxt.includes('rc-pay'), 'রিসিটে পেমেন্ট মেথড ও POS-লেআউট আছে');
    const idxHtml = await (await fetch(BASE + '/')).text();
    assert(idxHtml.includes('js/receipt.js') && idxHtml.includes('js/fonts.css') === false && idxHtml.includes('css/fonts.css'), 'রিসিট স্ক্রিপ্ট HTML-এ যুক্ত');

    // ওনার ব্যাকআপ এক্সপোর্ট
    token = ownerToken;
    r = await api('GET', '/api/export');
    assert(r.status === 200 && r.data.shops && r.data.users && r.data.sales && r.data.sessions.length === 0,
      'ওনার ব্যাকআপ ডাউনলোড (সেশন টোকেন ছাড়া)');

    // ওনার: ইউজারনেম/পাসওয়ার্ড পরিবর্তন
    r = await api('POST', '/api/shops/' + shopId + '/credentials', {
      username: 'rahman', password: 'newpass9'
    });
    assert(r.status === 200, 'ওনার পাসওয়ার্ড পরিবর্তন');

    r = await api('POST', '/api/login', { username: 'rahman', password: 'newpass9' }, false);
    assert(r.status === 200, 'নতুন পাসওয়ার্ডে লগইন হয়');

    // খরচের হিসাব (দোকান ইউজার হিসেবে)
    token = shopToken;
    r = await api('POST', '/api/expenses', { note: 'দোকান ভাড়া', amount: 500 });
    assert(r.status === 200 && r.data.expense.amount === 500, 'খরচ যোগ হয় (৳৫০০)');

    r = await api('POST', '/api/expenses', { note: 'বিদ্যুৎ বিল', amount: 120.5 });
    assert(r.status === 200 && r.data.expense.amount === 120.5, 'দ্বিতীয় খরচ যোগ হয় (৳১২০.৫০)');

    r = await api('POST', '/api/expenses', { amount: 0 });
    assert(r.status === 400, 'শূন্য টাকার খরচ গ্রহণ করা হয় না');

    r = await api('POST', '/api/expenses', { amount: -50 });
    assert(r.status === 400, 'ঋণাত্মক খরচ গ্রহণ করা হয় না');

    r = await api('GET', '/api/expenses');
    const rent = r.data.expenses.find((e) => e.amount === 500);
    assert(r.status === 200 && r.data.expenses.length === 2 && r.data.total === 620.5,
      'খরচের তালিকা: ২টি খরচ, মোট ৳৬২০.৫০');

    const delId = rent.id;
    r = await api('POST', '/api/expenses/' + delId + '/delete', { password: 'newpass9' });
    assert(r.status === 200, 'খরচ মুছে ফেলা হয়');
    r = await api('GET', '/api/expenses');
    assert(r.data.expenses.length === 1 && r.data.total === 120.5, 'মোছার পর খরচ ১টি, মোট ৳১২০.৫০');

    // লো-স্টক অ্যালার্ট: থ্রেশহোল্ডসহ প্রোডাক্ট
    r = await api('POST', '/api/products', { name: 'সাবান', sellPrice: 40, buyPrice: 30, stock: 8, lowStock: 10 });
    assert(r.status === 200 && r.data.product.lowStock === 10, 'প্রোডাক্টে লো-স্টক লেভেল ১০ সংরক্ষিত');
    const soapId = r.data.product.id;

    r = await api('POST', '/api/products/' + soapId, { lowStock: 12 });
    assert(r.status === 200 && r.data.product.lowStock === 12, 'লো-স্টক লেভেল আপডেট হয় (১২)');

    r = await api('GET', '/api/reports');
    assert(r.status === 200 && r.data.todayExpense === 120.5, 'রিপোর্টে আজকের খরচ ৳১২০.৫০');
    assert(r.data.monthExpense === 120.5, 'রিপোর্টে মাসিক খরচ ৳১২০.৫০');
    assert(r.data.monthNet === r.data.month.profit - 120.5, 'নিট লাভ = মাসের লাভ − খরচ');
    const soapLow = r.data.lowStock.find((p) => p.id === soapId);
    assert(soapLow && soapLow.stock === 8, 'সাবান (স্টক ৮, লেভেল ১২) লো-স্টক তালিকায়');
    assert(r.data.lowStockCount >= 1, 'লো-স্টক সংখ্যা রিপোর্টে আসে');

    // পেমেন্ট মেথড
    r = await api('POST', '/api/products', { name: 'চিপস', sellPrice: 20, buyPrice: 12, stock: 50 });
    const chipsId = r.data.product.id;

    r = await api('POST', '/api/sales', { items: [{ productId: chipsId, qty: 5 }], type: 'cash', paymentMethod: 'bkash' });
    assert(r.status === 200 && r.data.sale.paymentMethod === 'bkash', 'বিকাশে বিক্রি হয় (মেথড সংরক্ষিত)');
    const bkashSaleId = r.data.sale.id;

    r = await api('GET', '/api/reports');
    assert(r.data.todayMethods.bkash === 100, 'রিপোর্টে বিকাশের বিক্রি ৳১০০');

    r = await api('POST', '/api/sales', { items: [{ productId: chipsId, qty: 1 }], type: 'cash', paymentMethod: 'rocket' });
    assert(r.status === 200 && r.data.sale.paymentMethod === 'cash', 'অজানা মেথড হলে ডিফল্ট ক্যাশ');

    // সেল রিটার্ন (নগদ বিক্রি)
    r = await api('GET', '/api/products');
    let chips = r.data.products.find((p) => p.id === chipsId);
    assert(chips.stock === 44, 'বিক্রির পর চিপস স্টক ৪৪');

    r = await api('POST', '/api/sales/' + bkashSaleId + '/return');
    assert(r.status === 200 && r.data.sale.returned === true, 'বিক্রি ফেরত নেওয়া হয়');

    r = await api('GET', '/api/products');
    chips = r.data.products.find((p) => p.id === chipsId);
    assert(chips.stock === 49, 'ফেরতের পর স্টকে ফেরত (৪৯)');

    r = await api('POST', '/api/sales/' + bkashSaleId + '/return');
    assert(r.status === 400, 'একই বিক্রি দ্বিতীয়বার ফেরত হয় না');

    r = await api('GET', '/api/reports');
    assert(r.data.today.total === 8665, 'ফেরত হওয়া বিক্রি রিপোর্টের মোট থেকে বাদ (৳৮৬৬৫)');
    assert(r.data.todayMethods.bkash === 0, 'ফেরতের পর বিকাশের টাকা শূন্য');

    // সেল রিটার্ন (বাকি বিক্রি → কাস্টমারের বাকি কমে)
    r = await api('POST', '/api/sales', { items: [{ productId: chipsId, qty: 10 }], type: 'due', customerName: 'রিটার্ন টেস্ট', customerPhone: '01700000077' });
    const dueRetId = r.data.sale.id;
    r = await api('GET', '/api/customers');
    let rc = r.data.customers.find((c) => c.phone === '01700000077');
    assert(rc && rc.due === 200, 'বাকি বিক্রির পর কাস্টমারের বাকি ৳২০০');

    r = await api('POST', '/api/sales/' + dueRetId + '/return');
    assert(r.status === 200, 'বাকি বিক্রি ফেরত হয়');
    r = await api('GET', '/api/customers');
    rc = r.data.customers.find((c) => c.phone === '01700000077');
    assert(rc.due === 0, 'ফেরতের পর কাস্টমারের বাকি ০');

    // মেম্বারশিপ নং (৯ সংখ্যা, ৩-৩-৩ ফরম্যাট, ইউনিক, দিয়ে খোঁজা যায়)
    r = await api('POST', '/api/customers', { name: 'মেম্বার টেস্ট', phone: '01700000088' });
    const memCustomer = r.data.customer;
    assert(r.status === 200 && /^\d{3} \d{3} \d{3}$/.test(memCustomer.membership || ''),
      'নতুন কাস্টমারে মেম্বারশিপ নং নিজে থেকেই তৈরি হয় (৩-৩-৩ ফরম্যাট)');

    r = await api('POST', '/api/customers', { name: 'মেম্বার টেস্ট ২', phone: '01700000089' });
    const mem2 = r.data.customer.membership;
    assert(mem2 !== memCustomer.membership, 'প্রত্যেক কাস্টমারের মেম্বারশিপ নং আলাদা');

    const memDigits = memCustomer.membership.replace(/\s+/g, '');
    r = await api('GET', '/api/customers?q=' + memDigits);
    assert(r.status === 200 && r.data.customers.some((c) => c.id === memCustomer.id),
      'মেম্বারশিপ নং দিয়ে কাস্টমার খোঁজা যায়');

    r = await api('GET', '/api/customers/' + memCustomer.id + '/ledger');
    assert(r.status === 200 && r.data.customer.membership === memCustomer.membership,
      'মেম্বারশিপ নং দিয়ে কাস্টমারের সব ডিটেইলস আসে (লেজার)');

    // EMI / কিস্তি
    r = await api('POST', '/api/sales', { items: [{ productId: chipsId, qty: 20 }], type: 'emi', customerName: 'কিস্তি কাস্টমার', customerPhone: '01700000090', down: 100, months: 3 });
    assert(r.status === 200 && r.data.sale.type === 'emi', 'কিস্তির বিক্রি হয়');
    const emiSale = r.data.sale;
    const emiPlan = r.data.emi;
    assert(emiPlan && emiPlan.total === 400 && emiPlan.down === 100 && emiPlan.months === 3,
      'কিস্তির প্ল্যান তৈরি হয় (মোট ৪০০, বাধা ১০০, ৩ মাস)');
    assert(emiPlan.perInstall === 100 && emiPlan.remaining === 300, 'প্রতি কিস্তি ১০০, বাকি ৩০০');
    const emiCustomerId = emiSale.customerId;

    r = await api('GET', '/api/customers');
    rc = r.data.customers.find((c) => c.id === emiCustomerId);
    assert(rc && rc.due === 0, 'কিস্তির বিক্রি কাস্টমারের বাকিতে যোগ হয় না');

    r = await api('POST', '/api/sales', { items: [{ productId: chipsId, qty: 1 }], type: 'emi', customerName: 'কিস্তি কাস্টমার', months: 0 });
    assert(r.status === 400 && r.data.error === 'BAD_MONTHS', 'কিস্তির সংখ্যা ১–৩৬ এর বাইরে হলে ভুল ধরা পড়ে');

    r = await api('GET', '/api/emis');
    assert(r.status === 200 && r.data.emis.some((e) => e.id === emiPlan.id), 'কিস্তির তালিকায় প্ল্যান আসে');

    r = await api('POST', '/api/emis/' + emiPlan.id + '/pay', { amount: 100, method: 'bkash' });
    assert(r.status === 200 && r.data.emi.remaining === 200 && r.data.emi.paidAmount === 200,
      'কিস্তি পরিশোধ হলে বাকি কমে (১০০ জমা → বাকি ২০০)');
    assert(r.data.emi.nextDue && r.data.emi.paidCount === 1, 'পরের কিস্তির তারিখ এগিয়ে যায়');

    r = await api('GET', '/api/reports');
    assert(r.data.todayEmi === 200, 'রিপোর্টে আজকের কিস্তি আদায় ২০০ (বাধা+১ কিস্তি)');
    assert(r.data.emiOutstanding === 200, 'রিপোর্টে কিস্তিতে বাকি ২০০');

    r = await api('POST', '/api/emis/' + emiPlan.id + '/pay', { amount: 500 });
    assert(r.status === 200 && r.data.emi.status === 'completed' && r.data.emi.remaining === 0,
      'সব কিস্তি শেষ হলে প্ল্যান কমপ্লিট (অতিরিক্ত টাকা কাটা হয় না)');

    r = await api('POST', '/api/emis/' + emiPlan.id + '/pay', { amount: 10 });
    assert(r.status === 400 && r.data.error === 'EMI_DONE', 'শেষ হওয়া কিস্তিতে আবার আদায় হয় না');

    r = await api('GET', '/api/reports');
    assert(r.data.emiOutstanding === 0, 'সব কিস্তি শেষ হলে বাকি ০');

    // কিস্তির বিক্রি ফেরত হলে প্ল্যান বাতিল
    r = await api('POST', '/api/sales', { items: [{ productId: chipsId, qty: 5 }], type: 'emi', customerName: 'কিস্তি ফেরত', months: 2, down: 0 });
    const emiRetSaleId = r.data.sale.id;
    const emiRetPlanId = r.data.emi.id;
    r = await api('POST', '/api/sales/' + emiRetSaleId + '/return');
    assert(r.status === 200, 'কিস্তির বিক্রিও ফেরত হয়');
    r = await api('GET', '/api/emis/' + emiRetPlanId);
    assert(r.data.emi.status === 'cancelled', 'ফেরতের পর কিস্তির প্ল্যান বাতিল');

    // অটো ব্যাকআপ
    r = await api('GET', '/api/backups');
    assert(r.status === 200 && Array.isArray(r.data.backups), 'অটো ব্যাকআপ তালিকা আসে');
    r = await api('GET', '/api/reports');
    assert(r.data.lastBackup !== null && typeof r.data.lastBackup.time === 'number',
      'রিপোর্টে শেষ অটো ব্যাকআপের সময় আসে');

    // সেলার (প্রতি দোকানে সর্বোচ্চ ৫ জন, ৪ সংখ্যার ইউনিক কোড, আলাদা লগইন)
    r = await api('POST', '/api/sellers', { name: 'সেলার রহিম', username: 'sellerone', password: 'sell1234' });
    assert(r.status === 200 && /^\d{4}$/.test(r.data.seller.sellerCode || ''),
      'সেলার তৈরি হয়, ৪ সংখ্যার কোড পাওয়া যায়');
    const sellerOneId = r.data.seller.id;
    const sellerOneName = r.data.seller.sellerName;

    r = await api('POST', '/api/sellers', { name: 'X', username: 'rahman', password: 'sell1234' });
    assert(r.status === 400 && r.data.error === 'USERNAME_TAKEN', 'সেলারের ইউজারনেমও ইউনিক হতে হবে');

    r = await api('POST', '/api/login', { username: 'sellerone', password: 'sell1234' }, false);
    assert(r.status === 200 && r.data.user.role === 'seller', 'সেলার নিজের আইডিতে লগইন করতে পারে');
    const sellerToken = r.data.token;
    token = sellerToken;

    r = await api('GET', '/api/me');
    assert(r.status === 200 && r.data.sellerName === 'সেলার রহিম' && r.data.sellerCode,
      'সেলারের নাম ও কোড /api/me-তে আসে');

    r = await api('POST', '/api/sales', { items: [{ productId: chipsId, qty: 4 }] });
    assert(r.status === 200 && r.data.sale.sellerName === sellerOneName,
      'সেলারের বিক্রিতে তার নাম জমা হয়');
    r = await api('POST', '/api/sales', { items: [{ productId: chipsId, qty: 5 }], type: 'due', customerName: 'সেলার বাকি', customerPhone: '01700000095' });
    assert(r.status === 200, 'সেলার বাকির বিক্রিও করতে পারে');

    r = await api('GET', '/api/reports');
    const st = r.data.sellerStats.find((s) => s.name === sellerOneName);
    assert(st && st.monthTotal === 180 && st.monthDue === 100,
      'রিপোর্টে সেলার অনুযায়ী হিসাব আসে (বিক্রি ১৮০, বাকি ১০০ উঠানো)');
    const ownerStat = r.data.sellerStats.find((s) => s.role === 'shop');
    assert(ownerStat && ownerStat.monthTotal > 0, 'দোকান-মালিকের নিজের বিক্রিও আলাদা গোনা হয়');

    token = shopToken;
    r = await api('POST', '/api/sellers/' + sellerOneId + '/toggle');
    assert(r.status === 200 && r.data.seller.active === false, 'সেলার বন্ধ করা যায়');
    r = await api('POST', '/api/login', { username: 'sellerone', password: 'sell1234' }, false);
    assert(r.status === 403, 'বন্ধ সেলার লগইন করতে পারে না');
    r = await api('POST', '/api/sellers/' + sellerOneId + '/toggle');
    assert(r.status === 200 && r.data.seller.active === true, 'সেলার আবার চালু করা যায়');

    r = await api('POST', '/api/sellers/' + sellerOneId + '/password', { password: 'sell9999' });
    assert(r.status === 200, 'সেলারের পাসওয়ার্ড বদলানো যায়');
    r = await api('POST', '/api/login', { username: 'sellerone', password: 'sell9999' }, false);
    assert(r.status === 200, 'নতুন পাসওয়ার্ডে সেলার লগইন করে');

    r = await api('POST', '/api/sellers', { name: 'সে২', username: 'sellertwo', password: 'sell1234' });
    assert(r.status === 200, 'দ্বিতীয় সেলার যোগ হয়');
    r = await api('POST', '/api/sellers', { name: 'সে৩', username: 'sellerthree', password: 'sell1234' });
    r = await api('POST', '/api/sellers', { name: 'সে৪', username: 'sellerfour', password: 'sell1234' });
    r = await api('POST', '/api/sellers', { name: 'সে৫', username: 'sellerfive', password: 'sell1234' });
    assert(r.status === 200, 'পঞ্চম সেলার পর্যন্ত যোগ হয়');
    r = await api('POST', '/api/sellers', { name: 'সে৬', username: 'sellersix', password: 'sell1234' });
    assert(r.status === 400 && r.data.error === 'SELLER_LIMIT', '৬ষ্ঠ সেলার যোগ হয় না (সীমা ৫)');

    token = shopToken;
    r = await api('POST', '/api/sellers/' + sellerOneId + '/delete', { password: 'newpass9' });
    assert(r.status === 200, 'সেলার মুছে ফেলা যায়');
    r = await api('POST', '/api/sellers', { name: 'নতুন সেলার', username: 'sellernew', password: 'sell1234' });
    assert(r.status === 200, 'মুছে ফেললে আবার জায়গা ফাঁকা হয়, নতুন সেলার যোগ হয়');

    token = shopToken;

    // ওয়ারেন্টি/IMEI + POS কাস্টমার সার্চ
    r = await api('POST', '/api/products', { name: 'ওয়ারেন্টি ফোন', buyPrice: 8000, sellPrice: 10000, stock: 5, warrantyMonths: 12 });
    assert(r.status === 200 && r.data.product.warrantyMonths === 12, 'প্রোডাক্টে ওয়ারেন্টি মাস সংরক্ষণ হয়');
    const wProdId = r.data.product.id;

    r = await api('POST', '/api/customers', { name: 'ওয়ারেন্টি কাস্টমার', phone: '01700000078' });
    assert(r.status === 200 && r.data.customer.membership, 'POS-এ ব্যবহারের আগে কাস্টমার তৈরি হয় (মেম্বারশিপ সহ)');
    const wCust = r.data.customer;

    r = await api('GET', '/api/customers?q=' + encodeURIComponent(wCust.membership.replace(/\s+/g, '')));
    assert(r.status === 200 && r.data.customers.some((c) => c.id === wCust.id), 'মেম্বারশিপ নম্বর দিয়ে কাস্টমার খোঁজা যায়');

    r = await api('GET', '/api/customers?q=01700000078');
    assert(r.status === 200 && r.data.customers.some((c) => c.id === wCust.id), 'ফোন নম্বর দিয়ে কাস্টমার খোঁজা যায়');

    r = await api('POST', '/api/sales', { items: [{ productId: wProdId, qty: 1, imei: '123456789012345' }], type: 'due', customerId: wCust.id });
    assert(r.status === 200 && r.data.sale.customerId === wCust.id && r.data.sale.customerName === wCust.name,
      'সেলে customerId দিলে সেই কাস্টমারের বিক্রি হয়');
    const wItem = r.data.sale.items[0];
    assert(wItem.imei === '123456789012345' && wItem.warrantyMonths === 12 && wItem.warrantyEnd > Date.now(),
      'সেল আইটেমে IMEI ও ওয়ারেন্টি শেষ তারিখ জমা হয়');

    r = await api('GET', '/api/customers');
    const samePhone = r.data.customers.filter((c) => c.phone === '01700000078');
    assert(samePhone.length === 1, 'customerId দিলে ডুপ্লিকেট কাস্টমার তৈরি হয় না');

    r = await api('GET', '/api/customers/' + wCust.id + '/ledger');
    assert(r.status === 200 && r.data.customer.membership === wCust.membership, 'লেজারে মেম্বরশিপ আছে');
    const wDev = (r.data.devices || []).find((d) => d.imei === '123456789012345');
    assert(!!wDev && wDev.warrantyMonths === 12 && wDev.warrantyEnd > Date.now(), 'লেজারে ডিভাইস/ওয়ারেন্টি হিস্ট্রি আসে');

    r = await api('POST', '/api/sales', { items: [{ productId: wProdId, qty: 1 }] });
    assert(r.status === 200 && r.data.sale.items[0].warrantyMonths === 12 && !r.data.sale.items[0].imei,
      'সাধারণ বিক্রিতেও ওয়ারেন্টি থাকে, IMEI ছাড়া থাকে');

    // সব সেলে কাস্টমার: ক্যাশ সেলেও customerId দিলে কাস্টমার/মেম্বরশিপ যায়, বাকি বাড়ে না
    r = await api('POST', '/api/sales', { items: [{ productId: wProdId, qty: 1 }], type: 'cash', customerId: wCust.id });
    assert(r.status === 200 && r.data.sale.type === 'cash' && r.data.sale.customerId === wCust.id && r.data.sale.membership === wCust.membership,
      'ক্যাশ সেলেও কাস্টমার নাম/মেম্বরশিপ সহ বিক্রি হয়');
    r = await api('GET', '/api/customers');
    const wAfter = r.data.customers.find((c) => c.id === wCust.id);
    assert(wAfter && wAfter.due === 10000, 'ক্যাশ সেলে কাস্টমারের বাকি অপরিবর্তিত থাকে');

    token = shopToken;

    // CSV এক্সপোর্ট (fetch টেক্সটে BOM স্ট্রিপ হয়, তাই বাইট চেক)
    const csvRes = await fetch(BASE + '/api/export/sales.csv', { headers: { Authorization: 'Bearer ' + token } });
    const csvBytes = Buffer.from(await csvRes.arrayBuffer());
    const csvTxt = csvBytes.toString('utf8');
    assert(csvRes.status === 200 && csvBytes[0] === 0xef && csvBytes[1] === 0xbb && csvBytes[2] === 0xbf,
      'সেলস CSV BOM সহ আসে (Excel-এ বাংলা ঠিক দেখাবে)');
    assert(csvTxt.includes('Total') && csvTxt.includes('Returned') && csvTxt.includes('bkash'),
      'সেলস CSV হেডার + পেমেন্ট মেথড সহ');

    const csvExp = await fetch(BASE + '/api/export/expenses.csv', { headers: { Authorization: 'Bearer ' + token } });
    const csvExpTxt = await csvExp.text();
    assert(csvExp.status === 200 && csvExpTxt.includes('Description') && csvExpTxt.includes('120.5'),
      'খরচ CSV ডাউনলোড হয়');

    // স্ট্যাটিক ফাইল
    const page = await fetch(BASE + '/');
    const html = await page.text();
    assert(page.status === 200 && html.includes('নেক্সোরা'), 'ফ্রন্টপেজ লোড হয়');
    const i18nTxt = await (await fetch(BASE + '/js/i18n.js')).text();
    const appTxt = await (await fetch(BASE + '/js/app.js')).text();
    assert(i18nTxt.includes('navExpenses') && appTxt.includes('renderExpenses'), 'খরচের পেজ কোডে আছে (i18n + app)');
    assert(appTxt.includes('lowStockThreshold') && appTxt.includes('lowStockCount'), 'লো-স্টক অ্যালার্ট কোডে আছে');
    assert(appTxt.includes('pay-method') && appTxt.includes('returnSale') && appTxt.includes('downloadCsv'), 'পেমেন্ট মেথড / ফেরত / CSV কোডে আছে');
    const i18nFull = i18nTxt;
    assert(i18nFull.includes('methodBkash') && i18nFull.includes('ALREADY_RETURNED'), 'পেমেন্ট/ফেরত ভাষা কী আছে');
    assert(appTxt.includes('renderEmi') && appTxt.includes('type-emi') && appTxt.includes('mem-link'),
      'কিস্তি পেজ ও মেম্বারশিপ কোডে আছে (app)');
    assert(appTxt.includes('renderSellers') && appTxt.includes('sellerStats'), 'সেলার পেজ ও রিপোর্ট কোডে আছে (app)');
    assert(appTxt.includes('custSearchLabel') && appTxt.includes('cartImei') && appTxt.includes('deviceHistoryTitle'),
      'POS কাস্টমার সার্চ ও ওয়ারেন্টি কোডে আছে (app)');
    assert(appTxt.includes('custNewBtn') && appTxt.includes('createAndPickCustomer') && !appTxt.includes('due-name'),
      'সব সেলে কাস্টমার সার্চ + না পেলে নতুন কাস্টমার ফর্ম কোডে আছে');
    assert(i18nTxt.includes('warrantyUntil') && i18nTxt.includes('deviceHistoryTitle'), 'ওয়ারেন্টি ভাষা কী আছে');
    const rcptW = await (await fetch(BASE + '/js/receipt.js')).text();
    assert(rcptW.includes('rcptImei') && rcptW.includes('warrantyBadge'), 'রিসিটে IMEI/ওয়ারেন্টি কোডে আছে');
    assert(i18nFull.includes('navSellers') && i18nFull.includes('SELLER_LIMIT'), 'সেলার ভাষা কী আছে');
    assert(i18nFull.includes('navEmi') && i18nFull.includes('customerAddedMemToast'), 'কিস্তি/মেম্বারশিপ ভাষা কী আছে');
    const receiptTxt = await (await fetch(BASE + '/js/receipt.js')).text();
    assert(receiptTxt.includes("t('rcptMembership')"), 'রিসিটে মেম্বারশিপ নং কোডে আছে');
    assert(appTxt.includes('renderBranches') && appTxt.includes('navBranches'), 'শাখা পেজ ও নেভ কোডে আছে (app)');
    assert(i18nFull.includes('branchStatsTitle') && i18nFull.includes('EMI_NOT_AVAILABLE') && i18nFull.includes('typeSmall'), 'দোকানের ধরন/শাখা ভাষা কী আছে');
    assert(html.includes('choose-usb') && html.includes('choose-mobile') && html.includes('cam-modal') && !html.includes('scan-video'),
      'স্ক্যান মোডালে USB/মোবাইল অপশন আছে, ডেস্কটপ ক্যামেরা বাদ');
    assert(appTxt.includes('requestDevice') && appTxt.includes('isMobileDevice') && appTxt.includes('usbNotFound'),
      'USB স্ক্যানার ডিটেকশন ও মোবাইল ডিটেক্ট কোডে আছে (app)');
    assert(i18nFull.includes('usbFound') && i18nFull.includes('mobileConnectedToast') && i18nFull.includes('scanAutoNote'),
      'স্ক্যান ফ্লো ভাষা কী আছে');

    const serverSrc = fs.readFileSync('server.js', 'utf8');
    assert(serverSrc.includes("everPushed || session.everConnected") && serverSrc.includes('everConnected = true'),
      'স্ক্যান কানেক্ট-ফ্ল্যাগ সার্ভার কোডে আছে');
    assert(serverSrc.includes("'no-store'"), 'স্ট্যাটিক ফাইলে no-store ক্যাশ-হেডার আছে');
    assert(html.includes('app.js?v=') && html.includes('i18n.js?v=') && html.includes('receipt.js?v='),
      'index.html-এ ক্যাশ-বাস্টিং ?v= আছে');
    assert(appTxt.includes('mobileScan.failures'), 'পোল-লুপ রেজিলিয়েন্স কোডে আছে');
    assert(scanHtml.includes('p-cam-btn') && scanHtml.includes('toggleCam') && scanHtml.includes('pStop') && scanHtml.includes('pStart'),
      'ফোন স্ক্যানার পেজে ক্যামেরা স্টার্ট/স্টপ বাটন আছে');

    assert(appTxt.includes("click', () => openScanner())"), 'POS স্ক্যান বাটনে ক্লিক-ইভেন্ট কলব্যাক হিসেবে যায় না');
    assert(html.includes('data-i18n="logoutBtn"') && i18nFull.includes('logoutBtn'), 'লগআউট বাটন ভাষা-টগলে বদলায়');

    assert(scanHtml.includes('heldCode') && !scanHtml.includes('lastAt'),
      'ফোন স্ক্যানারে ধরে রাখলে একবারই স্ক্যান হয় (হোল্ড-গার্ড)');
    assert(appTxt.includes('scanHeld'), 'সরাসরি ক্যামেরা মোডেও হোল্ড-গার্ড আছে');

    assert(appTxt.includes("t('custNoneHint')") && i18nFull.includes('custNoneHint'),
      'ক্যাশ সেলেও কাস্টমার-অপশনের স্পষ্ট নির্দেশক আছে (bn/en)');

    assert(serverSrc.includes("receiptNo: 'INV-'"), 'সার্ভারে রিসিট নম্বর তৈরি হয়');
    const rcptSrc = await (await fetch(BASE + '/js/receipt.js')).text();
    assert(rcptSrc.includes('sale.receiptNo') && rcptSrc.includes('rcptSeller'), 'রিসিটে রিসিট নং ও সেলস পার্সন কোডে আছে');
    assert(!rcptSrc.includes('createDataURL') && !rcptSrc.includes('loadReceiptQr'), 'রিসিটে এখন বারকোড আছে, QR নেই');
    assert(appTxt.includes('scanReceiptQr') && appTxt.includes('showSaleRecord') && appTxt.includes('qaScanReceipt'), 'ড্যাশবোর্ডে রিসিট-স্ক্যান ও রেকর্ড ভিউ কোডে আছে');
    assert(i18nFull.includes('scanReceiptTitle') && i18nFull.includes('saleRecordTitle') && i18nFull.includes('scanNotReceipt'), 'রিসিট-স্ক্যান ভাষা কী আছে');
    assert(serverSrc.includes("route('GET', '/api/sales/:id'"), 'সেল-রেকর্ড API কোডে আছে');
    assert(serverSrc.includes("route('POST', '/api/purchases'") && serverSrc.includes('vendorPayments'), 'সরবরাহকারী ও কেনাকাটা API কোডে আছে');
    const catSrc = await (await fetch(BASE + '/js/catalog.js')).text();
    assert(catSrc.includes('মিল্ক চা') && catSrc.includes('চাল') && catSrc.includes('পাঞ্জাবি'),
      'দোকান অনুযায়ী কমন পণ্যের তালিকা আছে (catalog.js)');
    assert(appTxt.includes('product-catalog') && appTxt.includes('NEXORA_CATALOG') && appTxt.includes('updateCatalogDatalist'),
      'প্রোডাক্ট ফর্মে কমন পণ্যের ড্রপডাউন কোডে আছে');
    assert(i18nFull.includes('catLabel') && i18nFull.includes('catGrocery') && i18nFull.includes('catTea'),
      'কমন পণ্যের তালিকার ভাষা কী আছে');
    assert(serverSrc.includes('NEXORA_DATA_DIR'),
      'সার্ভারে কাস্টম ডেটা ডির (উইন্ডোজ অ্যাপ) সাপোর্ট আছে');
    assert(fs.existsSync('windows-app/main.js') && fs.existsSync('windows-app/package.json'),
      'উইন্ডোজ ডেস্কটপ অ্যাপের বিল্ড ফাইল আছে');
    assert(fs.existsSync('.github/workflows/build-windows.yml') && fs.existsSync('.github/workflows/build-apk.yml'),
      'EXE ও APK বিল্ড ওয়ার্কফ্লো আছে');
    const barSrc = await (await fetch(BASE + '/js/barcode.js')).text();
    assert(barSrc.includes('nexoraCode128Svg') && barSrc.includes('211214') && barSrc.includes('2331112'),
      'CODE-128 বারকোড জেনারেটর কোডে আছে (barcode.js)');
    assert(appTxt.includes('printBarcode') && appTxt.includes('nexoraCode128Svg') && appTxt.includes('barcode-copies'),
      'বারকোড প্রিন্ট কোডে আছে (app)');
    assert(appTxt.includes("t('barcodePrintBtn')") && appTxt.includes('setTimeout(closeScanner, 450)'),
      'বারকোড বাটন ও মোবাইল স্ক্যান অ্যাটো-ক্লোজ কোডে আছে');
    assert(i18nFull.includes('barcodePrintBtn') && i18nFull.includes('barcodeAutoSavedToast'),
      'বারকোড প্রিন্টের ভাষা কী আছে');
    assert(appTxt.includes('renderVendors') && appTxt.includes('openPurchase') && appTxt.includes('navVendors'), 'ভেন্ডর পেজ কোডে আছে (app)');
    assert(i18nFull.includes('navVendors') && i18nFull.includes('purchaseDoneToast') && i18nFull.includes('VENDOR_IN_USE'), 'ভেন্ডর ভাষা কী আছে');
    assert(appTxt.includes('renderEmployees') && appTxt.includes('markAttendance') && appTxt.includes('navEmployees'), 'কর্মচারী পেজ কোডে আছে (app)');
    assert(i18nFull.includes('navEmployees') && i18nFull.includes('attPresent') && i18nFull.includes('EMPLOYEE_IN_USE'), 'কর্মচারী ভাষা কী আছে');
    assert(serverSrc.includes("route('POST', '/api/employees'") && serverSrc.includes("route('POST', '/api/attendance'") && serverSrc.includes('employeePayments'), 'কর্মচারী রুট কোডে আছে (server)');
    assert(appTxt.includes('renderGlobalSearch') && appTxt.includes('globalSearchAdd') && appTxt.includes('navSearch'), 'গ্লোবাল সার্চ পেজ কোডে আছে (app)');
    assert(i18nFull.includes('navSearch') && i18nFull.includes('searchNoResults') && i18nFull.includes('sellerPostLabel'), 'সার্চ ও সেলার-সিঙ্ক ভাষা কী আছে');
    assert(serverSrc.includes('hasLogin') && serverSrc.includes('e.userId'), 'সেলার কর্মচারী সিঙ্ক কোডে আছে (server)');
    assert(appTxt.includes('prodCatLabel') && appTxt.includes('productSizeLabel') && appTxt.includes('packSizeHint'), 'পণ্যের কেটাগরি/সাইজ/প্যাক ফর্ম কোডে আছে (app)');
    assert(i18nFull.includes('prodCatLabel') && i18nFull.includes('packSizeHint'), 'পণ্য কেটাগরি ভাষা কী আছে');
    assert(serverSrc.includes('body.category !== undefined') && serverSrc.includes('body.size !== undefined'), 'পণ্য কেটাগরি/সাইজ সেভ কোডে আছে (server)');
    assert(appTxt.includes('joinDateLabel') && appTxt.includes('thJoinDate') && appTxt.includes('memberSinceLabel'), 'যোগদান + মেম্বারশিপ তারিখ কোডে আছে (app)');
    assert(i18nFull.includes('joinDateLabel') && i18nFull.includes('memberSinceLabel'), 'যোগদান/মেম্বারশিপ ভাষা কী আছে');
    assert(serverSrc.includes('joinDate') && serverSrc.includes('membershipStart'), 'যোগদান ও মেম্বারশিপ স্টার্ট সেভ কোডে আছে (server)');
    assert(rcptSrc.includes('sale.receiptNo') && rcptSrc.includes('rcptSeller'), 'রিসিটে রিসিট নং ও সেলস পার্সন কোডে আছে');
    assert(appTxt.includes('thReceiptNo') && appTxt.includes('s.receiptNo'), 'সেলস হিস্ট্রিতে রিসিট নং কলাম আছে');
    assert(i18nFull.includes('thReceiptNo') && i18nFull.includes('rcptSeller'), 'রিসিট/সেলস পার্সন ভাষা কী আছে');

    // ডিলিটে পাসওয়ার্ড + অ্যাক্টিভিটি লগ (স্ট্যাটিক)
    assert(serverSrc.includes('verifyPassword') && serverSrc.includes("route('GET', '/api/activity'") && serverSrc.includes('logActivity'), 'ডিলিট-পাসওয়ার্ড ও অ্যাক্টিভিটি রুট সার্ভার কোডে আছে');
    assert(appTxt.includes('askPassword') && appTxt.includes('renderActivity') && appTxt.includes('navActivity'), 'পাসওয়ার্ড-মোডাল ও অ্যাক্টিভিটি পেজ কোডে আছে (app)');
    assert(i18nFull.includes('navActivity') && i18nFull.includes('WRONG_PASSWORD') && i18nFull.includes('deletePasswordHint'), 'পাসওয়ার্ড/অ্যাক্টিভিটি ভাষা কী আছে (i18n)');

    // সাইডবার + বারকোড প্রিন্ট (স্ট্যাটিক)
    assert(appTxt.includes('renderSidebar') && appTxt.includes('sbNewPurchase') && appTxt.includes('openBarcodePick'), 'সাইডবার ও বারকোড-পিক কোডে আছে (app)');
    assert(i18nFull.includes('sbNewSale') && i18nFull.includes('sidebarTitle') && i18nFull.includes('barcodePrintTitle'), 'সাইডবার/বারকোড ভাষা কী আছে (i18n)');
    const idxSrc = await (await fetch(BASE + '/')).text();
    assert(idxSrc.includes('id="sidebar"') && idxSrc.includes('content-row') && idxSrc.includes('?v=37') && idxSrc.includes('topbar-barcode') && idxSrc.includes('topbar-top') && idxSrc.includes('topbar-controls'), 'index-এ সাইডবার লেআাউট, হেডার বারকোড বাটন ও নতুন বাস্ট আছে');

    // বারকোড: দোকানের নিজস্ব অক্ষর (NX বাদ) + হেডার বাটন (স্ট্যাটিক)
    assert(appTxt.includes('pwEnhance') && appTxt.includes('pw-eye') && appTxt.includes('pwObserver'), 'সব পাসওয়ার্ড ফিল্ডে চোখ-আইকন (pwEnhance) কোডে আছে (app)');
    assert(idxSrc.includes('>NEXORA</div>') && idxSrc.includes('TECHNOLOGIES') && !idxSrc.includes('topbar-logo'), 'লগইন ও টপবারে ইংরেজি টেক্সট লোগো NEXORA TECHNOLOGIES (index)');
    assert(appTxt.includes('shopInitials') && appTxt.includes('BN_INITIAL_MAP') && !appTxt.includes("'NX' + String(Date.now())"), 'অটো-বারকোড দোকানের নিজস্ব অক্ষর দিয়ে তৈরি হয় (app)');
    assert(appTxt.includes('topbar-barcode') && appTxt.includes("api('/api/products')"), 'হেডার বারকোড বাটন ও ফ্রেশ প্রোডাক্ট ফেচ কোডে আছে (app)');

    // লাইট/ডার্ক থিম টগল (স্ট্যাটিক)
    assert(appTxt.includes('toggleTheme') && appTxt.includes('applyTheme') && appTxt.includes('nexora_theme'), 'থিম টগল কোড আছে (app)');
    assert(idxSrc.includes('theme-toggle') && idxSrc.includes('theme-login') && idxSrc.includes("localStorage.getItem('nexora_theme')"), 'থিম বাটন ও লগইন-প্রিভেন্শন স্ক্রিপ্ট index-এ আছে');
    const cssSrc = await (await fetch(BASE + '/css/style.css')).text();
    assert(cssSrc.includes('html.light .topbar') && cssSrc.includes('html.light .sidebar') && cssSrc.includes('.theme-btn'), 'লাইট থিম CSS আছে');
    assert(i18nFull.includes('themeLight') && i18nFull.includes('themeDark'), 'থিম ভাষা কী আছে (i18n)');

    // দোকানের ধরন (ছোট/সুপার) + শাখা
    token = ownerToken;
    r = await api('POST', '/api/shops', {
      name: 'ছোট দোকান', username: 'smallshop', password: 'small123', type: 'small', category: 'catGrocery'
    });
    assert(r.status === 200 && r.data.shop.type === 'small' && r.data.shop.category === 'catGrocery', 'ছোট দোকান type/category সহ তৈরি হয়');
    r = await api('POST', '/api/login', { username: 'smallshop', password: 'small123' }, false);
    assert(r.status === 200, 'ছোট দোকান লগইন');
    token = r.data.token;
    const smallToken = token;
    r = await api('GET', '/api/me');
    assert(r.status === 200 && r.data.shop.type === 'small', '/api/me-তে দোকানের ধরন আসে');
    r = await api('POST', '/api/products', { name: 'সাবান', buyPrice: 20, sellPrice: 30, stock: 10 });
    assert(r.status === 200, 'ছোট দোকানে প্রোডাক্ট যোগ হয়');
    const soapId2 = r.data.product.id;
    r = await api('POST', '/api/sales', { items: [{ productId: soapId2, qty: 1, price: 30 }], type: 'emi', down: 10, months: 3 });
    assert(r.status === 403 && r.data.error === 'EMI_NOT_AVAILABLE', 'ছোট দোকানে EMI সেল নিষিদ্ধ (EMI_NOT_AVAILABLE)');
    r = await api('POST', '/api/branches', { name: 'শাখা ১' });
    assert(r.status === 403 && r.data.error === 'BRANCH_ONLY_SUPER', 'ছোট দোকানে শাখা নিষিদ্ধ (BRANCH_ONLY_SUPER)');
    r = await api('POST', '/api/sales', { items: [{ productId: soapId2, qty: 2, price: 30 }], type: 'cash' });
    assert(r.status === 200 && r.data.sale.branchId === null, 'ছোট দোকানে নগদ সেল স্বাভাবিক চলে');

    token = ownerToken;
    r = await api('POST', '/api/shops', {
      name: 'সুপার শপ', username: 'supershop', password: 'super123', type: 'super', category: 'catSupermarket'
    });
    assert(r.status === 200 && r.data.shop.type === 'super', 'সুপার শপ তৈরি হয়');
    r = await api('POST', '/api/login', { username: 'supershop', password: 'super123' }, false);
    assert(r.status === 200, 'সুপার শপ লগইন');
    token = r.data.token;
    const superToken = token;
    r = await api('POST', '/api/products', { name: 'তেল', buyPrice: 100, sellPrice: 130, stock: 50 });
    assert(r.status === 200, 'সুপার শপে প্রোডাক্ট যোগ হয়');
    const oilId = r.data.product.id;
    r = await api('POST', '/api/branches', { name: 'মিরপুর শাখা' });
    assert(r.status === 200 && r.data.branch.name === 'মিরপুর শাখা', 'সুপার শপে শাখা ১ তৈরি হয়');
    const branch1 = r.data.branch.id;
    r = await api('POST', '/api/branches', { name: 'উত্তরা শাখা' });
    assert(r.status === 200, 'সুপার শপে শাখা ২ তৈরি হয়');
    const branch2 = r.data.branch.id;
    r = await api('GET', '/api/branches');
    assert(r.status === 200 && r.data.branches.length === 2, 'শাখা তালিকায় ২টি শাখা');
    r = await api('POST', '/api/sellers', { name: 'শাখা সেলার', username: 'branchseller', password: 'sell123', branchId: branch1 });
    assert(r.status === 200 && r.data.seller.branchId === branch1 && r.data.seller.branchName === 'মিরপুর শাখা', 'সেলার শাখা সহ তৈরি হয়');
    r = await api('POST', '/api/login', { username: 'branchseller', password: 'sell123' }, false);
    assert(r.status === 200, 'শাখা সেলার লগইন');
    token = r.data.token;
    r = await api('GET', '/api/me');
    assert(r.status === 200 && r.data.branchId === branch1 && r.data.branchName === 'মিরপুর শাখা', 'সেলারের /api/me-তে শাখা আসে');
    r = await api('POST', '/api/sales', { items: [{ productId: oilId, qty: 3, price: 130 }], type: 'cash' });
    assert(r.status === 200 && r.data.sale.branchId === branch1 && r.data.sale.branchName === 'মিরপুর শাখা', 'শাখা সেলারের সেলে শাখা জমা হয়');
    r = await api('POST', '/api/sales', { items: [{ productId: oilId, qty: 1, price: 130 }], type: 'emi', down: 30, months: 2, customerName: 'শাখা কাস্টমার', customerPhone: '01700000099' });
    assert(r.status === 200 && r.data.sale.type === 'emi' && r.data.sale.branchId === branch1, 'সুপার শপে EMI সেল চলে ও শাখা সহ জমা হয়');

    token = superToken;
    r = await api('POST', '/api/sales', { items: [{ productId: oilId, qty: 1, price: 130 }], type: 'cash' });
    assert(r.status === 200 && r.data.sale.branchId === null, 'মূল দোকানের সেলে শাখা থাকে না');
    r = await api('GET', '/api/reports');
    const bStats = r.data.branchStats || [];
    assert(bStats.length === 3, 'রিপোর্টে শাখা অনুযায়ী বিক্রি আসে (মূল + ২ শাখা)');
    const b1 = bStats.find((b) => b.id === branch1);
    assert(b1 && b1.todayTotal === 520 && b1.todayCount === 2, 'মিরপুর শাখার আজকের বিক্রি সঠিক');
    const mainStats = bStats.find((b) => b.id === null);
    assert(mainStats && mainStats.todayTotal === 130 && mainStats.todayCount === 1, 'মূল দোকানের হিসাব আলাদা আসে');
    r = await api('POST', '/api/branches/' + branch1 + '/toggle');
    assert(r.status === 200 && r.data.branch.active === false, 'শাখা বন্ধ করা যায়');
    r = await api('POST', '/api/branches/' + branch2 + '/delete', { password: 'super123' });
    assert(r.status === 200, 'শাখা মুছে ফেলা যায়');
    r = await api('GET', '/api/branches');
    assert(r.data.branches.length === 1 && !r.data.branches.some((b) => b.id === branch2), 'মুছে ফেলা শাখা তালিকায় নেই');
    token = smallToken;
    r = await api('GET', '/api/branches');
    assert(r.status === 200 && r.data.branches.length === 0, 'ছোট দোকানে শাখা তালিকা ফাঁকা');

    token = superToken;
    r = await api('POST', '/api/sales', { items: [{ productId: oilId, qty: 1, price: 130 }], type: 'cash' });
    assert(r.status === 200 && /^INV-\d{6}$/.test(r.data.sale.receiptNo), 'রিসিট QR: সেল তৈরি হয়');
    r = await api('GET', '/api/sales/' + r.data.sale.id);
    assert(r.status === 200 && r.data.sale.sellerName && r.data.sale.receiptNo, 'রিসিটের QR স্ক্যানে রেকর্ড আসে (/api/sales/:id)');
    r = await api('GET', '/api/sales/00000000-0000-0000-0000-000000000000');
    assert(r.status === 404, 'ভুল রিসিট আইডিতে 404');

    token = superToken;
    r = await api('POST', '/api/vendors', { name: 'রহিম ট্রেডার্স', phone: '01711111111' });
    assert(r.status === 200 && r.data.vendor.id, 'সরবরাহকারী তৈরি হয়');
    const vendorId = r.data.vendor.id;
    r = await api('POST', '/api/purchases', { vendorId, payType: 'cash', items: [{ productId: oilId, qty: 5, buyPrice: 100 }] });
    assert(r.status === 200 && r.data.purchase.total === 500, 'এক ভেন্ডর থেকে বহু পণ্য কেনা (পুরনো পণ্য)');
    r = await api('GET', '/api/products');
    const oilV = r.data.products.find((p) => p.id === oilId);
    assert(oilV && oilV.vendorId === vendorId && oilV.vendorName === 'রহিম ট্রেডার্স', 'প্রোডাক্টে ভেন্ডর জমা হয়');
    r = await api('POST', '/api/purchases', { vendorId, payType: 'due', items: [{ name: 'ভেন্ডর চিপস', sellPrice: 20, qty: 10, buyPrice: 12 }] });
    assert(r.status === 200, 'নতুন পণ্যসহ বাকিতে কেনা');
    r = await api('GET', '/api/products');
    const vendorChips = r.data.products.find((p) => p.name === 'ভেন্ডর চিপস');
    assert(vendorChips && vendorChips.stock === 10 && chips.buyPrice === 12, 'কেনার সাথে সাথে স্টক বাড়ে');
    r = await api('GET', '/api/vendors');
    const vRow = r.data.vendors.find((v) => v.id === vendorId);
    assert(vRow && vRow.totalPurchased === 620 && vRow.due === 120, 'ভেন্ডর রিপোর্ট: মোট কেনা ও বাকি সঠিক');
    r = await api('POST', '/api/vendors/' + vendorId + '/delete');
    assert(r.status === 403 && r.data.error === 'WRONG_PASSWORD', 'পাসওয়ার্ড ছাড়া ভেন্ডর ডিলিট হয় না');
    r = await api('POST', '/api/vendors/' + vendorId + '/delete', { password: 'super123' });
    assert(r.status === 400 && r.data.error === 'VENDOR_IN_USE', 'কেনাকাটা আছে এমন ভেন্ডর মোছা যায় না');
    r = await api('POST', '/api/vendors/' + vendorId + '/pay', { amount: 50 });
    assert(r.status === 200 && r.data.due === 70, 'ভেন্ডরকে টাকা দিলে বাকি কমে');
    r = await api('GET', '/api/purchases');
    assert(r.status === 200 && r.data.purchases.length >= 2, 'কেনাকাটার হিস্ট্রি আসে');
    r = await api('POST', '/api/products', { name: 'ভেন্ডর সাবান', sellPrice: 40, buyPrice: 30, stock: 5, vendorId });
    assert(r.status === 200 && r.data.product.vendorId === vendorId, 'প্রোডাক্ট অ্যাডে ভেন্ডর সিলেক্ট');

    token = superToken;
    r = await api('POST', '/api/employees', { name: '', phone: '01722222222' });
    assert(r.status === 400 && r.data.error === 'NEED_EMPLOYEE_NAME', 'কর্মচারীর নাম ছাড়া হয় না');
    r = await api('POST', '/api/employees', { name: 'করিম মিয়া', phone: '01722222222', designation: 'সেলসম্যান', monthlySalary: 8000 });
    assert(r.status === 200 && r.data.employee.id, 'কর্মচারী তৈরি হয়');
    const empId = r.data.employee.id;
    r = await api('POST', '/api/employees', { name: 'সেলিনা বেগম', designation: 'ক্যাশিয়ার', monthlySalary: 6000 });
    assert(r.status === 200, 'দ্বিতীয় কর্মচারী তৈরি হয়');
    r = await api('POST', '/api/employees/' + empId + '/pay', { kind: 'salary', amount: 5000 });
    assert(r.status === 200, 'কর্মচারীকে বেতন দেওয়া যায়');
    r = await api('POST', '/api/employees/' + empId + '/pay', { kind: 'bonus', amount: 500, note: 'ঈদ' });
    assert(r.status === 200, 'বোনাস দেওয়া যায়');
    r = await api('POST', '/api/employees/' + empId + '/pay', { kind: 'advance', amount: 1000 });
    assert(r.status === 200, 'অ্যাডভান্স দেওয়া যায়');
    r = await api('POST', '/api/employees/' + empId + '/pay', { kind: 'salary', amount: -5 });
    assert(r.status === 400 && r.data.error === 'BAD_AMOUNT', 'ঋণাত্মক টাকা যায় না');
    r = await api('GET', '/api/employees');
    const empRow = r.data.employees.find((e) => e.id === empId);
    assert(empRow && empRow.totalPaid === 6500 && empRow.totalSalaryPaid === 5000 && empRow.totalBonus === 500 && empRow.totalAdvance === 1000, 'কর্মচারী রিপোর্ট: বেতন/বোনাস/অ্যাডভান্স সঠিক');
    const now2 = new Date();
    const todayStr = now2.getFullYear() + '-' + String(now2.getMonth() + 1).padStart(2, '0') + '-' + String(now2.getDate()).padStart(2, '0');
    r = await api('POST', '/api/attendance', { employeeId: empId, date: todayStr, status: 'present' });
    assert(r.status === 200 && r.data.record.status === 'present', 'হাজিরা দেওয়া যায়');
    r = await api('POST', '/api/attendance', { employeeId: empId, date: todayStr, status: 'absent' });
    assert(r.status === 200 && r.data.record.status === 'absent', 'হাজিরা আপডেট হয় (একই দিনে)');
    r = await api('GET', '/api/attendance');
    assert(r.status === 200 && r.data.records.length === 1 && r.data.records[0].status === 'absent', 'হাজিরা তালিকায় আপডেট হওয়া রেকর্ড আসে');
    r = await api('GET', '/api/employees');
    const empRow2 = r.data.employees.find((e) => e.id === empId);
    assert(empRow2 && empRow2.thisMonthPresent === 0 && empRow2.thisMonthAbsent === 1, 'কর্মচারী রিপোর্টে এ মাসের হাজিরা সঠিক');
    r = await api('GET', '/api/employees/' + empId + '/ledger');
    assert(r.status === 200 && r.data.payments.length === 3 && r.data.payments[0].createdAt >= r.data.payments[2].createdAt, 'কর্মচারী লেজারে সব পেমেন্ট আসে (নতুন আগে)');
    r = await api('POST', '/api/employees/' + empId + '/delete');
    assert(r.status === 400 && r.data.error === 'EMPLOYEE_IN_USE', 'পেমেন্ট আছে এমন কর্মচারী মোছা যায় না');
    r = await api('POST', '/api/employees/' + empId, { phone: '01833333333' });
    assert(r.status === 200 && r.data.employee.phone === '01833333333', 'কর্মচারী এডিট হয়');
    r = await api('POST', '/api/employees/' + empId, { joinDate: '2025-01-15' });
    assert(r.status === 200 && r.data.employee.joinDate === '2025-01-15', 'কর্মচারীর যোগদানের তারিখ সেভ/আপডেট হয়');
    r = await api('GET', '/api/expenses');
    const salExp = r.data.expenses.find((e) => e.note && e.note.includes('করিম মিয়া') && e.note.includes('বেতন'));
    assert(r.status === 200 && salExp && salExp.amount === 5000, 'বেতন খরচে (expense) যোগ হয়');

    token = superToken;
    r = await api('POST', '/api/products', { name: 'ক্যাটাগরি চিপস', sellPrice: 25, buyPrice: 18, stock: 30, category: 'grocery', size: '500 গ্রাম', packSize: 12 });
    assert(r.status === 200 && r.data.product.category === 'grocery' && r.data.product.size === '500 গ্রাম' && r.data.product.packSize === 12, 'পণ্যে কেটাগরি, সাইজ ও প্যাক সাইজ সেভ হয়');
    r = await api('POST', '/api/products/' + r.data.product.id, { category: 'tea', size: '250 গ্রাম' });
    assert(r.status === 200 && r.data.product.category === 'tea' && r.data.product.size === '250 গ্রাম', 'পণ্য এডিটে কেটাগরি/সাইজ আপডেট হয়');

    token = superToken;
    r = await api('POST', '/api/sellers', { name: 'সিংক কর্মচারী', username: 'sinkemp1', password: 'pass1234', designation: 'প্যাকার', monthlySalary: 4000 });
    assert(r.status === 200 && r.data.seller.employeeId, 'সেলার তৈরিলে কর্মচারী অটো-লিংক হয়');
    const syncSellerId = r.data.seller.id;
    const syncEmpId = r.data.seller.employeeId;
    r = await api('GET', '/api/employees');
    const syncEmp = r.data.employees.find((e) => e.id === syncEmpId);
    assert(syncEmp && syncEmp.hasLogin && syncEmp.username === 'sinkemp1' && syncEmp.monthlySalary === 4000, 'কর্মচারী তালিকায় লগইন ও বেতন সিঙ্ক হয়');
    r = await api('POST', '/api/sellers/' + syncSellerId + '/toggle');
    assert(r.status === 200, 'সেলার টগল হয়');
    r = await api('GET', '/api/employees');
    const syncEmp2 = r.data.employees.find((e) => e.id === syncEmpId);
    assert(syncEmp2 && syncEmp2.active === false, 'সেলার বন্ধ = কর্মচারী বন্ধ (সিঙ্ক)');
    r = await api('POST', '/api/sellers/' + syncSellerId + '/delete', { password: 'super123' });
    assert(r.status === 200, 'সেলার মছা যায়');
    r = await api('GET', '/api/employees');
    assert(!r.data.employees.some((e) => e.id === syncEmpId), 'সেলার মছলে লিংকড কর্মচারীও মছে যায়');

    // ডিলিটে পাসওয়ার্ড যাচাই + অ্যাক্টিভিটি লগ
    token = superToken;
    r = await api('POST', '/api/products', { name: 'লগ চিপস', sellPrice: 10, buyPrice: 5, stock: 10 });
    const pwProdId = r.data.product.id;
    r = await api('POST', '/api/sales', { items: [{ productId: pwProdId, qty: 1, price: 10 }], type: 'cash' });
    assert(r.status === 200, 'লগ টেস্টের বিক্রি হয়');
    r = await api('POST', '/api/products/' + pwProdId + '/delete');
    assert(r.status === 403 && r.data.error === 'WRONG_PASSWORD', 'পাসওয়ার্ড ছাড়া পণ্য ডিলিট হয় না');
    r = await api('POST', '/api/products/' + pwProdId + '/delete', { password: 'ভুলপাস' });
    assert(r.status === 403 && r.data.error === 'WRONG_PASSWORD', 'ভুল পাসওয়ার্ডেও ডিলিট হয় না');
    r = await api('POST', '/api/products/' + pwProdId + '/delete', { password: 'super123' });
    assert(r.status === 200 && r.data.ok, 'সঠিক পাসওয়ার্ডে ডিলিট হয়');
    r = await api('GET', '/api/activity');
    assert(r.status === 200 && r.data.logs.length > 0, 'দোকান প্যানেলে অ্যাক্টিভিটি লগ আসে');
    assert(r.data.logs.some((l) => l.action === 'PRODUCT_DELETE'), 'লগে পণ্য-ডিলিট এন্ট্রি আছে');
    assert(r.data.logs.some((l) => l.action === 'SALE'), 'লগে বিক্রির এন্ট্রি আছে');
    assert(r.data.logs[0].createdAt >= r.data.logs[r.data.logs.length - 1].createdAt, 'লগ নতুন আগে সজানো');
    token = ownerToken;
    r = await api('GET', '/api/activity');
    assert(r.status === 200 && r.data.logs.some((l) => l.action === 'SHOP_ADD'), 'ওনার প্যানেলে সব দোকানের অ্যাক্টিভিটি আসে');
    const logRow = r.data.logs.find((l) => l.shopName);
    assert(logRow && logRow.shopName, 'ওনার লগে দোকানের নাম যুক্ত হয়');

    // ---- ব্রাঞ্চ অ্যাকাউন্ট (শাখা লগইন) ব্লক ----
    token = superToken;
    r = await api('POST', '/api/branches', { name: 'মিরপুর শাখা', username: 'mirpurbr', password: 'br1234' });
    assert(r.status === 200 && r.data.branch.id, 'ব্রাঞ্চ + লগইন একসাথে তৈরি হয়');
    const branchAccId = r.data.branch.id;
    r = await api('POST', '/api/branches', { name: 'দ্বিতীয় শাখা', username: 'mirpurbr', password: 'br2345' });
    assert(r.status === 400 && r.data.error === 'USERNAME_TAKEN', 'ডুপ্লিকেট ব্রাঞ্চ ইউজারনেম নেয় না');
    r = await api('POST', '/api/login', { username: 'mirpurbr', password: 'br1234' }, false);
    assert(r.status === 200 && r.data.user.role === 'branch', 'ব্রাঞ্চ লগইন কাজ করে');
    const brToken = r.data.token;
    token = brToken;
    r = await api('POST', '/api/sales', { items: [{ productId: oilId, qty: 2 }], type: 'cash' });
    assert(r.status === 200 && r.data.sale.branchId === branchAccId, 'ব্রাঞ্চের বিক্রয় ব্রাঞ্চের নামে জমা হয়');
    r = await api('GET', '/api/sales?range=month');
    assert(r.status === 200 && r.data.sales.length >= 1 && r.data.sales.every((s) => s.branchId === branchAccId), 'ব্রাঞ্চ শুধু নিজের বিক্রয় দেখে');
    r = await api('GET', '/api/reports');
    assert(r.status === 200 && r.data.today.count >= 1, 'ব্রাঞ্চ ড্যাশবোর্ড নিজের হিসাব দেখে');
    r = await api('POST', '/api/employees', { name: 'শাখা কর্মী', designation: 'সেলস', monthlySalary: 5000 });
    assert(r.status === 200 && r.data.employee.branchId === branchAccId, 'ব্রাঞ্চের কর্মচারী ব্রাঞ্চের নামে জমা হয়');
    const brEmpId = r.data.employee.id;
    r = await api('GET', '/api/employees');
    assert(r.status === 200 && r.data.employees.some((e) => e.id === brEmpId), 'ব্রাঞ্চ নিজের কর্মচারী দেখে');
    token = superToken;
    r = await api('POST', '/api/branches', { name: 'দ্বিতীয় শাখা', username: 'brtwo', password: 'br2345' });
    assert(r.status === 200, 'দ্বিতীয় ব্রাঞ্চ তৈরি হয়');
    r = await api('POST', '/api/login', { username: 'brtwo', password: 'br2345' }, false);
    assert(r.status === 200, 'দ্বিতীয় ব্রাঞ্চ লগইন');
    token = r.data.token;
    r = await api('GET', '/api/sales?range=month');
    assert(r.status === 200 && r.data.sales.length === 0, 'অন্য ব্রাঞ্চের হিসাব দেখা যায় না');
    r = await api('GET', '/api/employees');
    assert(r.status === 200 && !r.data.employees.some((e) => e.id === brEmpId), 'অন্য ব্রাঞ্চের কর্মচারী দেখা যায় না');
    token = superToken;
    r = await api('GET', '/api/sales?range=month');
    assert(r.status === 200 && r.data.sales.some((s) => s.branchId === branchAccId), 'অ্যাডমিন (মূল দোকান) সব ব্রাঞ্চের বিক্রয় দেখে');
    r = await api('GET', '/api/employees');
    assert(r.status === 200 && r.data.employees.some((e) => e.id === brEmpId), 'অ্যাডমিন সব ব্রাঞ্চের কর্মচারী দেখে');
    r = await api('GET', '/api/branches');
    assert(r.status === 200 && r.data.branches.filter((b) => b.username).length >= 2, 'ব্রাঞ্চ তালিকায় লগইন ইউজারনেম আসে');
    r = await api('POST', '/api/branches/' + branchAccId + '/credentials', { username: 'mirpurbr2', password: 'br9999' });
    assert(r.status === 200, 'ব্রাঞ্চ লগইন পরিবর্তন হয়');
    r = await api('POST', '/api/login', { username: 'mirpurbr', password: 'br1234' }, false);
    assert(r.status === 401, 'পুরনো পাসওয়ার্ড আর চলে না');
    r = await api('POST', '/api/login', { username: 'mirpurbr2', password: 'br9999' }, false);
    assert(r.status === 200, 'নতুন ব্রাঞ্চ লগইন কাজ করে');
    // ব্রাঞ্চ: স্ট্যাটিক মার্কার
    assert(serverSrc.includes("role === 'branch'") && serverSrc.includes('/api/branches/:id/credentials'), 'ব্রাঞ্চ রুট সার্ভার কোডে আছে');
    assert(appTxt.includes('branchCreds') && appTxt.includes('dashTimer'), 'ব্রাঞ্চ UI ও লাইভ রিফ্রেশ কোডে আছে (app)');
    assert(cssSrc.includes('flex-wrap: nowrap') && cssSrc.includes('.topnav::-webkit-scrollbar'), 'হেডার নেভ এক লাইনে CSS আছে');
    assert(i18nFull.includes('branchCredsTitle') && i18nFull.includes('liveBadge'), 'ব্রাঞ্চ/লাইভ ভাষা কী আছে (i18n)');

    // ফার্মেসি: ওষুধ ক্যাটালগ ও কোম্পানী
    token = superToken;
    r = await api('POST', '/api/products', { name: 'Napa 500mg', sellPrice: 12, buyPrice: 10, stock: 100, company: 'Square Pharmaceuticals' });
    assert(r.status === 200 && r.data.product.company === 'Square Pharmaceuticals', 'প্রোডাক্টে ওষুধ কোম্পানি জমা হয়');
    const napaId = r.data.product.id;
    r = await api('POST', '/api/products/' + napaId, { company: 'Incepta Pharmaceuticals' });
    assert(r.status === 200, 'ওষুধ কোম্পানি পরিবর্তন হয়');
    r = await api('GET', '/api/products');
    assert(r.data.products.find((p) => p.id === napaId).company === 'Incepta Pharmaceuticals', 'পরিবর্তিত কোম্পানি প্রোডাক্ট লিস্টে থাকে');
    // ফার্মেসি: স্ট্যাটিক মার্কার
    assert(catSrc.includes('NEXORA_PHARMA_COMPANIES') && catSrc.includes('Square Pharmaceuticals') && catSrc.includes('Incepta Pharmaceuticals'), '50 ওষুধ কোম্পানী তালিকা কোডে আছে');
    assert(catSrc.includes('pharmacy:') && catSrc.includes('Napa 500mg') && catSrc.includes('ORS Saline (Packet)'), 'ওষুধের কমন পণ্যের তালিকা কোডে আছে');
    assert(serverSrc.includes('body.company'), 'সার্ভারে কোম্পানী ফিল্ড কোডে আছে');
    assert(appTxt.includes('pharmaCompanyLabel') && appTxt.includes('NEXORA_PHARMA_COMPANIES') && appTxt.includes('catPharmacy'), 'ফার্মেসি ফর্ম/ক্যাটালগ কোডে আছে (app)');
    assert(i18nFull.includes('pharmaCompanyLabel') && i18nFull.includes('pharmaCompanyNone') && i18nFull.includes('pharmaMedListLabel') && i18nFull.includes('pharmaMedPick'), 'ফার্মেসি ভাষা কী আছে (i18n)');
    assert(catSrc.includes('NEXORA_PHARMA_MEDICINES') && catSrc.includes('Beximco Pharmaceuticals PLC.') && catSrc.includes('Napa 500 mg'), 'কোম্পানী-ওষুধ লিঙ্ক ম্যাপ কোডে আছে');
    assert(appTxt.includes('updatePharmaDatalist') && appTxt.includes('pharmaAutoCompany') && appTxt.includes('pharma-med-list') && appTxt.includes('pickPharmaMed'), 'কোম্পানী সিলেক্টে ওষুধ ড্রপডাউন ও অ্যাটো-কোম্পানী কোডে আছে (app)');
    assert(i18nFull.includes('brandTechnologies'), 'লগইন ব্রান্ড ভাষা কী আছে (i18n)');
    assert(serverSrc.includes('company: product.company'), 'বিক্রির সময় ওষুধ কোম্পানি স্ন্যাপশট হয় (server)');
    assert(rcptSrc.includes('receiptIsPharmacy') && rcptSrc.includes('rcptPharmaNote1') && rcptSrc.includes('rcptPharmaNote2') && rcptSrc.includes('rcptPharmaNote3') && !rcptSrc.includes('loadReceiptQr') && !rcptSrc.includes('qrImg'), 'ফার্মেসি রিসিট ৩ লাইনে কোডে আছে ও রিসিটে QR নেই (receipt.js)');
    assert(i18nFull.includes('rcptPharmaNote1') && i18nFull.includes('rcptPharmaNote2') && i18nFull.includes('rcptPharmaNote3'), 'ফার্মেসি রিসিটের ৩ লাইনের ভাষা কী আছে (i18n)');
    assert(appTxt.includes('err.SELL_LT_BUY') && appTxt.includes('sellEqBuyWarn'), 'বিক্রয়/ক্রয় মূল্য যাচাই কোডে আছে (app)');
    assert(serverSrc.includes('SELL_LT_BUY'), 'সার্ভারে বিক্রয় মূল্য যাচাই আছে');
    const gm = catSrc.match(/grocery: \[([\s\S]*?)\n    \],/);
    const gCount = gm ? (gm[1].match(/'/g) || []).length / 2 : 0;
    assert(gCount >= 300 && catSrc.includes('হারপিক') && catSrc.includes('ইলিশ মাছ'), 'সুপারমার্কেট/মুদি দোকানের সম্পূর্ণ ডাটাবেজ (' + gCount + ' আইটেম)');
    assert(rcptSrc.includes('nexoraCode128Canvas') && rcptSrc.includes('rcptThanksFor') && rcptSrc.includes('receiptLogoCanvas'), 'রিসিটে লোগো, বারকোড ও Thanks-for-choosing কোডে আছে (receipt.js)');
    assert(appTxt.includes('resolveReceiptScan') && serverSrc.includes('/api/sales/by-receipt/'), 'বারকোড স্ক্যান করে রিসিট খোলা যায় (app+server)');

    token = shopToken;
    r = await api('POST', '/api/products', { name: 'ভুল দাম প্রোডাক্ট', buyPrice: 100, sellPrice: 80, stock: 5 });
    assert(r.status === 400 && r.data.error === 'SELL_LT_BUY', 'বিক্রয় মূল্য ক্রয় মূল্যের চেয়ে কম দিলে বাধা দেয়');
    console.log('\nসব টেস্ট শেষ।');
  } finally {
    server.kill();
  }
}

run().catch((err) => {
  console.error('টেস্ট চলতে সমস্যা:', err);
  process.exitCode = 1;
});
