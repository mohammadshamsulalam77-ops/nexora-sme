'use strict';

/* ---------------- রিসিট প্রিন্ট: ব্লুটুথ থার্মাল (ESC/POS) + ব্রাউজার প্রিন্ট ---------------- */

const BT_PRINTER_SERVICE = '000018f0-0000-1000-8000-00805f9b34fb';
const BT_PRINTER_CHAR = '00002af1-0000-1000-8000-00805f9b34fb';
const BT_SVC_FALLBACKS = [
  '00001811-0000-1000-8000-00805f9b34fb',
  '0000180a-0000-1000-8000-00805f9b34fb',
  '0000ff00-0000-1000-8000-00805f9b34fb'
];

function receiptShop() {
  return (typeof me !== 'undefined' && me && me.shop) ? me.shop : {};
}

function receiptIsPharmacy() {
  const s = receiptShop();
  return !!(s && s.category === 'catPharmacy');
}

function receiptLogoCanvas(W) {
  const shop = receiptShop();
  const txt = (typeof shopInitials === 'function' && shop.name) ? String(shopInitials(shop.name) || '') : '';
  if (!txt) return null;
  const size = Math.max(40, Math.round(W * 0.17));
  const cv = document.createElement('canvas');
  cv.width = size;
  cv.height = size;
  const g = cv.getContext('2d');
  g.fillStyle = '#123a8f';
  g.fillRect(0, 0, size, size);
  g.fillStyle = '#ffb35c';
  g.font = '700 ' + Math.round(size / (txt.length > 2 ? 3.4 : 2.6)) + "px 'Poppins','Hind Siliguri',sans-serif";
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(txt, size / 2, size / 2 + Math.round(size * 0.04));
  return cv;
}

function receiptBarcodeNo(sale) {
  return String((sale && sale.receiptNo) || (sale && sale.id) || 'NEXORA').trim();
}

function receiptMoney(v) {
  return typeof taka === 'function' ? taka(v) : '৳' + Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

function receiptTime(ts) {
  return new Date(ts).toLocaleTimeString((typeof LANG !== 'undefined' && LANG === 'bn') ? 'bn-BD' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
}

function receiptQrUrl(sale) {
  return window.location.origin + '/?rcpt=' + (sale.id || '');
}

function loadReceiptQr(sale) {
  return new Promise((resolve) => {
    if (typeof window.qrcode !== 'function' || !sale || !sale.id) return resolve(null);
    try {
      const qr = window.qrcode(0, 'M');
      qr.addData(receiptQrUrl(sale));
      qr.make();
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = qr.createDataURL(4, 0);
    } catch (err) {
      resolve(null);
    }
  });
}

function wrapRcpt(ctx, text, maxW) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? cur + ' ' + w : w;
    if (ctx.measureText(test).width <= maxW || !cur) cur = test;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [''];
}

function drawReceiptCanvas(sale, W, qrImg) {
  const shop = receiptShop();
  const c = document.createElement('canvas');
  const ctx0 = c.getContext('2d');
  const pad = Math.round(W * 0.035);
  const inner = W - pad * 2;
  const fBig = Math.round(W / 14.5);
  const fHead = Math.round(W / 18);
  const fBody = Math.round(W / 23);
  const fSmall = Math.round(W / 29);
  const font = (px, bold) => (bold ? '700 ' : '400 ') + px + "px 'Hind Siliguri', sans-serif";

  const lines = [];
  const add = (t, size, opts = {}) => lines.push({ t: String(t || ''), size, align: opts.align || 'l', bold: !!opts.bold, gap: opts.gap || 0, two: null });
  const addTwo = (left, right, size, opts = {}) => lines.push({ t: '', size, align: 'l', bold: !!opts.bold, gap: opts.gap || 0, two: { left: String(left || ''), right: String(right || '') } });
  const dash = (gap) => {
    ctx0.font = font(fSmall, false);
    const unit = ctx0.measureText('- ').width || 6;
    const n = Math.max(10, Math.floor(inner / unit));
    add(Array(Math.min(n, 48)).fill('-').join(' '), fSmall, { gap: gap || 0 });
  };

  const logoCv = receiptLogoCanvas(W);
  if (logoCv) lines.push({ t: '', size: fSmall, align: 'c', bold: false, gap: 2, two: null, img: logoCv, imgH: logoCv.height });
  String(shop.name || '').split(/\n/).forEach((n) => add(n, fBig, { align: 'c', bold: true }));
  if (shop.phone) add('☎ ' + shop.phone, fSmall, { align: 'c', gap: 2 });
  if (shop.address) add(shop.address, fSmall, { align: 'c', gap: 2 });
  dash();
  addTwo(
    (typeof t === 'function' ? t('rcptNo') : 'Receipt') + ': ' + (sale.receiptNo || String(sale.id || '').slice(0, 8).toUpperCase()),
    (typeof dfull === 'function' ? dfull(sale.createdAt) : new Date(sale.createdAt).toLocaleDateString()) + ' ' + receiptTime(sale.createdAt),
    fSmall
  );
  dash();

  for (const it of (sale.items || [])) {
    ctx0.font = font(fBody, true);
    const right = receiptMoney(it.qty * it.price);
    const rightW = ctx0.measureText(right).width;
    const wrapped = wrapRcpt(ctx0, it.name, inner - rightW - 10);
    wrapped.forEach((ln, i) => {
      if (i === 0) addTwo(ln, right, fBody, { bold: true });
      else add(ln, fBody);
    });
    if (it.company) {
      add('   💊 ' + it.company, fSmall, { gap: 1 });
    }
    add('   ' + (typeof fmt === 'function' ? fmt(it.qty) : it.qty) + ' × ' + receiptMoney(it.price), fSmall, { gap: 2 });
    if (it.imei) {
      add('   ' + (typeof t === 'function' ? t('rcptImei') : 'IMEI') + ': ' + it.imei, fSmall, { gap: 1 });
    }
    if (it.warrantyMonths > 0) {
      const wEnd = it.warrantyEnd
        ? (typeof dfull === 'function' ? dfull(it.warrantyEnd) : new Date(it.warrantyEnd).toLocaleDateString())
        : '';
      add(
        '   🛡️ ' + (typeof t === 'function' ? t('warrantyBadge', { n: (typeof fmt === 'function' ? fmt(it.warrantyMonths) : it.warrantyMonths) }) : it.warrantyMonths + ' mo') + (wEnd ? ' · ' + wEnd : ''),
        fSmall,
        { gap: 1 }
      );
    }
  }
  const totalQty = (sale.items || []).reduce((a, i) => a + (Number(i.qty) || 0), 0);
  add(
    typeof t === 'function'
      ? t('rcptItemsCount', { n: (typeof fmt === 'function' ? fmt(sale.items.length) : String(sale.items.length)), q: (typeof fmt === 'function' ? fmt(totalQty) : String(totalQty)) })
      : sale.items.length + ' items',
    fSmall,
    { align: 'c', gap: 2 }
  );
  dash();
  addTwo(typeof t === 'function' ? t('rcptTotal') : 'Total', receiptMoney(sale.total), Math.round(W / 16), { bold: true, gap: 4 });
  dash();

  if (sale.type === 'due') {
    addTwo(typeof t === 'function' ? t('rcptDue') : 'Due', receiptMoney(sale.total), fBody, { bold: true });
    if (sale.customerName) add((typeof t === 'function' ? t('rcptCustomer') : 'Customer') + ': ' + sale.customerName, fBody, { gap: 2 });
  } else if (sale.type === 'emi') {
    addTwo(typeof t === 'function' ? t('rcptDue') : 'Due', receiptMoney(sale.total - (sale.down || 0)), fBody, { bold: true });
    if (sale.customerName) add((typeof t === 'function' ? t('rcptCustomer') : 'Customer') + ': ' + sale.customerName, fBody, { gap: 2 });
  } else {
    const pm = sale.paymentMethod && sale.paymentMethod !== 'cash' ? sale.paymentMethod : null;
    const label = pm
      ? (typeof t === 'function' ? t('method' + pm.charAt(0).toUpperCase() + pm.slice(1)) : pm)
      : (typeof t === 'function' ? t('rcptCash') : 'Cash');
    addTwo(label, receiptMoney(sale.total), fBody, { bold: true });
  }
  if (sale.customerName && sale.type === 'cash') {
    add((typeof t === 'function' ? t('rcptCustomer') : 'Customer') + ': ' + sale.customerName, fBody, { gap: 2 });
  }
  if (sale.membership) {
    add(
      (typeof t === 'function' ? t('rcptMembership') : 'Membership') + ': ' + sale.membership,
      fSmall,
      { align: 'c', gap: 2 }
    );
  }
  if (sale.sellerName) {
    add((typeof t === 'function' ? t('rcptSeller') : 'Sales person') + ': ' + sale.sellerName, fSmall, { gap: 1 });
  }
  if (qrImg) {
    lines.push({ t: '', size: fSmall, align: 'c', bold: false, gap: 2, two: null, img: qrImg, imgH: Math.round(W * 0.3) });
  }
  dash(6);
  if (receiptIsPharmacy()) {
    add(typeof t === 'function' ? t('rcptPharmaNote') : '', fSmall, { align: 'c', gap: 2 });
    dash();
  }
  const bcCv = typeof window.nexoraCode128Canvas === 'function'
    ? window.nexoraCode128Canvas(receiptBarcodeNo(sale), { module: 2, height: Math.round(W * 0.12), quiet: 6, color: '#111111' })
    : null;
  if (bcCv) lines.push({ t: '', size: fSmall, align: 'c', bold: false, gap: 2, two: null, img: bcCv, imgH: bcCv.height });
  const shopName1 = String(shop.name || '').split('\n')[0].trim();
  add(
    typeof t === 'function' ? t('rcptThanksFor', { shop: shopName1 }) : 'Thanks for choosing ' + shopName1,
    fBody,
    { align: 'c', gap: 3 }
  );
  add('Powered by Nexora Technologies ☎ 01711458289', fSmall, { align: 'c' });

  let y = pad;
  for (const ln of lines) {
    if (ln.img) {
      ln.h = ln.imgH + ln.gap;
    } else {
      ctx0.font = font(ln.size, ln.bold);
      ln.h = Math.ceil(ln.size * 1.45) + ln.gap;
    }
    ln.y = y;
    y += ln.h;
  }
  c.width = W;
  c.height = y + pad;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = '#000';
  for (const ln of lines) {
    ctx.font = font(ln.size, ln.bold);
    const mid = ln.y + ln.gap + ln.size * 0.9;
    if (ln.img) {
      ctx.drawImage(ln.img, Math.round((W - ln.imgH) / 2), ln.y + ln.gap, ln.imgH, ln.imgH);
    } else if (ln.two) {
      ctx.textAlign = 'left';
      ctx.fillText(ln.two.left, pad, mid);
      ctx.textAlign = 'right';
      ctx.fillText(ln.two.right, W - pad, mid);
    } else if (ln.align === 'c') {
      ctx.textAlign = 'center';
      ctx.fillText(ln.t, W / 2, mid);
    } else {
      ctx.textAlign = 'left';
      ctx.fillText(ln.t, pad, mid);
    }
  }
  return c;
}

function canvasToEscPos(canvas) {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  const img = ctx.getImageData(0, 0, w, h).data;
  const rowBytes = Math.ceil(w / 8);
  const out = [0x1B, 0x40, 0x1B, 0x61, 0x01];
  out.push(0x1D, 0x76, 0x30, 0x00, rowBytes & 255, (rowBytes >> 8) & 255, h & 255, (h >> 8) & 255);
  for (let y = 0; y < h; y++) {
    for (let b = 0; b < rowBytes; b++) {
      let v = 0;
      for (let i = 0; i < 8; i++) {
        const x = b * 8 + i;
        if (x >= w) break;
        const o = (y * w + x) * 4;
        const lum = 0.299 * img[o] + 0.587 * img[o + 1] + 0.114 * img[o + 2];
        if (img[o + 3] > 127 && lum < 160) v |= (0x80 >> i);
      }
      out.push(v);
    }
  }
  out.push(0x1B, 0x64, 0x04, 0x1D, 0x56, 0x42, 0x00);
  return new Uint8Array(out);
}

window.printReceiptBt = async (canvas) => {
  if (!navigator.bluetooth) throw new Error(typeof t === 'function' ? t('btNotSupported') : 'Bluetooth unsupported');
  const device = await navigator.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: [BT_PRINTER_SERVICE].concat(BT_SVC_FALLBACKS)
  });
  const data = canvasToEscPos(canvas);
  const server = await device.gatt.connect();
  let char = null;
  try {
    const svc = await server.getPrimaryService(BT_PRINTER_SERVICE);
    char = await svc.getCharacteristic(BT_PRINTER_CHAR);
  } catch (e) {
    const services = await server.getPrimaryServices();
    for (const s of services) {
      const chars = await s.getCharacteristics();
      for (const ch of chars) {
        if (ch.properties.write || ch.properties.writeWithoutResponse) { char = ch; break; }
      }
      if (char) break;
    }
  }
  if (!char) throw new Error(typeof t === 'function' ? t('btNoPrinter') : 'Printer not found');
  const CHUNK = 180;
  for (let off = 0; off < data.length; off += CHUNK) {
    const chunk = data.slice(off, Math.min(off + CHUNK, data.length));
    if (char.properties.write) await char.writeValue(chunk);
    else await char.writeValueWithoutResponse(chunk);
    await new Promise((r) => setTimeout(r, 20));
  }
};

function printReceiptBrowser(sale, qrData) {
  const shop = receiptShop();
  const rows = (sale.items || []).map((it) => {
    const sub = `${fmt(it.qty)} × ${receiptMoney(it.price)}`
      + (it.company ? `<br />💊 ${esc(it.company)}` : '')
      + (it.imei ? `<br />IMEI: ${esc(it.imei)}` : '')
      + (it.warrantyMonths > 0
        ? `<br />🛡️ ${esc(t('warrantyBadge', { n: fmt(it.warrantyMonths) }))}${it.warrantyEnd ? ' · ' + esc(dfull(it.warrantyEnd)) : ''}`
        : '');
    return `<tr><td><strong>${esc(it.name)}</strong><div class="rc-sub">${sub}</div></td><td class="rc-r"><strong>${receiptMoney(it.qty * it.price)}</strong></td></tr>`;
  }).join('');
  const totalQty = (sale.items || []).reduce((a, i) => a + (Number(i.qty) || 0), 0);
  const itemsCount = t('rcptItemsCount', { n: fmt(sale.items.length), q: fmt(totalQty) });
  const rcLogoTxt = (typeof shopInitials === 'function' && shop.name) ? String(shopInitials(shop.name) || '') : '';
  const receiptLogoDiv = rcLogoTxt ? '<div class="rc-logo">' + esc(rcLogoTxt) + '</div>' : '';
  const rcBarcodeSvg = typeof window.nexoraCode128Svg === 'function'
    ? window.nexoraCode128Svg(receiptBarcodeNo(sale), { module: 2, height: 40, quiet: 6, showText: false })
    : '';
  const payLabel = sale.type === 'due'
    ? t('rcptDue')
    : (sale.paymentMethod && sale.paymentMethod !== 'cash'
      ? t('method' + sale.paymentMethod.charAt(0).toUpperCase() + sale.paymentMethod.slice(1))
      : t('rcptCash'));
  const el = document.getElementById('print-area') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'print-area' }));
  el.innerHTML = `
    ${receiptLogoDiv}
    <div class="rc-shop">${esc(String(shop.name || '').replace(/\n/g, ' '))}</div>
    ${shop.phone ? '<div class="rc-center rc-sub">☎ ' + esc(shop.phone) + '</div>' : ''}
    ${shop.address ? '<div class="rc-center rc-sub">' + esc(shop.address) + '</div>' : ''}
    <div class="rc-hr"></div>
    <div class="rc-meta"><span>${esc(t('rcptNo'))}: ${esc(sale.receiptNo || (sale.id || '').slice(0, 8).toUpperCase())}</span><span>${esc(dfull(sale.createdAt))} ${esc(receiptTime(sale.createdAt))}</span></div>
    <div class="rc-hr"></div>
    <table class="rc-items">${rows}</table>
    <div class="rc-center rc-sub">${esc(itemsCount)}</div>
    <div class="rc-hr"></div>
    <div class="rc-total"><span>${esc(t('rcptTotal'))}</span><span>${receiptMoney(sale.total)}</span></div>
    <div class="rc-hr"></div>
    <div class="rc-pay"><span>${esc(payLabel)}</span><span>${receiptMoney(sale.total)}</span></div>
    ${sale.customerName ? '<div class="rc-sub">' + esc(t('rcptCustomer')) + ': ' + esc(sale.customerName) + '</div>' : ''}
    ${sale.membership ? '<div class="rc-sub" dir="ltr">' + esc(t('rcptMembership')) + ': ' + esc(sale.membership) + '</div>' : ''}
    ${sale.sellerName ? '<div class="rc-sub">' + esc(t('rcptSeller')) + ': ' + esc(sale.sellerName) + '</div>' : ''}
    ${qrData ? '<div class="rc-center"><img src="' + qrData + '" alt="QR" style="width:92px;height:92px" /></div>' : ''}
    <div class="rc-hr"></div>
    ${receiptIsPharmacy() ? '<div class="rc-center rc-sub">' + esc(t('rcptPharmaNote')) + '</div><div class="rc-hr"></div>' : ''}
    ${rcBarcodeSvg ? '<div class="rc-center rc-barcoder">' + rcBarcodeSvg + '</div>' : ''}
    <div class="rc-center">${esc(t('rcptThanksFor', { shop: String(shop.name || '').split('\n')[0].trim() }))}</div>
    <div class="rc-center rc-sub">Powered by Nexora Technologies ☎ 01711458289</div>`;
  document.body.classList.add('printing');
  window.print();
  setTimeout(() => {
    document.body.classList.remove('printing');
    el.innerHTML = '';
  }, 400);
}

window.printReceipt = async (sale) => {
  if (!sale) return;
  await (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve());
  const qrImg = await loadReceiptQr(sale);
  let dots = Number(localStorage.getItem('nexora_receipt_w')) || 384;
  openModal(`
    <h3>${esc(t('receiptTitle'))}</h3>
    <div class="rcpt-wrap"><canvas id="rcpt-canvas" class="rcpt-preview"></canvas></div>
    <div class="rcpt-width">
      <label>${esc(t('printerWidth'))}</label>
      <select id="rcpt-width">
        <option value="384" ${dots === 384 ? 'selected' : ''}>${esc(t('rcpt58'))}</option>
        <option value="576" ${dots === 576 ? 'selected' : ''}>${esc(t('rcpt80'))}</option>
      </select>
    </div>
    <div class="form-actions">
      <button class="btn btn-primary" id="rcpt-bt-btn">${esc(t('btPrintBtn'))}</button>
      <button class="btn btn-blue" id="rcpt-browser-btn">${esc(t('browserPrintBtn'))}</button>
      <button class="btn btn-ghost" id="rcpt-close-btn">${esc(t('closeNoPrint'))}</button>
    </div>
    <p id="rcpt-status" style="color:var(--muted);font-size:13.5px;min-height:18px"></p>`);
  const draw = () => {
    dots = Number($('#rcpt-width').value) || 384;
    localStorage.setItem('nexora_receipt_w', String(dots));
    const src = drawReceiptCanvas(sale, dots, qrImg);
    const el = $('#rcpt-canvas');
    el.width = src.width;
    el.height = src.height;
    el.getContext('2d').drawImage(src, 0, 0);
  };
  draw();
  $('#rcpt-width').addEventListener('change', draw);
  $('#rcpt-close-btn').addEventListener('click', closeModal);
  $('#rcpt-browser-btn').addEventListener('click', () => printReceiptBrowser(sale, qrImg ? qrImg.src : null));
  $('#rcpt-bt-btn').addEventListener('click', async () => {
    const status = $('#rcpt-status');
    status.textContent = t('btConnecting');
    try {
      await window.printReceiptBt($('#rcpt-canvas'));
      status.textContent = t('btDone');
      toast(t('btDone'));
    } catch (err) {
      status.textContent = t('btFail', { msg: err.message || '' });
    }
  });
};

window.printReceiptById = async (id) => {
  try {
    const { sales } = await api('/api/sales?range=month');
    const sale = (sales || []).find((s) => s.id === id);
    if (!sale) return toast(t('err.NOT_FOUND'), true);
    window.printReceipt(sale);
  } catch (err) {
    toast(terr(err), true);
  }
};
