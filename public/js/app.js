'use strict';

/* ---------------- সহায়ক ---------------- */

const $ = (sel) => document.querySelector(sel);
const api = async (url, options = {}) => {
  const token = localStorage.getItem('nexora_token');
  const res = await fetch(url, {
    method: options.method || 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {})
    },
    body: options.body ? JSON.stringify(options.body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && !url.includes('/login')) {
      logout();
    }
    const err = new Error(data.error || 'SERVER_ERROR');
    err.params = data.params;
    throw err;
  }
  return data;
};

function toast(msg, isErr = false) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.toggle('err', isErr);
  el.classList.remove('hidden');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.add('hidden'), 3000);
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (err) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      return document.execCommand('copy');
    } finally {
      ta.remove();
    }
  }
}

window.copyLoginLink = async () => {
  if (await copyText(window.location.origin)) toast(t('copiedToast'));
};

window.backupData = async () => {
  try {
    const token = localStorage.getItem('nexora_token');
    const res = await fetch('/api/export', { headers: { Authorization: 'Bearer ' + token } });
    if (!res.ok) throw new Error('SERVER_ERROR');
    const blob = await res.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'nexora-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    a.click();
    URL.revokeObjectURL(a.href);
    toast(t('backupToast'));
  } catch (err) {
    toast(terr(err), true);
  }
};

window.shareShop = async (name, username, password) => {
  const message = t('shareMessage', {
    link: window.location.origin,
    username,
    password: password || t('shareExistingPassword')
  });
  openModal(`
    <h3>${esc(t('shareTitle', { name }))}</h3>
    <p style="margin:10px 0 8px;color:var(--muted);font-size:14px">${esc(t('shareHint'))}</p>
    <pre class="share-text">${esc(message)}</pre>
    <div class="form-actions">
      <button class="btn btn-primary" id="share-copy-btn">${esc(t('shareCopyAll'))}</button>
    </div>
    <p style="margin-top:10px;color:var(--muted);font-size:13px">${esc(t('shareDoneHint'))}</p>
  `);
  $('#share-copy-btn').addEventListener('click', async () => {
    if (await copyText(message)) {
      toast(t('copiedToast'));
      closeModal();
    }
  });
};

/* ---------------- স্টেট ---------------- */

let me = null;
let products = [];
let customers = [];
let cart = [];
let saleType = 'cash';
let selectedCustomer = null;
let currentTab = 'shops';
let dashTimer = null;

function stopDashTimer() {
  if (dashTimer) {
    clearInterval(dashTimer);
    dashTimer = null;
  }
}

/* ---------------- লগইন / লগআউট ---------------- */

function logout() {
  stopDashTimer();
  api('/api/logout', { method: 'POST' }).catch(() => {});
  localStorage.removeItem('nexora_token');
  me = null;
  stopScanner();
  showLogin();
}

function showLogin() {
  $('#login-view').classList.remove('hidden');
  $('#app-view').classList.add('hidden');
  $('#login-error').classList.add('hidden');
}

async function checkSession() {
  try {
    me = await api('/api/me');
    enterApp();
  } catch (err) {
    showLogin();
  }
}

function enterApp() {
  $('#login-view').classList.add('hidden');
  $('#app-view').classList.remove('hidden');
  $('#topbar-username').textContent =
    me.role === 'seller' && me.sellerName
      ? me.sellerName + (me.sellerCode ? ' · ' + me.sellerCode : '') + (me.branchName ? ' · ' + me.branchName : '')
      : me.username;
  $('#topbar-shop').textContent = me.role === 'owner' ? t('ownerPanel') : (me.role === 'branch' && me.branchName ? me.branchName : (me.shop ? me.shop.name : ''));
  const tb = $('#topbar-barcode');
  if (tb) {
    if (me.role === 'owner') tb.classList.add('hidden');
    else {
      tb.classList.remove('hidden');
      tb.textContent = t('barcodePrintBtn');
    }
  }
  buildNav();
  renderSidebar();
  navigate(me.role === 'owner' ? 'shops' : 'dashboard');
  const rcptId = new URLSearchParams(window.location.search).get('rcpt');
  if (rcptId) {
    history.replaceState(null, '', window.location.pathname);
    showSaleRecord(rcptId);
  }
}

function buildNav() {
  const nav = $('#main-nav');
  nav.innerHTML = '';
  const tabs = me.role === 'owner'
    ? [['shops', 'navShops'], ['newshop', 'navNewShop'], ['activity', 'navActivity']]
    : me.role === 'branch'
      ? [
          ['dashboard', 'navDashboard'],
          ['search', 'navSearch'],
          ['pos', 'navPos'],
          ['products', 'navProducts'],
          ['customers', 'navCustomers'],
          ['expenses', 'navExpenses'],
          ['emi', 'navEmi'],
          ['employees', 'navEmployees'],
          ['sellers', 'navSellers'],
          ['sales', 'navSales'],
          ['activity', 'navActivity']
        ]
    : me.role === 'seller'
     ? [
          ['dashboard', 'navDashboard'],
          ['search', 'navSearch'],
          ['pos', 'navPos'],
          ['products', 'navProducts'],
          ['customers', 'navCustomers'],
          ['expenses', 'navExpenses'],
          ['emi', 'navEmi'],
          ['sales', 'navSales']
        ]
      : [
          ['dashboard', 'navDashboard'],
          ['search', 'navSearch'],
          ['pos', 'navPos'],
          ['products', 'navProducts'],
          ['customers', 'navCustomers'],
          ['expenses', 'navExpenses'],
          ['vendors', 'navVendors'],
          ['emi', 'navEmi'],
          ...(me.shop && me.shop.type === 'super' ? [['branches', 'navBranches']] : []),
          ['sellers', 'navSellers'],
          ['employees', 'navEmployees'],
          ['sales', 'navSales'],
          ['activity', 'navActivity']
        ];
  for (const [id, key] of tabs) {
    const btn = document.createElement('button');
    const label = t(key);
    const sp = label.indexOf(' ');
    const icon = sp > 0 ? label.slice(0, sp) : '';
    const text = sp > 0 ? label.slice(sp + 1) : label;
    btn.innerHTML = (icon ? '<span class="nav-icon">' + icon + '</span>' : '') +
      '<span class="nav-label">' + esc(text) + '</span>';
    btn.dataset.tab = id;
    btn.addEventListener('click', () => navigate(id));
    nav.appendChild(btn);
  }
}

/* ---------------- সাইডবার: দ্রুত এন্ট্রি ---------------- */

function renderSidebar() {
  const sb = $('#sidebar');
  if (!sb) return;
  if (!me) {
    sb.innerHTML = '';
    return;
  }
  let items;
  if (me.role === 'owner') {
    items = [['shops', 'sbShops'], ['newshop', 'sbNewShop']];
  } else if (me.role === 'seller') {
    items = [['pos', 'sbNewSale'], ['customers', 'sbNewCustomer']];
  } else if (me.role === 'branch') {
    items = [
      ['pos', 'sbNewSale'],
      ['products', 'sbNewProduct'],
      ['customers', 'sbNewCustomer'],
      ['expenses', 'sbNewExpense'],
      ['employees', 'sbNewEmployee'],
      ['sellers', 'sbNewSeller']
    ];
  } else {
    items = [
      ['pos', 'sbNewSale'],
      ['purchase', 'sbNewPurchase'],
      ['products', 'sbNewProduct'],
      ['customers', 'sbNewCustomer'],
      ['expenses', 'sbNewExpense'],
      ['employees', 'sbNewEmployee'],
      ['sellers', 'sbNewSeller']
    ];
    if (me.shop && me.shop.type === 'super') items.push(['branches', 'sbNewBranch']);
  }
  sb.innerHTML =
    '<div class="sb-title">' + esc(t('sidebarTitle')) + '</div>' +
    items.map((it) =>
      '<button type="button" data-sb="' + it[0] + '" onclick="sbGo(\'' + it[0] + '\')">' + esc(t(it[1])) + '</button>'
    ).join('');
  highlightSidebar();
}

function highlightSidebar() {
  document.querySelectorAll('#sidebar button').forEach((b) => {
    b.classList.toggle('active', b.dataset.sb === currentTab);
  });
}

window.sbGo = async (tab) => {
  if (tab === 'purchase') {
    navigate('vendors');
    for (let i = 0; i < 20 && !vendorCache.length; i++) {
      await new Promise((r) => setTimeout(r, 150));
    }
    if (vendorCache.length) openPurchase(vendorCache[0].id);
    return;
  }
  navigate(tab);
};

function navigate(tab) {
  currentTab = tab;
  stopDashTimer();
  if (me && (me.role === 'shop' || me.role === 'branch') && tab === 'dashboard') {
    dashTimer = setInterval(() => {
      if (currentTab === 'dashboard') renderDashboard();
    }, 15000);
  }
  document.querySelectorAll('.topnav button').forEach((b) => {
    b.classList.toggle('active', b.dataset.tab === tab);
  });
  document.querySelectorAll('#sidebar button').forEach((b) => {
    b.classList.toggle('active', b.dataset.sb === tab);
  });
  renderCurrent();
}

function renderCurrent(keepCart = false) {
  cart = keepCart ? cart : (currentTab === 'pos' ? cart : []);
  if (currentTab === 'shops') renderShops();
  else if (currentTab === 'newshop') renderNewShop();
  else if (currentTab === 'dashboard') renderDashboard();
  else if (currentTab === 'search') renderGlobalSearch();
  else if (currentTab === 'pos') renderPOS(keepCart);
  else if (currentTab === 'products') renderProducts();
  else if (currentTab === 'customers') renderCustomers();
  else if (currentTab === 'expenses') renderExpenses();
  else if (currentTab === 'vendors') renderVendors();
  else if (currentTab === 'emi') renderEmi();
  else if (currentTab === 'sellers') renderSellers();
  else if (currentTab === 'employees') renderEmployees();
  else if (currentTab === 'branches') renderBranches();
  else if (currentTab === 'sales') renderSales();
  else if (currentTab === 'activity') renderActivity();
}

window.onLangChange = () => {
  if (!me) {
    applyStaticI18n();
    return;
  }
  buildNav();
  renderSidebar();
  const tb = $('#topbar-barcode');
  if (tb) {
    if (me.role === 'owner') tb.classList.add('hidden');
    else tb.textContent = t('barcodePrintBtn');
  }
  $('#topbar-shop').textContent = me.role === 'owner' ? t('ownerPanel') : (me.role === 'branch' && me.branchName ? me.branchName : (me.shop ? me.shop.name : ''));
  renderCurrent(currentTab === 'pos');
};

/* ---------------- ওনার: দোকান তালিকা ---------------- */

async function renderShops() {
  const main = $('#main');
  main.innerHTML = '<div class="card"><h2>' + t('shopsTitle') + '</h2><p>' + t('loading') + '</p></div>';
  try {
    const { shops } = await api('/api/shops');
    main.innerHTML = `
      <div class="card">
        <h3>${esc(t('loginLinkCard'))}</h3>
        <p style="margin-bottom:10px;color:var(--muted);font-size:14px">${esc(t('loginLinkText'))}</p>
        <div class="link-box">
          <code id="login-link">${esc(window.location.origin)}</code>
          <button class="btn btn-blue btn-sm" onclick="copyLoginLink()">${esc(t('copyBtn'))}</button>
          <button class="btn btn-ghost btn-sm" onclick="backupData()">${esc(t('backupBtn'))}</button>
        </div>
        <p style="margin-top:10px;color:var(--muted);font-size:13.5px">${esc(t('loginLinkHint'))}</p>
      </div>
      <div class="card">
        <div class="section-row">
          <h2>${esc(t('shopsCount', { n: fmt(shops.length) }))}</h2>
          <button class="btn btn-primary" onclick="navigate('newshop')">${esc(t('newShopBtn'))}</button>
        </div>
        ${shops.length === 0
          ? '<p style="color:var(--muted)">' + esc(t('noShops')) + '</p>'
          : `<div class="table-wrap"><table>
              <thead><tr>
                <th>${esc(t('thShopName'))}</th><th>${esc(t('shopTypeLabel'))}</th><th>${esc(t('thPhone'))}</th><th>${esc(t('thUsername'))}</th>
                <th>${esc(t('thStatus'))}</th><th>${esc(t('thDate'))}</th><th>${esc(t('thActions'))}</th>
              </tr></thead>
              <tbody>
                ${shops.map((s) => `
                  <tr>
                    <td><strong>${esc(s.name)}</strong></td>
                    <td><span class="badge ${s.type === 'small' ? 'badge-orange' : 'badge-purple'}">${esc(t(s.type === 'small' ? 'typeSmall' : 'typeSuper'))}</span>${s.category ? `<br /><small style="color:var(--muted)">${esc(t(s.category))}</small>` : ''}</td>
                    <td dir="ltr">${esc(s.phone || '—')}</td>
                    <td dir="ltr">${s.usernames.map(esc).join(', ') || '—'}</td>
                    <td>${s.active
                      ? '<span class="badge badge-green">' + esc(t('activeBadge')) + '</span>'
                      : '<span class="badge badge-red">' + esc(t('inactiveBadge')) + '</span>'}</td>
                    <td>${dt(s.createdAt)}${s.membershipStart ? `<br /><small style="color:var(--muted)">📅 ${esc(t('memberSinceLabel'))}: ${esc(dfull(s.membershipStart))}</small>` : ''}</td>
                    <td>
                      <button class="btn btn-sm ${s.active ? 'btn-danger' : 'btn-green'}"
                        onclick="toggleShop('${s.id}')">${s.active ? esc(t('btnDeactivate')) : esc(t('btnActivate'))}</button>
                      <button class="btn btn-sm btn-ghost" onclick="editCredentials('${s.id}')">${esc(t('btnCredentials'))}</button>
                      <button class="btn btn-sm btn-ghost" onclick="shareShop('${esc(s.name).replace(/'/g, "\\'")}', '${s.usernames[0] || ''}', '')">${esc(t('btnShare'))}</button>
                      <button class="btn btn-sm btn-danger" onclick="deleteShop('${s.id}', '${esc(s.name).replace(/'/g, "\\'")}')">${esc(t('btnDelete'))}</button>
                    </td>
                  </tr>`).join('')}
              </tbody>
            </table></div>`}
      </div>`;
  } catch (err) {
    toast(terr(err), true);
  }
}

window.toggleShop = async (id) => {
  try {
    const { shop } = await api('/api/shops/' + id + '/toggle', { method: 'POST' });
    toast(t(shop.active ? 'shopActivated' : 'shopDeactivated', { name: shop.name }));
    renderShops();
  } catch (err) {
    toast(terr(err), true);
  }
};

window.editCredentials = (id) => {
  openModal(`
    <h3>${esc(t('credsTitle'))}</h3>
    <form id="cred-form">
      <label>${esc(t('username'))}</label>
      <input name="username" required dir="ltr" autocomplete="off" />
      <label>${esc(t('password'))}</label>
      <input name="password" required dir="ltr" autocomplete="new-password" />
      <div class="form-actions">
        <button type="submit" class="btn btn-primary">${esc(t('saveBtn'))}</button>
      </div>
    </form>`);
  $('#cred-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await api('/api/shops/' + id + '/credentials', {
        method: 'POST',
        body: { username: fd.get('username'), password: fd.get('password') }
      });
      closeModal();
      toast(t('credUpdatedToast'));
      renderShops();
    } catch (err) {
      toast(terr(err), true);
    }
  });
};

window.deleteShop = (id, name) => {
  askPassword(t('deleteShopConfirm', { name }), (pw) => {
    api('/api/shops/' + id + '/delete', { method: 'POST', body: { password: pw } })
      .then(() => { toast(t('shopDeletedToast')); renderShops(); })
      .catch((err) => toast(terr(err), true));
  });
};

async function renderNewShop() {
  $('#main').innerHTML = `
    <div class="card">
      <h2>${esc(t('newShopTitle'))}</h2>
      <form id="shop-form">
        <div class="form-grid">
          <div><label>${esc(t('shopName'))} *</label><input name="name" required placeholder="${esc(t('shopNamePh'))}" /></div>
          <div><label>${esc(t('shopPhone'))}</label><input name="phone" dir="ltr" placeholder="${esc(t('phonePh'))}" /></div>
          <div><label>${esc(t('shopAddress'))}</label><input name="address" placeholder="${esc(t('addressPh'))}" /></div>
          <div>
            <label>${esc(t('shopTypeLabel'))} *</label>
            <div style="display:flex;gap:14px;flex-wrap:wrap;margin:6px 0 2px">
              <label style="font-weight:600"><input type="radio" name="shopType" value="super" checked onchange="shopTypeChanged()" /> ${esc(t('typeSuper'))}</label>
              <label style="font-weight:600"><input type="radio" name="shopType" value="small" onchange="shopTypeChanged()" /> ${esc(t('typeSmall'))}</label>
            </div>
            <small id="type-note" style="color:var(--muted)"></small>
          </div>
          <div><label>${esc(t('categoryLabel'))}</label><select name="category" id="shop-category"></select></div>
          <div><label>${esc(t('loginUsername'))} *</label><input name="username" required dir="ltr" autocomplete="off" /></div>
          <div><label>${esc(t('loginPassword'))} *</label><input name="password" required dir="ltr" autocomplete="new-password" /></div>
        </div>
        <div class="form-actions">
          <button type="submit" class="btn btn-primary">${esc(t('createShopBtn'))}</button>
        </div>
      </form>
      <p style="margin-top:12px;color:var(--muted);font-size:13.5px">${esc(t('newShopHint'))}</p>
    </div>`;
  const COMMON_CATS = ['catTeaStall', 'catClothing', 'catBakery', 'catRestaurant', 'catPharmacy', 'catMobile', 'catCosmetic', 'catHardware'];
  window.shopTypeChanged = () => {
    const small = ($('#shop-form').querySelector('input[name="shopType"]:checked') || {}).value === 'small';
    $('#type-note').textContent = t(small ? 'typeSmallNote' : 'typeSuperNote');
    const sel = $('#shop-category');
    const cats = small ? ['catGrocery'].concat(COMMON_CATS) : ['catSupermarket'].concat(COMMON_CATS);
    sel.innerHTML = cats.map((c) => '<option value="' + c + '">' + esc(t(c)) + '</option>').join('');
  };
  shopTypeChanged();
  $('#shop-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const body = Object.fromEntries(fd.entries());
      body.type = fd.get('shopType');
      body.category = fd.get('category') || '';
      await api('/api/shops', { method: 'POST', body });
      toast(t('shopCreatedToast'));
      navigate('shops');
      shareShop(body.name, body.username, body.password);
    } catch (err) {
      toast(terr(err), true);
    }
  });
}

/* ---------------- দোকান: ড্যাশবোর্ড ---------------- */

let searchCache = null;

async function renderGlobalSearch() {
  const main = $('#main');
  main.innerHTML = '<div class="card"><h2>🔍 ' + esc(t('navSearch').replace(/^\S+\s/, '')) + '</h2><p>' + esc(t('loading')) + '</p></div>';
  const grab = async (path, key) => {
    try {
      const r = await api(path);
      return r[key] || [];
    } catch (e) {
      return [];
    }
  };
  const [products, customers, employees, vendors, sales] = await Promise.all([
    grab('/api/products', 'products'),
    grab('/api/customers', 'customers'),
    grab('/api/employees', 'employees'),
    grab('/api/vendors', 'vendors'),
    grab('/api/sales', 'sales')
  ]);
  searchCache = { products, customers, employees, vendors, sales };
  main.innerHTML = `
    <div class="card">
      <h2>🔍 ${esc(t('searchTitle'))}</h2>
      <input id="global-search" type="text" autocomplete="off" placeholder="${esc(t('searchPh'))}" />
      <p style="margin:8px 0 0;color:var(--muted);font-size:13.5px">${esc(t('searchHint'))}</p>
    </div>
    <div id="search-results"></div>`;
  const inp = $('#global-search');
  inp.focus();
  inp.addEventListener('input', () => runGlobalSearch(inp.value));
}

function searchGroup(title, rowsHtml, more) {
  if (!rowsHtml) return '';
  return `
    <div class="card">
      <h3>${title} <span class="badge badge-purple">${rowsHtml.length}</span></h3>
      ${rowsHtml.join('')}
      ${more > 0 ? '<p style="margin:8px 0 0;color:var(--muted);font-size:13px">+' + esc(t('searchMore', { n: fmt(more) })) + '</p>' : ''}
    </div>`;
}

function runGlobalSearch(q) {
  const box = $('#search-results');
  if (!box || !searchCache) return;
  const query = String(q || '').trim().toLowerCase();
  if (!query) {
    box.innerHTML = '';
    return;
  }
  const hit = (v) => String(v || '').toLowerCase().includes(query);
  const MAX = 12;

  const pAll = searchCache.products.filter((p) => hit(p.name) || hit(p.barcode));
  const pH = pAll.slice(0, MAX).map((p) => `
    <div class="att-row">
      <span><strong>${esc(p.name)}</strong>${p.barcode ? ' <small dir="ltr" style="color:var(--muted)">' + esc(p.barcode) + '</small>' : ''}<br />
        <small style="color:var(--muted)">${esc(t('searchStock'))}: ${fmt(p.stock || 0)} ${esc(p.unit || '')} · ${esc(t('thSellPrice'))}: ${taka(p.sellPrice)}</small></span>
      <span><button class="btn btn-sm btn-green" onclick="globalSearchAdd('${p.id}')">${esc(t('searchAddCart'))}</button></span>
    </div>`);

  const cAll = searchCache.customers.filter((c) => hit(c.name) || hit(c.phone) || hit(c.membership));
  const cH = cAll.slice(0, MAX).map((c) => `
    <div class="att-row">
      <span><strong>${esc(c.name)}</strong> <small dir="ltr" style="color:var(--muted)">${esc(c.phone || '')}</small><br />
        <small style="color:var(--muted)">${esc(t('rcptMembership'))}: ${esc(c.membership || '')} · ${esc(t('totalDue'))}: ${taka(c.due || 0)}</small></span>
      <span><button class="btn btn-sm btn-ghost" onclick="customerLedger('${c.id}', '${esc(c.name).replace(/'/g, "\\'")}')">${esc(t('searchLedger'))}</button></span>
    </div>`);

  const eAll = searchCache.employees.filter((e) => hit(e.name) || hit(e.phone) || hit(e.designation));
  const eH = eAll.slice(0, MAX).map((e) => `
    <div class="att-row">
      <span><strong>${esc(e.name)}</strong> <small style="color:var(--muted)">${esc(e.designation || '')}</small>${e.hasLogin ? ' <span class="badge badge-purple">🔑 ' + esc(e.username) + '</span>' : ''}<br />
        <small style="color:var(--muted)">${esc(t('employeeMonthSalaryLabel'))}: ${taka(e.monthlySalary)} · ${esc(t('thTotalPaid'))}: ${taka(e.totalPaid || 0)}</small></span>
      <span><button class="btn btn-sm btn-ghost" onclick="navigate('employees')">${esc(t('searchOpen'))}</button></span>
    </div>`);

  const vAll = searchCache.vendors.filter((v) => hit(v.name) || hit(v.phone));
  const vH = vAll.slice(0, MAX).map((v) => `
    <div class="att-row">
      <span><strong>${esc(v.name)}</strong> <small dir="ltr" style="color:var(--muted)">${esc(v.phone || '')}</small><br />
        <small style="color:var(--muted)">${esc(t('vendorDueLabel'))}: ${taka(v.due || 0)}</small></span>
      <span><button class="btn btn-sm btn-ghost" onclick="navigate('vendors')">${esc(t('searchOpen'))}</button></span>
    </div>`);

  const sAll = searchCache.sales.filter((x) => hit(x.receiptNo));
  const sH = sAll.slice(0, MAX).map((x) => `
    <div class="att-row">
      <span><strong dir="ltr">${esc(x.receiptNo || '')}</strong><br />
        <small style="color:var(--muted)">${esc(dfull(x.createdAt))} · ${esc(t('thTotal'))}: ${taka(x.total || 0)}</small></span>
      <span><button class="btn btn-sm btn-ghost" onclick="showSaleRecord('${x.id}')">${esc(t('searchView'))}</button></span>
    </div>`);

  let html = '';
  html += searchGroup('📦 ' + esc(t('searchProducts')), pH, pAll.length - Math.min(pAll.length, MAX));
  html += searchGroup('👤 ' + esc(t('searchCustomers')), cH, cAll.length - Math.min(cAll.length, MAX));
  html += searchGroup('🧑‍💼 ' + esc(t('searchEmployees')), eH, eAll.length - Math.min(eAll.length, MAX));
  html += searchGroup('🚚 ' + esc(t('searchVendors')), vH, vAll.length - Math.min(vAll.length, MAX));
  html += searchGroup('🧾 ' + esc(t('searchSales')), sH, sAll.length - Math.min(sAll.length, MAX));
  if (!html) html = '<div class="card"><p style="color:var(--muted)">' + esc(t('searchNoResults')) + '</p></div>';
  box.innerHTML = html;
}

window.globalSearchAdd = (productId) => {
  products = searchCache.products;
  window.addToCart(productId);
  navigate('pos');
};

async function renderDashboard() {
  const main = $('#main');
  main.innerHTML = '<div class="card"><h2>📊 ' + esc(t('navDashboard').replace(/^\S+\s/, '')) + '</h2><p>' + esc(t('loading')) + '</p></div>';
  try {
    const r = await api('/api/reports');
    main.innerHTML = `
      <div class="dash-date">📅 <span>${esc(t('todayLabel'))}:</span> <strong>${esc(dfull())}</strong>${(me.role === 'shop' || me.role === 'branch') ? `<span class="badge badge-green" style="margin-left:10px">${esc(t('liveBadge'))}</span>` : ''}</div>
      <div class="stats-grid">
        <div class="stat-card sc-orange">
          <div class="stat-icon">🛒</div>
          <div class="stat-label">${esc(t('todaySales'))}</div>
          <div class="stat-value">${taka(r.today.total)}</div>
          <div class="stat-sub">${fmt(r.today.count)}</div>
        </div>
        <div class="stat-card sc-green">
          <div class="stat-icon">💰</div>
          <div class="stat-label">${esc(t('todayProfit'))}</div>
          <div class="stat-value ${r.today.profit >= 0 ? 'good' : 'bad'}">${taka(r.today.profit)}</div>
        </div>
        <div class="stat-card sc-blue">
          <div class="stat-icon">💵</div>
          <div class="stat-label">${esc(t('todayCash'))}</div>
          <div class="stat-value">${taka(r.today.cash)}</div>
        </div>
        <div class="stat-card sc-purple">
          <div class="stat-icon">🧾</div>
          <div class="stat-label">${esc(t('todayDueSale'))}</div>
          <div class="stat-value">${taka(r.today.due)}</div>
        </div>
        <div class="stat-card sc-pink">
          <div class="stat-icon">📕</div>
          <div class="stat-label">${esc(t('totalDue'))}</div>
          <div class="stat-value bad">${taka(r.totalDue)}</div>
        </div>
        <div class="stat-card sc-blue">
          <div class="stat-icon">📅</div>
          <div class="stat-label">${esc(t('monthSales'))}</div>
          <div class="stat-value">${taka(r.month.total)}</div>
        </div>
        <div class="stat-card sc-green">
          <div class="stat-icon">📈</div>
          <div class="stat-label">${esc(t('monthProfit'))}</div>
          <div class="stat-value ${r.month.profit >= 0 ? 'good' : 'bad'}">${taka(r.month.profit)}</div>
        </div>
        <div class="stat-card sc-orange">
          <div class="stat-icon">📦</div>
          <div class="stat-label">${esc(t('stockValue'))}</div>
          <div class="stat-value">${taka(r.stockValue)}</div>
          <div class="stat-sub">${esc(t('countSummary', { p: fmt(r.productCount), c: fmt(r.customerCount) }))}</div>
        </div>
        <div class="stat-card sc-pink">
          <div class="stat-icon">💸</div>
          <div class="stat-label">${esc(t('dashExpense'))}</div>
          <div class="stat-value">${taka(r.todayExpense)}</div>
        </div>
        <div class="stat-card ${r.monthNet >= 0 ? 'sc-green' : 'sc-orange'}">
          <div class="stat-icon">📊</div>
          <div class="stat-label">${esc(t('dashNetProfit'))}</div>
          <div class="stat-value ${r.monthNet >= 0 ? 'good' : 'bad'}">${taka(r.monthNet)}</div>
        </div>
        <div class="stat-card sc-purple">
          <div class="stat-icon">💳</div>
          <div class="stat-label">${esc(t('todayEmiCollect'))}</div>
          <div class="stat-value">${taka(r.todayEmi)}</div>
        </div>
        <div class="stat-card sc-pink">
          <div class="stat-icon">📋</div>
          <div class="stat-label">${esc(t('emiOutstandingLabel'))}</div>
          <div class="stat-value bad">${taka(r.emiOutstanding)}</div>
        </div>
      </div>

      <div class="quick-actions">
        <button class="qa-tile qa-c-orange" onclick="navigate('pos')"><span class="qa-icon">🧾</span>${esc(t('qaNewSale'))}</button>
        <button class="qa-tile qa-c-purple" onclick="navigate('search')"><span class="qa-icon">🔍</span>${esc(t('searchTitle'))}</button>
        <button class="qa-tile qa-c-green" onclick="navigate('products')"><span class="qa-icon">📦</span>${esc(t('qaNewStock'))}</button>
        <button class="qa-tile qa-c-blue" onclick="navigate('customers')"><span class="qa-icon">👤</span>${esc(t('qaNewCustomer'))}</button>
        <button class="qa-tile qa-c-purple" onclick="navigate('sales')"><span class="qa-icon">📊</span>${esc(t('qaReports'))}</button>
        <button class="qa-tile qa-c-blue" onclick="scanReceiptQr()"><span class="qa-icon">📷</span>${esc(t('qaScanReceipt'))}</button>
      </div>

      <div class="card">
        <div class="section-row">
          <h3>${esc(t('autoBackupTitle'))}</h3>
          <button class="btn btn-ghost btn-sm" onclick="backupData()">${esc(t('backupBtn'))}</button>
        </div>
        <p style="margin:0 0 4px;color:var(--muted)">${esc(t('lastBackupLabel'))}
          <strong style="color:var(--green)">${r.lastBackup ? esc(dt(r.lastBackup.time)) : esc(t('noBackupYet'))}</strong></p>
        <p style="margin:0;color:var(--muted);font-size:13px">${esc(t('autoBackupInfo'))}</p>
      </div>

      <div class="card">
        <h3>${esc(t('lowStockTitle'))} <span class="badge ${r.lowStockCount > 0 ? 'badge-orange' : 'badge-green'}">${fmt(r.lowStockCount)}</span></h3>
        ${r.lowStock.length === 0
          ? '<p style="color:var(--muted)">' + esc(t('noLowStock')) + '</p>'
          : `<div class="table-wrap"><table><thead><tr><th>${esc(t('thName'))}</th><th class="ta-r">${esc(t('thStock'))}</th></tr></thead><tbody>
              ${r.lowStock.map((p) => `<tr><td>${esc(p.name)}</td><td class="ta-r"><span class="badge ${p.stock === 0 ? 'badge-red' : 'badge-orange'}">${p.stock === 0 ? esc(t('outOfStockBadge')) : fmt(p.stock)}</span></td></tr>`).join('')}
            </tbody></table></div>`}
      </div>

      ${(r.branchStats || []).length > 0
        ? `<div class="card">
            <h3>${esc(t('branchStatsTitle'))}</h3>
            <div class="table-wrap"><table>
              <thead><tr>
                <th>${esc(t('branchCol'))}</th>
                <th class="ta-r">${esc(t('sellerTodayCol'))}</th>
                <th class="ta-r">${esc(t('sellerMonthCol'))}</th>
                <th class="ta-r">${esc(t('sellerDueRaised'))}</th>
                <th class="ta-r">${esc(t('sellerDueCollected'))}</th>
              </tr></thead>
              <tbody>
                ${r.branchStats.map((b) => `
                  <tr>
                    <td><strong>${esc(b.id ? b.name : t('branchMainTag'))}</strong>${!b.active ? ` <span class="badge badge-red">${esc(t('sellerInactiveBadge'))}</span>` : ''}</td>
                    <td class="ta-r">${taka(b.todayTotal)} <small style="color:var(--muted)">(${fmt(b.todayCount)})</small></td>
                    <td class="ta-r"><strong>${taka(b.monthTotal)}</strong></td>
                    <td class="ta-r" style="color:${b.monthDue > 0 ? 'var(--red)' : 'var(--muted)'}">${taka(b.monthDue)}</td>
                    <td class="ta-r" style="color:var(--green)">${taka(b.monthCollected)}</td>
                  </tr>`).join('')}
              </tbody>
            </table></div>
          </div>`
        : ''}

      ${(r.sellerStats || []).length > 0
        ? `<div class="card">
            <h3>${esc(t('sellerStatsTitle'))}</h3>
            <div class="table-wrap"><table>
              <thead><tr>
                <th>${esc(t('thSeller'))}</th>
                <th class="ta-r">${esc(t('sellerTodayCol'))}</th>
                <th class="ta-r">${esc(t('sellerMonthCol'))}</th>
                <th class="ta-r">${esc(t('sellerDueRaised'))}</th>
                <th class="ta-r">${esc(t('sellerDueCollected'))}</th>
              </tr></thead>
              <tbody>
                ${r.sellerStats.map((s) => `
                  <tr>
                    <td><strong>${esc(s.name)}</strong>
                      ${s.code ? `<span class="badge badge-purple" dir="ltr">${esc(s.code)}</span>` : ''}
                      ${s.role === 'shop' ? `<small style="color:var(--muted)">${esc(t('sellerOwnerTag'))}</small>` : ''}
                      ${!s.active ? `<span class="badge badge-red">${esc(t('sellerInactiveBadge'))}</span>` : ''}
                    </td>
                    <td class="ta-r">${taka(s.todayTotal)} <small style="color:var(--muted)">(${fmt(s.todayCount)})</small></td>
                    <td class="ta-r"><strong>${taka(s.monthTotal)}</strong></td>
                    <td class="ta-r" style="color:${s.monthDue > 0 ? 'var(--red)' : 'var(--muted)'}">${taka(s.monthDue)}</td>
                    <td class="ta-r" style="color:var(--green)">${taka(s.monthCollected)}</td>
                  </tr>`).join('')}
              </tbody>
            </table></div>
          </div>`
        : ''}

      <div class="card">
        <h3>${esc(t('bestSellersTitle'))}</h3>
        ${r.bestSellers.length === 0
          ? '<p style="color:var(--muted)">' + esc(t('noSalesYet')) + '</p>'
          : `<div class="table-wrap"><table><thead><tr><th>${esc(t('thName'))}</th><th class="ta-r">${esc(t('thQty'))}</th><th class="ta-r">${esc(t('thAmount'))}</th></tr></thead><tbody>
              ${r.bestSellers.map((p) => `<tr><td>${esc(p.name)}</td><td class="ta-r">${fmt(p.qty)}</td><td class="ta-r">${taka(p.amount)}</td></tr>`).join('')}
            </tbody></table></div>`}
      </div>

      <div class="card">
        <h3>${esc(t('recentPaymentsTitle'))}</h3>
        ${r.recentPayments.length === 0
          ? '<p style="color:var(--muted)">' + esc(t('noPayments')) + '</p>'
          : `<div class="table-wrap"><table><thead><tr><th>${esc(t('thCustomer'))}</th><th class="ta-r">${esc(t('thAmount'))}</th><th class="ta-r">${esc(t('thTime'))}</th></tr></thead><tbody>
              ${r.recentPayments.map((p) => `<tr><td>${esc(p.customerName)}</td><td class="ta-r" style="color:var(--green)">${taka(p.amount)}</td><td class="ta-r nowrap">${dt(p.createdAt)}</td></tr>`).join('')}
            </tbody></table></div>`}
      </div>`;
  } catch (err) {
    toast(terr(err), true);
  }
}

/* ---------------- দোকান: POS বিক্রি ---------------- */

async function renderPOS(keepCart = false) {
  try {
    const [pRes, cRes] = await Promise.all([api('/api/products'), api('/api/customers')]);
    products = pRes.products;
    customers = cRes.customers;
  } catch (err) {
    toast(terr(err), true);
  }
  if (!keepCart) {
    cart = [];
    saleType = 'cash';
  }
  const isSmall = me.shop && me.shop.type === 'small';
  $('#main').innerHTML = `
    <div class="pos-grid">
      <div class="card">
        <h2>${esc(t('newSaleTitle'))}</h2>
        <div class="barcode-box">
          <input id="pos-barcode" placeholder="${esc(t('barcodePh'))}" dir="ltr" autocomplete="off" />
          <button class="btn btn-blue" id="scan-btn">${esc(t('scannerBtn'))}</button>
        </div>
        <label>${esc(t('findProductLabel'))}</label>
        <input id="pos-search" placeholder="${esc(t('searchPh'))}" autocomplete="off" style="margin-bottom:10px" />
        <div class="search-results" id="pos-results"></div>
      </div>
      <div class="card">
        <h3>${esc(t('cartTitle'))}</h3>
        <div id="cart-items"><p style="color:var(--muted)">${esc(t('cartEmpty'))}</p></div>
        <div class="cart-total"><span>${esc(t('totalLabel'))}</span><span id="cart-total">৳ ০</span></div>
        <label style="margin-top:10px">${esc(t('custSearchLabel'))}</label>
        <input id="cust-search" placeholder="${esc(t('custSearchPh'))}" autocomplete="off" />
        <div class="search-results" id="cust-results"></div>
        <div id="cust-new" class="hidden">
          <label>${esc(t('custNewTitle'))}</label>
          <input id="cust-new-name" placeholder="${esc(t('customerNamePh'))}" />
          <label style="margin-top:8px">${esc(t('customerPhoneLabel'))}</label>
          <input id="cust-new-phone" dir="ltr" placeholder="${esc(t('phonePh'))}" />
          <div class="form-actions"><button type="button" class="btn btn-blue btn-block" id="cust-new-btn">${esc(t('custNewBtn'))}</button></div>
        </div>
        <div id="cust-selected" class="hidden"></div>
        <div class="sale-type">
          <button type="button" id="type-cash" class="active-cash">${esc(t('cashSale'))}</button>
          <button type="button" id="type-due">${esc(t('dueSale'))}</button>
          ${isSmall ? '' : `<button type="button" id="type-emi">${esc(t('saleTypeEmi'))}</button>`}
        </div>
        <div id="method-fields" style="margin-top:10px">
          <label>${esc(t('payMethodLabel'))}</label>
          <select id="pay-method">
            <option value="cash">${esc(t('methodCash'))}</option>
            <option value="bkash">${esc(t('methodBkash'))}</option>
            <option value="nagad">${esc(t('methodNagad'))}</option>
            <option value="bank">${esc(t('methodBank'))}</option>
          </select>
        </div>
        <div id="emi-fields" class="hidden">
          <label>${esc(t('emiDownLabel'))}</label>
          <input id="emi-down" type="number" min="0" step="0.01" dir="ltr" placeholder="${esc(t('emiDownPh'))}" />
          <label style="margin-top:10px">${esc(t('emiMonthsLabel'))} *</label>
          <input id="emi-months" type="number" min="1" max="36" step="1" dir="ltr" placeholder="${esc(t('emiMonthsPh'))}" />
        </div>
        <div class="form-actions">
          <button class="btn btn-primary btn-block" id="submit-sale">${esc(t('finishSale'))}</button>
        </div>
      </div>
    </div>`;

  if (keepCart) {
    setSaleType(saleType);
    renderCart();
  }
  $('#pos-barcode').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      scanToCart(e.target.value.trim());
      e.target.value = '';
      e.target.focus();
    }
  });
  $('#scan-btn').addEventListener('click', () => openScanner());
  $('#pos-search').addEventListener('input', () => renderSearchResults());
  $('#cust-search').addEventListener('input', () => renderCustResults());
  $('#cust-new-btn').addEventListener('click', createAndPickCustomer);
  $('#type-cash').addEventListener('click', () => setSaleType('cash'));
  $('#type-due').addEventListener('click', () => setSaleType('due'));
  const emiBtn = $('#type-emi');
  if (emiBtn) emiBtn.addEventListener('click', () => setSaleType('emi'));
  $('#submit-sale').addEventListener('click', submitSale);
  renderSearchResults();
  renderCustResults();
  renderCustSelected();
  $('#pos-barcode').focus();
}

function setSaleType(type) {
  saleType = type;
  $('#type-cash').className = type === 'cash' ? 'active-cash' : '';
  $('#type-due').className = type === 'due' ? 'active-due' : '';
  const emiBtn = $('#type-emi');
  if (emiBtn) emiBtn.className = type === 'emi' ? 'active-emi' : '';
  $('#emi-fields').classList.toggle('hidden', type !== 'emi');
  const mf = $('#method-fields');
  if (mf) mf.classList.toggle('hidden', type !== 'cash' && type !== 'emi');
}

function renderCustResults() {
  const box = $('#cust-results');
  if (!box) return;
  const q = ($('#cust-search').value || '').trim().toLowerCase();
  const memQ = q.replace(/\s+/g, '');
  const list = q
    ? customers
        .filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            (c.phone || '').includes(q) ||
            (c.membership || '').replace(/\s+/g, '').includes(memQ)
        )
        .slice(0, 8)
    : [];
  const newBox = $('#cust-new');
  if (list.length === 0) {
    box.innerHTML = q
      ? '<p style="padding:8px;color:var(--muted)">' + esc(t('custNoMatch')) + '</p>'
      : '';
    if (newBox) {
      if (q.length >= 2) {
        newBox.classList.remove('hidden');
        const nameEl = $('#cust-new-name');
        if (nameEl && !nameEl.value && !/^[0-9+\-\s]+$/.test(q)) nameEl.value = ($('#cust-search').value || '').trim();
      } else {
        newBox.classList.add('hidden');
      }
    }
    return;
  }
  if (newBox) newBox.classList.add('hidden');
  box.innerHTML = list
    .map(
      (c) => `<div class="search-result-row" onclick="selectCustomer('${c.id}')">
        <div><strong>${esc(c.name)}</strong>${c.phone ? ` <small dir="ltr">${esc(c.phone)}</small>` : ''}</div>
        <div style="text-align:left">
          ${c.membership ? `<small dir="ltr" style="color:var(--muted)">${esc(c.membership)}</small>` : ''}
          ${c.due > 0 ? `<small style="color:var(--red)">${esc(t('dueLabel'))}: ${taka(c.due)}</small>` : ''}
        </div>
      </div>`
    )
    .join('');
}

window.selectCustomer = (id) => {
  const c = customers.find((x) => x.id === id);
  if (!c) return;
  selectedCustomer = c;
  $('#cust-search').value = '';
  renderCustResults();
  renderCustSelected();
};

async function createAndPickCustomer() {
  const name = ($('#cust-new-name').value || '').trim();
  if (!name) return toast(t('err.NEED_DUE_CUSTOMER'), true);
  try {
    const { customer } = await api('/api/customers', {
      method: 'POST',
      body: { name, phone: ($('#cust-new-phone').value || '').trim() }
    });
    customers.unshift(customer);
    selectedCustomer = customer;
    $('#cust-search').value = '';
    $('#cust-new-name').value = '';
    $('#cust-new-phone').value = '';
    $('#cust-new').classList.add('hidden');
    renderCustResults();
    renderCustSelected();
    toast(t('customerAddedMemToast', { mem: customer.membership || '' }));
  } catch (err) {
    toast(terr(err), true);
  }
}

window.clearCustomer = () => {
  selectedCustomer = null;
  renderCustSelected();
};

function renderCustSelected() {
  const box = $('#cust-selected');
  if (!box) return;
  if (!selectedCustomer) {
    box.classList.remove('hidden');
    box.innerHTML = '<p style="color:var(--muted);font-size:13px;padding:6px 0">' + esc(t('custNoneHint')) + '</p>';
    return;
  }
  const c = selectedCustomer;
  box.classList.remove('hidden');
  box.innerHTML = `<div class="cust-chip">
    <div>
      <strong>${esc(c.name)}</strong>
      ${c.phone ? `<span dir="ltr" style="color:var(--muted)">${esc(c.phone)}</span>` : ''}
      ${c.membership ? `<span dir="ltr" class="mem-mini">${esc(c.membership)}</span>` : ''}
      ${c.due > 0 ? `<span class="badge badge-red">${taka(c.due)}</span>` : ''}
    </div>
    <button type="button" class="cart-remove" onclick="clearCustomer()" title="✕">✕</button>
  </div>`;
}

async function scanToCart(code) {
  if (!code) return;
  try {
    const { products: found } = await api('/api/products?barcode=' + encodeURIComponent(code));
    if (found.length > 0) {
      if (!products.some((p) => p.id === found[0].id)) products.unshift(found[0]);
      addToCart(found[0].id);
      beep();
    } else {
      toast(t('barcodeNotFound'), true);
    }
  } catch (err) {
    toast(terr(err), true);
  }
}

function renderSearchResults() {
  const q = ($('#pos-search').value || '').trim().toLowerCase();
  const box = $('#pos-results');
  const list = products
    .filter((p) => !q || p.name.toLowerCase().includes(q) || (p.barcode || '').includes(q))
    .slice(0, 30);
  if (list.length === 0) {
    box.innerHTML = '<p style="padding:12px;color:var(--muted)">' + esc(t('noProductsFound')) + '</p>';
    return;
  }
  box.innerHTML = list
    .map((p) => {
      const unitName = p.unit || t('unitBase');
      const packSize = p.packSize > 1 ? p.packSize : 1;
      return `<div class="search-result-row" onclick="addToCart('${p.id}')">
        <div><strong>${esc(p.name)}</strong>${p.barcode ? ` <small dir="ltr" style="color:var(--muted)">${esc(p.barcode)}</small>` : ''}
          ${packSize > 1 ? `<small style="color:var(--orange-dark)">${esc(t('packPriceHint', { price: taka(p.sellPrice * packSize) }))}</small>` : ''}
        </div>
        <div style="text-align:left">
          <div><strong>${taka(p.sellPrice)}</strong> <small>/ ${esc(unitName)}</small></div>
          <small style="color:${p.stock > 5 ? 'var(--muted)' : 'var(--red)'}">${esc(t('stockLabel'))} ${fmt(p.stock)} ${esc(unitName)}${packSize > 1 ? ' · ' + esc(t('stockApprox', { packs: fmt(Math.floor(p.stock / packSize)) })) : ''}</small>
        </div>
      </div>`;
    })
    .join('');
}

window.addToCart = (productId) => {
  const p = products.find((x) => x.id === productId);
  if (!p) return;
  const existing = cart.find((c) => c.productId === productId);
  if (existing) existing.baseQty += 1;
  else
    cart.push({
      productId,
      name: p.name,
      price: p.sellPrice,
      baseQty: 1,
      unitMode: 'base',
      packSize: p.packSize > 1 ? p.packSize : 1,
      unitName: p.unit || t('unitBase'),
      warrantyMonths: p.warrantyMonths > 0 ? p.warrantyMonths : 0,
      imei: ''
    });
  renderCart();
};

window.cartImei = (productId, value) => {
  const item = cart.find((c) => c.productId === productId);
  if (item) item.imei = String(value || '').trim();
};

window.cartQty = (productId, value) => {
  const item = cart.find((c) => c.productId === productId);
  if (!item) return;
  const factor = item.unitMode === 'pack' ? item.packSize : 1;
  item.baseQty = Math.max(0, Number(value) || 0) * factor;
  if (item.baseQty === 0) cart = cart.filter((c) => c.productId !== productId);
  renderCart();
};

window.cartUnit = (productId, mode) => {
  const item = cart.find((c) => c.productId === productId);
  if (!item) return;
  item.unitMode = mode === 'pack' && item.packSize > 1 ? 'pack' : 'base';
  renderCart();
};

window.cartRemove = (productId) => {
  cart = cart.filter((c) => c.productId !== productId);
  renderCart();
};

function renderCart() {
  const box = $('#cart-items');
  if (cart.length === 0) {
    box.innerHTML = '<p style="color:var(--muted)">' + esc(t('cartEmpty')) + '</p>';
  } else {
    box.innerHTML = cart
      .map((c) => {
        const inPack = c.unitMode === 'pack';
        const dispQty = inPack ? c.baseQty / c.packSize : c.baseQty;
        const unitDisp = inPack ? t('unitPack', { n: fmt(c.packSize) }) : c.unitName;
        return `<div class="cart-item">
          <div class="cart-item-name">
            <strong>${esc(c.name)}</strong>
            <small>${taka(c.price)} / ${esc(c.unitName)} × ${fmt(dispQty)} ${esc(unitDisp)} = <strong>${taka(c.price * c.baseQty)}</strong></small>
          </div>
          ${c.packSize > 1
            ? `<select class="cart-unit" onchange="cartUnit('${c.productId}', this.value)">
                <option value="base" ${!inPack ? 'selected' : ''}>${esc(c.unitName)}</option>
                <option value="pack" ${inPack ? 'selected' : ''}>${esc(t('unitPack', { n: fmt(c.packSize) }))}</option>
              </select>`
            : ''}
          <input type="number" min="0" step="any" value="${dispQty}" onchange="cartQty('${c.productId}', this.value)" dir="ltr" />
          <button class="cart-remove" onclick="cartRemove('${c.productId}')" title="✕">✕</button>
          ${c.warrantyMonths > 0
            ? `<input class="cart-imei" placeholder="${esc(t('imeiPh'))}" value="${esc(c.imei || '')}" onchange="cartImei('${c.productId}', this.value)" dir="ltr" />`
            : ''}
        </div>`;
      })
      .join('');
  }
  const total = cart.reduce((a, c) => a + c.price * c.baseQty, 0);
  $('#cart-total').textContent = taka(total);
}

async function submitSale() {
  if (cart.length === 0) return toast(t('err.NO_ITEMS'), true);
  const body = {
    items: cart.map((c) => {
      const it = { productId: c.productId, qty: c.baseQty };
      if (c.imei) it.imei = c.imei;
      return it;
    }),
    type: saleType
  };
  if (selectedCustomer) {
    body.customerId = selectedCustomer.id;
    body.customerName = selectedCustomer.name;
    body.customerPhone = selectedCustomer.phone || '';
  }
  if (saleType === 'cash' || saleType === 'emi') {
    const mEl = $('#pay-method');
    body.paymentMethod = mEl && ['bkash', 'nagad', 'bank'].includes(mEl.value) ? mEl.value : 'cash';
  }
  if ((saleType === 'due' || saleType === 'emi') && !body.customerId && !body.customerName) {
    return toast(t('err.NEED_DUE_CUSTOMER'), true);
  }
  if (saleType === 'emi') {
    body.down = Number($('#emi-down').value) || 0;
    body.months = Math.floor(Number($('#emi-months').value) || 0);
    if (body.months < 1 || body.months > 36) return toast(t('err.BAD_MONTHS'), true);
  }
  try {
    const { sale, emi } = await api('/api/sales', { method: 'POST', body });
    cart = [];
    selectedCustomer = null;
    toast(
      sale.type === 'emi'
        ? t('saleDoneEmi', {
            total: taka(sale.total),
            per: taka(emi ? emi.perInstall : 0),
            due: taka(emi ? emi.remaining : 0)
          })
        : t(sale.type === 'due' ? 'saleDoneDue' : 'saleDoneCash', {
            total: taka(sale.total),
            name: sale.customerName || ''
          })
    );
    renderPOS();
    if (window.printReceipt) window.printReceipt(sale);
  } catch (err) {
    toast(terr(err), true);
  }
}

/* ---------------- দোকান: প্রোডাক্ট/স্টক ---------------- */

/* কমন পণ্যের ড্রপডাউন (দোকানের ধরন অনুযায়ী) — সাজেশন + ফ্রি টাইপিং */
let catSel = 'general';
let catSelInit = false;
const SHOP_CAT_TO_CATALOG = { catGrocery: 'grocery', catTeaStall: 'tea', catMobile: 'mobile', catClothing: 'cloth', catPharmacy: 'pharmacy' };

function catalogItemsFor(cat) {
  const c = window.NEXORA_CATALOG || {};
  return c[cat] || c.general || [];
}

function catalogCatOptions() {
  return ['general', 'tea', 'grocery', 'mobile', 'cloth', 'pharmacy']
    .map((k) => `<option value="${k}"${k === catSel ? ' selected' : ''}>${esc(t('cat' + k[0].toUpperCase() + k.slice(1)))}</option>`)
    .join('');
}

function fillCatalogDatalist() {
  let dl = document.getElementById('product-catalog');
  if (!dl) {
    dl = document.createElement('datalist');
    dl.id = 'product-catalog';
    document.body.appendChild(dl);
  }
  dl.innerHTML = catalogItemsFor(catSel).map((n) => `<option value="${esc(n)}"></option>`).join('');
}

window.updatePharmaDatalist = (company) => {
  if (!me || !me.shop || me.shop.category !== 'catPharmacy') return;
  const dl = document.getElementById('product-catalog');
  if (dl) {
    const list = (company && window.NEXORA_PHARMA_MEDICINES && window.NEXORA_PHARMA_MEDICINES[company]) || [];
    const items = list.length ? list : catalogItemsFor(catSel);
    dl.innerHTML = items.map((n) => `<option value="${esc(n)}"></option>`).join('');
  }
  const wrap = document.getElementById('pharma-med-wrap');
  const medSel = document.getElementById('pharma-med-list');
  if (!wrap || !medSel) return;
  const mlist = (company && window.NEXORA_PHARMA_MEDICINES && window.NEXORA_PHARMA_MEDICINES[company]) || [];
  if (!mlist.length) {
    wrap.style.display = 'none';
    medSel.innerHTML = `<option value="">${esc(t('pharmaMedPick'))}</option>`;
    return;
  }
  medSel.innerHTML = `<option value="">${esc(t('pharmaMedPick'))}</option>` +
    mlist.map((n) => `<option value="${esc(n)}">${esc(n)}</option>`).join('');
  wrap.style.display = '';
};

window.pickPharmaMed = (name) => {
  if (!name) return;
  const inp = document.querySelector('#product-form input[name="name"]');
  if (!inp) return;
  inp.value = name;
  inp.dispatchEvent(new Event('input', { bubbles: true }));
};

window.pharmaAutoCompany = (val) => {
  if (!me || !me.shop || me.shop.category !== 'catPharmacy' || !val || val.trim().length < 2) return;
  const sel = document.getElementById('product-company');
  if (!sel || sel.value) return;
  const v = val.trim().toLowerCase();
  const M = window.NEXORA_PHARMA_MEDICINES || {};
  const keys = Object.keys(M);
  for (const c of keys) {
    if (M[c].some((n) => n.toLowerCase() === v)) { sel.value = c; return; }
  }
  for (const c of keys) {
    const hit = M[c].find((n) => n.toLowerCase().startsWith(v));
    if (hit) { sel.value = c; return; }
  }
};

window.updateCatalogDatalist = (val) => {
  catSel = val || 'general';
  fillCatalogDatalist();
};

async function renderProducts() {
  if (!catSelInit && me && me.shop && SHOP_CAT_TO_CATALOG[me.shop.category]) {
    catSel = SHOP_CAT_TO_CATALOG[me.shop.category];
    catSelInit = true;
  }
  const main = $('#main');
  main.innerHTML = '<div class="card"><h2>📦 ' + esc(t('navProducts').replace(/^\S+\s/, '')) + '</h2><p>' + esc(t('loading')) + '</p></div>';
  try {
    const { products: list } = await api('/api/products');
    products = list;
    let vendorList = [];
    try {
      const vr = await api('/api/vendors');
      vendorList = vr.vendors || [];
    } catch (e2) {
      vendorList = [];
    }
    main.innerHTML = `
      <div class="card">
        <h2>${esc(t('addProductTitle'))}</h2>
        <form id="product-form">
          <div class="form-grid">
            <div><label>${esc(t('productName'))} *</label><input name="name" required list="product-catalog" oninput="pharmaAutoCompany(this.value)" placeholder="${esc(t('productNamePh'))}" /></div>
            <div><label>${esc(t('prodCatLabel'))}</label><select name="category" id="product-catalog-cat" onchange="updateCatalogDatalist(this.value)">${catalogCatOptions()}</select></div>
            <div><label>${esc(t('productSizeLabel'))}</label><input name="size" placeholder="${esc(t('productSizePh'))}" /></div>
            <div style="display: grid; grid-template-columns: 1fr auto; gap: 8px; align-items: end;">
              <div><label>${esc(t('barcodeLabel'))}</label><input name="barcode" id="new-barcode" dir="ltr" autocomplete="off" /></div>
              <button type="button" class="btn btn-blue btn-sm" id="scan-new-btn" style="height:42px">${esc(t('scanBtnSmall'))}</button>
            </div>
            <div><label>${esc(t('unitLabel'))}</label><input name="unit" id="new-unit" placeholder="${esc(t('unitPh'))}" /></div>
            <div><label id="packsize-label">${esc(t('packSizeLabel', { unit: t('unitBase') }))}</label><input name="packSize" id="new-packsize" type="number" min="1" step="1" dir="ltr" placeholder="${esc(t('packSizePh'))}" /><small style="color:var(--muted);font-size:12px">${esc(t('packSizeHint'))}</small></div>
            <div><label id="buy-price-label">${esc(t('buyPrice', { unit: t('unitBase') }))}</label><input name="buyPrice" type="number" min="0" step="0.01" dir="ltr" /></div>
            <div><label id="sell-price-label">${esc(t('sellPrice', { unit: t('unitBase') }))} *</label><input name="sellPrice" type="number" min="0" step="0.01" required dir="ltr" /></div>
            <div><label id="stock-label">${esc(t('stockQty'))}</label><input name="stock" type="number" min="0" step="1" dir="ltr" /></div>
            <div><label>${esc(t('lowStockThreshold'))}</label><input name="lowStock" type="number" min="0" step="1" dir="ltr" placeholder="${esc(t('lowStockThresholdPh'))}" /></div>
            <div><label>${esc(t('warrantyLabel'))}</label><input name="warrantyMonths" type="number" min="0" step="1" dir="ltr" placeholder="${esc(t('warrantyPh'))}" /></div>
            <div><label>${esc(t('thVendor'))}</label><select name="vendorId"><option value="">${esc(t('vendorNoneOption'))}</option>${vendorList.map((v) => `<option value="${v.id}">${esc(v.name)}</option>`).join('')}</select></div>
            ${(me.shop && me.shop.category === 'catPharmacy') ? `<div><label>${esc(t('pharmaCompanyLabel'))}</label><select name="company" id="product-company" onchange="updatePharmaDatalist(this.value)"><option value="">${esc(t('pharmaCompanyNone'))}</option>${(window.NEXORA_PHARMA_COMPANIES || []).map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('')}</select></div><div id="pharma-med-wrap" style="display:none"><label>${esc(t('pharmaMedListLabel'))}</label><select id="pharma-med-list" onchange="pickPharmaMed(this.value)"><option value="">${esc(t('pharmaMedPick'))}</option></select></div>` : ''}
          </div>
          <div class="form-actions"><button type="submit" class="btn btn-primary">${esc(t('addProductBtn'))}</button></div>
        </form>
      </div>
      <div class="card">
        <div class="section-row">
          <h2>${esc(t('productListCount', { n: fmt(list.length) }))}</h2>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <button type="button" class="btn btn-sm btn-primary" onclick="openBarcodePick()">🏷️ ${esc(t('barcodePrintTitle'))}</button>
            <input id="product-filter" placeholder="${esc(t('searchSmall'))}" style="max-width:220px" />
          </div>
        </div>
        <div id="product-table"></div>
      </div>`;

    fillCatalogDatalist();
    const updateUnitLabels = () => {
      const unit = ($('#new-unit').value || '').trim() || t('unitBase');
      const ps = Number($('#new-packsize').value) || 1;
      $('#buy-price-label').textContent = t('buyPrice', { unit });
      $('#sell-price-label').textContent = t('sellPrice', { unit });
      $('#packsize-label').textContent = t('packSizeLabel', { unit });
      $('#stock-label').textContent = ps > 1 ? t('stockPacksLabel') : t('stockQty');
    };
    $('#new-unit').addEventListener('input', updateUnitLabels);
    $('#new-packsize').addEventListener('input', updateUnitLabels);

    $('#product-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const body = Object.fromEntries(new FormData(e.target).entries());
      const packSize = Number(body.packSize) || 1;
      if (packSize > 1 && body.stock) {
        body.stock = (Number(body.stock) || 0) * packSize;
      }
      const pBuy = Number(body.buyPrice) || 0;
      const pSell = Number(body.sellPrice) || 0;
      if (pBuy > 0 && pSell > 0 && pSell < pBuy) {
        toast(t('err.SELL_LT_BUY'), true);
        return;
      }
      if (pBuy > 0 && pSell > 0 && pSell === pBuy) {
        toast(t('sellEqBuyWarn'), true);
      }
      try {
        await api('/api/products', { method: 'POST', body });
        toast(t('productAddedToast'));
        renderProducts();
      } catch (err) {
        toast(terr(err), true);
      }
    });
    $('#scan-new-btn').addEventListener('click', () => {
      openScanner((code) => { $('#new-barcode').value = code; });
    });
    $('#product-filter').addEventListener('input', () => renderProductTable());
    renderProductTable();
  } catch (err) {
    toast(terr(err), true);
  }
}

function renderProductTable() {
  const q = ($('#product-filter').value || '').trim().toLowerCase();
  const list = products.filter(
    (p) => !q || p.name.toLowerCase().includes(q) || (p.barcode || '').includes(q)
  );
  $('#product-table').innerHTML = list.length === 0
    ? '<p style="color:var(--muted)">' + esc(t('noProducts')) + '</p>'
    : `<div class="table-wrap"><table>
        <thead><tr><th>${esc(t('thName'))}</th><th>${esc(t('thBarcode'))}</th><th class="ta-r">${esc(t('thBuyPrice'))}</th><th class="ta-r">${esc(t('thSellPrice'))}</th><th class="ta-r">${esc(t('thStock'))}</th><th>${esc(t('thActions'))}</th></tr></thead>
        <tbody>
          ${list.map((p) => `
            <tr>
              <td><strong>${esc(p.name)}</strong>${p.category ? ` <span class="badge badge-purple">${esc(t('cat' + p.category[0].toUpperCase() + p.category.slice(1)) || p.category)}</span>` : ''}${p.size ? ` <small style="color:var(--muted)">📏 ${esc(p.size)}</small>` : ''}${p.packSize > 1 ? ` <small style="color:var(--muted)">🧶 1 × ${fmt(p.packSize)}</small>` : ''}${p.warrantyMonths > 0 ? `<br /><small style="color:#6d28d9">🛡️ ${esc(t('warrantyBadge', { n: fmt(p.warrantyMonths) }))}</small>` : ''}${p.vendorName ? `<br /><small style="color:var(--muted)">🚚 ${esc(p.vendorName)}</small>` : ''}${p.company ? `<br /><small style="color:var(--muted)">💊 ${esc(p.company)}</small>` : ''}</td>
              <td dir="ltr">${esc(p.barcode || '—')}</td>
              <td class="ta-r">${taka(p.buyPrice)}</td>
              <td class="ta-r">${taka(p.sellPrice)}</td>
              <td class="ta-r"><span class="badge ${p.stock === 0 ? 'badge-red' : p.stock <= (p.lowStock || 5) ? 'badge-orange' : 'badge-green'}">${p.stock === 0 ? esc(t('outOfStockBadge')) : fmt(p.stock)}</span></td>
              <td>
                <button class="btn btn-sm btn-blue" onclick="addStock('${p.id}', ${p.stock})">${esc(t('addStockBtn'))}</button>
                <button class="btn btn-sm btn-ghost" onclick="printBarcode('${p.id}')">${esc(t('barcodePrintBtn'))}</button>
                <button class="btn btn-sm btn-danger" onclick="deleteProduct('${p.id}')">${esc(t('btnDelete'))}</button>
              </td>
            </tr>`).join('')}
        </tbody>
      </table></div>`;
}

window.addStock = (id, current) => {
  const p = products.find((x) => x.id === id);
  const unitName = p.unit || t('unitBase');
  const packSize = p.packSize > 1 ? p.packSize : 1;
  const hasPack = packSize > 1;
  openModal(`
    <h3>${esc(t('stockModalTitle', { name: p.name }))}</h3>
    <p style="margin:8px 0 0;color:var(--muted)">${esc(t('currentStockLabel', { n: fmt(current) }))}${hasPack ? ' · ' + esc(t('stockApprox', { packs: fmt(Math.floor(current / packSize)) })) : ''}</p>
    <form id="stock-form" style="margin-top:10px">
      ${hasPack ? `<label>${esc(t('unitLabel'))}</label>
      <select name="unitMode">
        <option value="base">${esc(unitName)}</option>
        <option value="pack">${esc(t('unitPack', { n: fmt(packSize) }))}</option>
      </select>` : ''}
      <label style="margin-top:8px">${esc(t('stockEnterLabel'))}</label>
      <input name="qty" type="number" min="1" step="1" required dir="ltr" />
      <div class="form-actions"><button class="btn btn-primary" type="submit">${esc(t('addToStockBtn'))}</button></div>
    </form>`);
  $('#stock-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const qty = Number(fd.get('qty')) || 0;
    const mode = fd.get('unitMode') || 'base';
    const added = qty * (mode === 'pack' ? packSize : 1);
    try {
      await api('/api/products/' + id, { method: 'POST', body: { stock: current + added } });
      closeModal();
      toast(t('stockUpdatedToast'));
      renderProducts();
    } catch (err) {
      toast(terr(err), true);
    }
  });
};

window.deleteProduct = (id) => {
  askPassword(t('deleteProductConfirm'), (pw) => {
    api('/api/products/' + id + '/delete', { method: 'POST', body: { password: pw } })
      .then(() => { toast(t('deletedToast')); renderProducts(); })
      .catch((err) => toast(terr(err), true));
  });
};

/* ---------------- বারকোড প্রিন্ট ---------------- */

function printBarcodeSheet(p, code, copies) {
  const shopName = me && me.shop && me.shop.name ? me.shop.name : 'Nexora SME';
  const svg = window.nexoraCode128Svg(code, { height: 40, module: 1.5 });
  const unit = p.unit || t('unitBase');
  const labelHtml =
    '<div class="bl">' +
    '<div class="bl-shop">' + esc(shopName) + '</div>' +
    '<div class="bl-name">' + esc(p.name) + '</div>' +
    '<div class="bl-price">' + taka(p.sellPrice) + ' / ' + esc(unit) + '</div>' +
    '<div class="bl-code">' + svg + '</div>' +
    '</div>';
  const html = `<!doctype html><html><head><meta charset="utf-8" /><title>${esc(p.name)} — ${esc(code)}</title><style>
    @page { margin: 6mm; }
    body { margin: 0; font-family: 'Hind Siliguri', 'Poppins', sans-serif; }
    .labels { display: flex; flex-wrap: wrap; gap: 4mm; }
    .bl { width: 46mm; border: 1px dashed #999; padding: 2mm 2mm 0; text-align: center; box-sizing: border-box; page-break-inside: avoid; }
    .bl-shop { font-size: 9px; color: #444; }
    .bl-name { font-size: 11px; font-weight: 700; }
    .bl-price { font-size: 12px; font-weight: 700; color: #b45309; }
    .bl-code { margin-top: 1mm; }
    .bl-code svg { max-width: 100%; height: auto; }
  </style></head><body><div class="labels">${labelHtml.repeat(copies)}</div></body></html>`;
  const iframe = document.createElement('iframe');
  iframe.setAttribute('title', 'barcode-print');
  iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;opacity:0;border:0;';
  document.body.appendChild(iframe);
  const doc = iframe.contentWindow.document;
  doc.open();
  doc.write(html);
  doc.close();
  setTimeout(() => {
    try {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
    } catch (err) {
      toast(terr(err), true);
    }
    setTimeout(() => iframe.remove(), 10000);
  }, 400);
}

/* দোকানের নাম থেকে নিজস্ব অক্ষর (BEL / BE / BG) — বারকোডে CODE-128 শুধু ল্যাটিন A-Z নেয় */
const BN_INITIAL_MAP = {
  '\u0985': 'A', '\u0986': 'A', '\u0987': 'I', '\u0988': 'I', '\u0989': 'U', '\u098a': 'U', '\u098b': 'R', '\u098f': 'E', '\u0990': 'A', '\u0993': 'O', '\u0994': 'O',
  '\u0995': 'K', '\u0996': 'K', '\u0997': 'G', '\u0998': 'G', '\u0999': 'N', '\u099a': 'C', '\u099b': 'C', '\u099c': 'J', '\u099d': 'J', '\u099e': 'N',
  '\u099f': 'T', '\u09a0': 'T', '\u09a1': 'D', '\u09a2': 'D', '\u09a3': 'N', '\u09a4': 'T', '\u09a5': 'T', '\u09a6': 'D', '\u09a7': 'D', '\u09a8': 'N',
  '\u09aa': 'P', '\u09ab': 'F', '\u09ac': 'B', '\u09ae': 'M', '\u09af': 'J', '\u09b0': 'R', '\u09b2': 'L', '\u09b6': 'S', '\u09b7': 'S', '\u09b8': 'S', '\u09b9': 'H',
  '\u09dc': 'R', '\u09dd': 'R', '\u09de': 'Y', '\u09df': 'J'
};

function shopInitials(name) {
  if (!name) return 'NX';
  let out = '';
  for (const word of String(name).trim().split(/\s+/)) {
    if (out.length >= 3) break;
    let ch = '';
    for (const c of word) {
      const cp = c.codePointAt(0);
      if ((cp >= 0x0985 && cp <= 0x09b9) || (cp >= 0x09dc && cp <= 0x09df)) { ch = BN_INITIAL_MAP[c] || ''; break; }
      if ((c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z')) { ch = c.toUpperCase(); break; }
    }
    if (ch) out += ch;
  }
  return out || 'NX';
}

window.printBarcode = async (id) => {
  const p = products.find((x) => x.id === id);
  if (!p) return;
  let code = (p.barcode || '').trim();
  if (!code) {
    code = shopInitials(me && me.shop ? me.shop.name : '') + String(Date.now()).slice(-9) + String(Math.floor(Math.random() * 90) + 10);
    try {
      const r = await api('/api/products/' + id, { method: 'POST', body: { barcode: code } });
      if (r.product && r.product.barcode) code = r.product.barcode;
      p.barcode = code;
      toast(t('barcodeAutoSavedToast'));
      renderProductTable();
    } catch (err) {
      toast(terr(err), true);
      return;
    }
  }
  const preview = window.nexoraCode128Svg(code, { height: 52, module: 2 });
  openModal(`
    <h3>${esc(t('barcodePrintTitle'))}</h3>
    <p style="margin:6px 0 2px"><strong>${esc(p.name)}</strong></p>
    <p style="margin:0 0 8px;color:var(--muted)">${esc(t('buyPrice', { unit: t('unitBase') }))}: <strong>${taka(p.sellPrice)}</strong></p>
    <div style="text-align:center;background:#fff;border:1px dashed var(--border);border-radius:10px;padding:10px">${preview}</div>
    <label>${esc(t('barcodeCopiesLabel'))}</label>
    <input id="barcode-copies" type="number" min="1" max="24" step="1" value="1" dir="ltr" />
    <div class="form-actions">
      <button class="btn btn-primary" id="barcode-print-btn">${esc(t('browserPrintBtn'))}</button>
    </div>`);
  $('#barcode-print-btn').addEventListener('click', () => {
    const n = Math.min(24, Math.max(1, Math.floor(Number($('#barcode-copies').value) || 1)));
    closeModal();
    printBarcodeSheet(p, code, n);
  });
};

/* ---------------- দোকান: কাস্টমার ও বাকি ---------------- */

async function renderCustomers() {
  const main = $('#main');
  main.innerHTML = '<div class="card"><h2>👥 ' + esc(t('navCustomers').replace(/^\S+\s/, '')) + '</h2><p>' + esc(t('loading')) + '</p></div>';
  try {
    const { customers: list } = await api('/api/customers');
    customers = list;
    main.innerHTML = `
      <div class="card">
        <h2>${esc(t('newCustomerTitle'))}</h2>
        <form id="customer-form">
          <div class="form-grid">
            <div><label>${esc(t('thName'))} *</label><input name="name" required /></div>
            <div><label>${esc(t('numberLabel'))}</label><input name="phone" dir="ltr" placeholder="${esc(t('phonePh'))}" /></div>
            <div><label>${esc(t('shopAddress'))}</label><input name="address" /></div>
          </div>
          <div class="form-actions"><button class="btn btn-primary" type="submit">${esc(t('addToStockBtn'))}</button></div>
        </form>
      </div>
      <div class="card">
        <div class="section-row">
          <h2>${esc(t('customerListCount', { n: fmt(list.length) }))}</h2>
          <input id="customer-filter" placeholder="${esc(t('customerSearchPh'))}" style="max-width:240px" />
        </div>
        <div id="customer-table"></div>
      </div>`;

    $('#customer-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const { customer } = await api('/api/customers', {
          method: 'POST',
          body: Object.fromEntries(new FormData(e.target).entries())
        });
        toast(t('customerAddedMemToast', { mem: customer.membership || '' }));
        renderCustomers();
      } catch (err) {
        toast(terr(err), true);
      }
    });
    $('#customer-filter').addEventListener('input', () => renderCustomerTable());
    renderCustomerTable();
  } catch (err) {
    toast(terr(err), true);
  }
}

function renderCustomerTable() {
  const q = ($('#customer-filter').value || '').trim().toLowerCase();
  const memQ = q.replace(/\s+/g, '');
  const list = customers.filter(
    (c) =>
      !q ||
      c.name.toLowerCase().includes(q) ||
      (c.phone || '').includes(q) ||
      (c.membership || '').replace(/\s+/g, '').includes(memQ)
  );
  $('#customer-table').innerHTML = list.length === 0
    ? '<p style="color:var(--muted)">' + esc(t('noCustomers')) + '</p>'
    : `<div class="table-wrap"><table>
        <thead><tr><th>${esc(t('thName'))}</th><th>${esc(t('memNoLabel'))}</th><th>${esc(t('numberLabel'))}</th><th>${esc(t('shopAddress'))}</th><th class="ta-r">${esc(t('dueLabel'))}</th><th>${esc(t('thActions'))}</th></tr></thead>
        <tbody>
          ${list.map((c) => `
            <tr>
              <td><strong>${esc(c.name)}</strong></td>
              <td dir="ltr">${c.membership
                ? `<a href="#" class="mem-link" onclick="customerLedger('${c.id}', '${esc(c.name).replace(/'/g, "\\'")}');return false">${esc(c.membership)}</a>`
                : '—'}</td>
              <td dir="ltr">${esc(c.phone || '—')}</td>
              <td>${esc(c.address || '—')}</td>
              <td>${c.due > 0
                ? `<span class="badge badge-red">${taka(c.due)}</span>`
                : c.due < 0
                  ? `<span class="badge badge-blue">${esc(t('advanceBadge', { n: taka(-c.due) }))}</span>`
                  : '<span class="badge badge-green">' + esc(t('clearBadge')) + '</span>'}</td>
              <td>
                <button class="btn btn-sm btn-green" onclick="payDue('${c.id}', '${esc(c.name).replace(/'/g, "\\'")}', ${c.due})">${esc(t('payDueBtn'))}</button>
                <button class="btn btn-sm btn-ghost" onclick="customerLedger('${c.id}', '${esc(c.name).replace(/'/g, "\\'")}')">${esc(t('ledgerBtn'))}</button>
              </td>
            </tr>`).join('')}
        </tbody>
      </table></div>`;
}

window.customerLedger = async (id, name) => {
  openModal(`<h3>${esc(t('ledgerTitle', { name }))}</h3><p style="color:var(--muted)">${esc(t('loading'))}</p>`);
  try {
    const { customer, entries, devices = [] } = await api('/api/customers/' + id + '/ledger');
    openModal(`
      <h3>${esc(t('ledgerTitle', { name: customer.name }))}</h3>
      <p style="margin:6px 0 12px;color:var(--muted)">${esc(t('currentDueLabel'))}: <strong>${taka(customer.due)}</strong></p>
      ${entries.length === 0
        ? '<p style="color:var(--muted)">' + esc(t('noLedger')) + '</p>'
        : `<div class="table-wrap"><table>
            <thead><tr><th>${esc(t('thDate'))}</th><th>${esc(t('thType'))}</th><th class="ta-r">${esc(t('thAmount'))}</th></tr></thead>
            <tbody>
              ${entries.map((e) => `
                <tr>
                  <td class="nowrap">${dt(e.createdAt)}</td>
                  <td>${e.type === 'due'
                    ? '<span class="badge badge-orange">' + esc(t('ledgerDue')) + '</span>'
                    : '<span class="badge badge-green">' + esc(t('ledgerPay')) + '</span>'}</td>
                  <td><strong>${taka(e.amount)}</strong></td>
                </tr>`).join('')}
            </tbody>
          </table></div>`}
      ${devices.length === 0
        ? ''
        : `<h3 style="margin-top:14px">${esc(t('deviceHistoryTitle'))}</h3>
           <div class="table-wrap"><table>
            <thead><tr><th>${esc(t('thDate'))}</th><th>${esc(t('thProducts'))}</th><th>${esc(t('thImei'))}</th><th>${esc(t('thWarranty'))}</th></tr></thead>
            <tbody>
              ${devices.map((d) => `
                <tr>
                  <td class="nowrap">${dt(d.createdAt)}</td>
                  <td>${esc(d.name)} ×${fmt(d.qty)}</td>
                  <td dir="ltr">${esc(d.imei || '—')}</td>
                  <td>${d.warrantyMonths > 0
                    ? d.warrantyEnd && d.warrantyEnd > Date.now()
                      ? `<span class="badge badge-green">${esc(t('warrantyUntil', { date: dfull(d.warrantyEnd) }))}</span>`
                      : `<span class="badge badge-red">${esc(t('warrantyExpired'))}</span>`
                    : '—'}</td>
                </tr>`).join('')}
            </tbody>
          </table></div>`}`);
  } catch (err) {
    openModal(`<h3>${esc(t('ledgerTitle', { name }))}</h3><p class="error">${esc(terr(err))}</p>`);
  }
};

window.payDue = (id, name, due) => {
  openModal(`
    <h3>${esc(t('payModalTitle', { name }))}</h3>
    <p style="margin:8px 0 4px;color:var(--muted)">${esc(t('currentDueLabel'))} <strong>${taka(due)}</strong></p>
    <form id="pay-form">
      <label>${esc(t('depositLabel'))}</label>
      <input name="amount" type="number" min="0.01" step="0.01" required dir="ltr" />
      <div class="form-actions"><button class="btn btn-green" type="submit">${esc(t('takePaymentBtn'))}</button></div>
    </form>`);
  $('#pay-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const amount = Number(new FormData(e.target).get('amount')) || 0;
    try {
      const { customer } = await api('/api/customers/' + id + '/payment', {
        method: 'POST',
        body: { amount }
      });
      closeModal();
      toast(t('paidToast', { amount: taka(amount), due: taka(customer.due) }));
      renderCustomers();
    } catch (err) {
      toast(terr(err), true);
    }
  });
};

/* ---------------- দোকান: খরচের হিসাব ---------------- */

async function renderExpenses() {
  const main = $('#main');
  main.innerHTML = '<div class="card"><h2>💸 ' + esc(t('navExpenses').replace(/^\S+\s/, '')) + '</h2><p>' + esc(t('loading')) + '</p></div>';
  try {
    const r = await api('/api/expenses?range=month');
    main.innerHTML = `
      <div class="card">
        <h2>💸 ${esc(t('expenseTitle'))}</h2>
        <form id="expense-form">
          <label>${esc(t('expenseNote'))}</label>
          <input name="note" placeholder="${esc(t('expenseNotePh'))}" />
          <label>${esc(t('expenseAmount'))} *</label>
          <input name="amount" type="number" min="0" step="0.01" required dir="ltr" />
          <div class="form-actions"><button type="submit" class="btn btn-primary">${esc(t('expenseAddBtn'))}</button></div>
        </form>
      </div>
      <div class="card">
        <div class="section-row">
          <h2>${esc(t('expenseListTitle'))}</h2>
          <div style="display:flex;gap:8px;align-items:center">
            <strong style="color:var(--orange)">${esc(t('thTotal'))}: ${taka(r.total)}</strong>
            <button class="btn btn-ghost btn-sm" onclick="downloadCsv('expenses')">${esc(t('csvBtn'))}</button>
          </div>
        </div>
        ${r.expenses.length === 0
          ? '<p style="color:var(--muted)">' + esc(t('noExpenses')) + '</p>'
          : `<div class="table-wrap"><table><thead><tr><th>${esc(t('thDate'))}</th><th>${esc(t('expenseNote'))}</th><th class="ta-r">${esc(t('thAmount'))}</th><th>${esc(t('thActions'))}</th></tr></thead><tbody>
              ${r.expenses.map((e) => `<tr><td class="nowrap">${dt(e.createdAt)}</td><td>${esc(e.note || '—')}</td><td class="ta-r" style="color:var(--red)">${taka(e.amount)}</td><td><button class="btn btn-sm btn-danger" onclick="deleteExpense('${e.id}')">${esc(t('btnDelete'))}</button></td></tr>`).join('')}
            </tbody></table></div>`}
      </div>`;

    $('#expense-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const body = Object.fromEntries(new FormData(e.target).entries());
      try {
        await api('/api/expenses', { method: 'POST', body });
        toast(t('expenseAddedToast'));
        renderExpenses();
      } catch (err) {
        toast(terr(err), true);
      }
    });
  } catch (err) {
    toast(terr(err), true);
  }
}

window.deleteExpense = (id) => {
  askPassword(t('deleteAnyConfirm'), async (pw) => {
    try {
      await api('/api/expenses/' + id + '/delete', { method: 'POST', body: { password: pw } });
      toast(t('expenseDeleteToast'));
      renderExpenses();
    } catch (err) {
      toast(terr(err), true);
    }
  });
};

/* ---------------- দোকান: কিস্তি (EMI) ---------------- */

async function renderEmi() {
  const main = $('#main');
  main.innerHTML = '<div class="card"><h2>📋 ' + esc(t('navEmi').replace(/^\S+\s/, '')) + '</h2><p>' + esc(t('loading')) + '</p></div>';
  try {
    const { emis } = await api('/api/emis');
    const active = emis.filter((e) => e.status === 'active');
    const outstanding = active.reduce((a, e) => a + Math.max(0, e.remaining), 0);
    const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
    const monthCollect = emis.reduce(
      (a, e) => a + (e.payments || []).filter((p) => p.date >= monthStart).reduce((x, p) => x + p.amount, 0),
      0
    );
    main.innerHTML = `
      <div class="stats-grid">
        <div class="stat-card sc-purple">
          <div class="stat-icon">📋</div>
          <div class="stat-label">${esc(t('emiActiveCount'))}</div>
          <div class="stat-value">${fmt(active.length)}</div>
        </div>
        <div class="stat-card sc-pink">
          <div class="stat-icon">🏷️</div>
          <div class="stat-label">${esc(t('emiOutstandingLabel'))}</div>
          <div class="stat-value bad">${taka(outstanding)}</div>
        </div>
        <div class="stat-card sc-green">
          <div class="stat-icon">💰</div>
          <div class="stat-label">${esc(t('emiMonthCollect'))}</div>
          <div class="stat-value">${taka(monthCollect)}</div>
        </div>
      </div>
      <div class="card">
        <h2>${esc(t('emiTitle'))}</h2>
        <p style="color:var(--muted);font-size:13.5px">${esc(t('membershipHint'))}</p>
        ${emis.length === 0
          ? '<p style="color:var(--muted)">' + esc(t('noEmis')) + '</p>'
          : `<div class="table-wrap"><table>
              <thead><tr>
                <th>${esc(t('thCustomer'))}</th><th>${esc(t('memNoLabel'))}</th>
                <th class="ta-r">${esc(t('thTotal'))}</th><th class="ta-r">${esc(t('thPerInstall'))}</th>
                <th class="ta-r">${esc(t('thPaid'))}</th><th class="ta-r">${esc(t('thRemaining'))}</th>
                <th class="ta-r">${esc(t('thNextDue'))}</th><th>${esc(t('thType'))}</th><th>${esc(t('thActions'))}</th>
              </tr></thead>
              <tbody>
                ${emis.map((e) => {
                  const overdue = e.status === 'active' && e.nextDue && e.nextDue < Date.now();
                  const badge = e.status === 'active'
                    ? '<span class="badge badge-blue">' + esc(t('emiStatusActive')) + '</span>'
                    : e.status === 'completed'
                      ? '<span class="badge badge-green">' + esc(t('emiStatusDone')) + '</span>'
                      : '<span class="badge badge-red">' + esc(t('emiStatusCancelled')) + '</span>';
                  return `<tr>
                    <td><strong>${esc(e.customerName || '—')}</strong></td>
                    <td dir="ltr">${esc(e.membership || '—')}</td>
                    <td class="ta-r">${taka(e.total)}</td>
                    <td class="ta-r">${taka(e.perInstall)}</td>
                    <td class="ta-r" style="color:var(--green)">${taka(e.paidAmount)}</td>
                    <td class="ta-r" style="color:${e.remaining > 0 ? 'var(--red)' : 'var(--green)'}">${taka(e.remaining)}</td>
                    <td class="ta-r nowrap">${e.nextDue
                      ? dt(e.nextDue) + (overdue ? ' <span class="badge badge-red">' + esc(t('emiOverdue')) + '</span>' : '')
                      : '—'}</td>
                    <td>${badge}</td>
                    <td>
                      ${e.status === 'active' ? `<button class="btn btn-sm btn-green" onclick="emiPay('${e.id}')">${esc(t('emiPayBtn'))}</button>` : ''}
                      <button class="btn btn-sm btn-ghost" onclick="emiDetails('${e.id}')">${esc(t('emiDetailsBtn'))}</button>
                    </td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table></div>`}
      </div>`;
  } catch (err) {
    toast(terr(err), true);
  }
}

window.emiPay = (id) => {
  openModal(`<h3>${esc(t('loading'))}</h3>`);
  api('/api/emis/' + id)
    .then(({ emi }) => {
      openModal(`
        <h3>${esc(t('emiPayTitle', { name: emi.customerName || '' }))}</h3>
        <p style="margin:8px 0 4px;color:var(--muted)">${esc(t('emiRemainingLabel'))} <strong>${taka(emi.remaining)}</strong>
          · ${esc(t('thPerInstall'))} <strong>${taka(emi.perInstall)}</strong></p>
        <form id="emi-pay-form">
          <label>${esc(t('emiPayAmountLabel'))}</label>
          <input name="amount" type="number" min="0.01" step="0.01" max="${emi.remaining}" value="${emi.perInstall}" required dir="ltr" />
          <label>${esc(t('emiPayMethodLabel'))}</label>
          <select name="method">
            <option value="cash">${esc(t('methodCash'))}</option>
            <option value="bkash">${esc(t('methodBkash'))}</option>
            <option value="nagad">${esc(t('methodNagad'))}</option>
            <option value="bank">${esc(t('methodBank'))}</option>
          </select>
          <div class="form-actions"><button class="btn btn-green" type="submit">${esc(t('takePaymentBtn'))}</button></div>
        </form>`);
      $('#emi-pay-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        try {
          const { emi: updated } = await api('/api/emis/' + id + '/pay', {
            method: 'POST',
            body: { amount: Number(fd.get('amount')) || 0, method: fd.get('method') }
          });
          closeModal();
          toast(t('emiPayDoneToast', { amount: taka(Math.min(updated.paidAmount, updated.total)), due: taka(updated.remaining) }));
          renderEmi();
        } catch (err) {
          toast(terr(err), true);
        }
      });
    })
    .catch((err) => {
      openModal(`<h3>${esc(t('emiTitle'))}</h3><p class="error">${esc(terr(err))}</p>`);
    });
};

/* ---------------- দোকান: সেলার ---------------- */

async function renderSellers() {
  const main = $('#main');
  main.innerHTML = '<div class="card"><h2>🧑‍💼 ' + esc(t('navSellers').replace(/^\S+\s/, '')) + '</h2><p>' + esc(t('loading')) + '</p></div>';
  try {
    const { sellers, limit } = await api('/api/sellers');
    main.innerHTML = `
      <div class="card">
        <div class="section-row">
          <h2>🧑‍💼 ${esc(t('sellerTitle'))}</h2>
          <span class="badge ${sellers.length >= limit ? 'badge-red' : 'badge-green'}">${esc(t('sellerListCount', { n: fmt(sellers.length) }))}</span>
        </div>
        <p style="margin:0 0 12px;color:var(--muted);font-size:13.5px">${esc(t('sellerLimitNote'))}</p>
        ${sellers.length >= limit
          ? ''
          : `<form id="seller-form">
              <div class="form-grid">
                <div><label>${esc(t('sellerNameLabel'))} *</label><input name="name" required placeholder="${esc(t('sellerNamePh'))}" /></div>
                <div><label>${esc(t('username'))} *</label><input name="username" required dir="ltr" autocomplete="off" /></div>
                <div><label>${esc(t('password'))} *</label><input name="password" type="password" required minlength="4" dir="ltr" autocomplete="new-password" /></div>
                <div><label>${esc(t('sellerPostLabel'))}</label><input name="designation" placeholder="${esc(t('employeePostPh'))}" /></div>
                <div><label>${esc(t('sellerSalaryLabel'))}</label><input name="monthlySalary" type="number" min="0" step="0.01" dir="ltr" placeholder="0" /></div>
                <div id="seller-branch-wrap" class="hidden"><label>${esc(t('sellerBranchLabel'))}</label><select name="branchId" id="seller-branch"><option value="">${esc(t('branchNoneOption'))}</option></select></div>
              </div>
              <div class="form-actions"><button type="submit" class="btn btn-primary">${esc(t('addToStockBtn'))}</button></div>
            </form>`}
      </div>
      <div class="card">
        ${sellers.length === 0
          ? '<p style="color:var(--muted)">' + esc(t('noCustomers')) + '</p>'
          : `<div class="table-wrap"><table>
              <thead><tr>
                <th>${esc(t('thName'))}</th><th>${esc(t('sellerCodeLabel'))}</th><th>${esc(t('username'))}</th><th>${esc(t('thBranch'))}</th>
                <th>${esc(t('thStatus'))}</th><th>${esc(t('thDate'))}</th><th>${esc(t('thActions'))}</th>
              </tr></thead>
              <tbody>
                ${sellers.map((s) => `
                  <tr>
                    <td><strong>${esc(s.sellerName)}</strong></td>
                    <td dir="ltr"><span class="badge badge-purple">${esc(s.sellerCode)}</span></td>
                    <td dir="ltr">${esc(s.username)}</td>
                    <td>${s.branchName ? esc(s.branchName) : '<span style="color:var(--muted)">' + esc(t('branchNoneOption')) + '</span>'}</td>
                    <td>${s.active
                      ? '<span class="badge badge-green">' + esc(t('sellerActiveBadge')) + '</span>'
                      : '<span class="badge badge-red">' + esc(t('sellerInactiveBadge')) + '</span>'}</td>
                    <td class="nowrap">${dt(s.createdAt)}</td>
                    <td>
                      <button class="btn btn-sm ${s.active ? 'btn-danger' : 'btn-green'}" onclick="sellerToggle('${s.id}')">${s.active ? esc(t('btnDeactivate')) : esc(t('btnActivate'))}</button>
                      <button class="btn btn-sm btn-ghost" onclick="sellerPass('${s.id}', '${esc(s.sellerName).replace(/'/g, "\\'")}')">${esc(t('sellerResetBtn'))}</button>
                      <button class="btn btn-sm btn-danger" onclick="sellerDelete('${s.id}', '${esc(s.sellerName).replace(/'/g, "\\'")}')">${esc(t('btnDelete'))}</button>
                    </td>
                  </tr>`).join('')}
              </tbody>
            </table></div>`}
      </div>`;

    try {
      const { branches } = await api('/api/branches');
      if (branches.length > 0) {
        const wrap = $('#seller-branch-wrap');
        const sel = $('#seller-branch');
        if (wrap && sel) {
          wrap.classList.remove('hidden');
          for (const b of branches) {
            if (!b.active) continue;
            const opt = document.createElement('option');
            opt.value = b.id;
            opt.textContent = b.name;
            sel.appendChild(opt);
          }
        }
      }
    } catch (e2) {
      /* small shop: branches not available */
    }

    const form = $('#seller-form');
    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          const { seller } = await api('/api/sellers', {
            method: 'POST',
            body: Object.fromEntries(new FormData(e.target).entries())
          });
          toast(t('sellerAddedToast', { code: seller.sellerCode }));
          renderSellers();
        } catch (err) {
          toast(terr(err), true);
        }
      });
    }
  } catch (err) {
    toast(terr(err), true);
  }
}

window.sellerToggle = async (id) => {
  try {
    await api('/api/sellers/' + id + '/toggle', { method: 'POST' });
    renderSellers();
  } catch (err) {
    toast(terr(err), true);
  }
};

window.sellerPass = (id, name) => {
  openModal(`
    <h3>${esc(t('sellerPassTitle', { name }))}</h3>
    <form id="seller-pass-form">
      <label>${esc(t('password'))}</label>
      <input name="password" type="password" required minlength="4" dir="ltr" autocomplete="new-password" />
      <div class="form-actions"><button type="submit" class="btn btn-primary">${esc(t('saveBtn'))}</button></div>
    </form>`);
  $('#seller-pass-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/api/sellers/' + id + '/password', {
        method: 'POST',
        body: { password: new FormData(e.target).get('password') }
      });
      closeModal();
      toast(t('sellerPassDoneToast'));
    } catch (err) {
      toast(terr(err), true);
    }
  });
};

window.sellerDelete = (id, name) => {
  askPassword(t('sellerDeleteConfirm', { name }), async (pw) => {
    try {
      await api('/api/sellers/' + id + '/delete', { method: 'POST', body: { password: pw } });
      toast(t('sellerDeletedToast'));
      renderSellers();
    } catch (err) {
      toast(terr(err), true);
    }
  });
};

async function renderEmployees() {
  const main = $('#main');
  main.innerHTML = '<div class="card"><h2>🧑‍💼 ' + esc(t('navEmployees').replace(/^\S+\s/, '')) + '</h2><p>' + esc(t('loading')) + '</p></div>';
  try {
    const [{ employees }, attRes] = await Promise.all([
      api('/api/employees'),
      api('/api/attendance')
    ]);
    const now = new Date();
    const todayStr = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
    const attBy = {};
    for (const a of attRes.records || []) {
      if (a.date === todayStr) attBy[a.employeeId] = a.status;
    }
    const monthSalary = employees.reduce((a, e) => a + (e.totalSalaryPaid || 0), 0);
    const monthBonus = employees.reduce((a, e) => a + (e.totalBonus || 0), 0);
    const monthAdvance = employees.reduce((a, e) => a + (e.totalAdvance || 0), 0);
    main.innerHTML = `
      <div class="card">
        <div class="section-row">
          <h2>🧑‍💼 ${esc(t('employeeTitle'))}</h2>
          <span class="badge badge-purple">${esc(t('employeeListCount', { n: fmt(employees.length) }))}</span>
        </div>
        <div class="stats-grid">
          <div class="stat-card sc-blue"><div class="stat-label">${esc(t('employeeCountLabel'))}</div><div class="stat-value">${fmt(employees.length)}</div></div>
          <div class="stat-card sc-orange"><div class="stat-label">${esc(t('employeeMonthSalaryLabel'))}</div><div class="stat-value">${taka(monthSalary)}</div></div>
          <div class="stat-card sc-green"><div class="stat-label">${esc(t('employeeMonthBonusLabel'))}</div><div class="stat-value">${taka(monthBonus)}</div></div>
          <div class="stat-card sc-red"><div class="stat-label">${esc(t('employeeMonthAdvanceLabel'))}</div><div class="stat-value">${taka(monthAdvance)}</div></div>
        </div>
        <form id="employee-form">
          <div class="form-grid">
            <div><label>${esc(t('employeeNameLabel'))} *</label><input name="name" required placeholder="${esc(t('employeeNamePh'))}" /></div>
            <div><label>${esc(t('employeePostLabel'))}</label><input name="designation" placeholder="${esc(t('employeePostPh'))}" /></div>
            <div><label>${esc(t('employeePhoneLabel'))}</label><input name="phone" dir="ltr" placeholder="${esc(t('phonePh'))}" /></div>
            <div><label>${esc(t('employeeSalaryLabel'))}</label><input name="monthlySalary" type="number" min="0" step="0.01" dir="ltr" placeholder="0" /></div>
            <div><label>${esc(t('joinDateLabel'))}</label><input name="joinDate" type="date" dir="ltr" value="${todayStr}" /></div>
          </div>
          <div class="form-actions"><button type="submit" class="btn btn-primary">${esc(t('employeeAddBtn'))}</button></div>
        </form>
      </div>
      <div class="card">
        <h2>📅 ${esc(t('attTodayTitle'))}</h2>
        <p style="margin:0 0 12px;color:var(--muted);font-size:13.5px">${esc(t('attTodayDate', { date: dfull(now.getTime()) }))}</p>
        ${employees.length === 0
          ? '<p style="color:var(--muted)">' + esc(t('noEmployees')) + '</p>'
          : employees.map((e) => `
            <div class="att-row">
              <strong>${esc(e.name)}</strong>
              <span>
                <button class="btn btn-sm ${attBy[e.id] === 'present' ? 'btn-green' : 'btn-ghost'}" onclick="markAttendance('${e.id}', 'present')">${esc(t('attPresent'))}</button>
                <button class="btn btn-sm ${attBy[e.id] === 'leave' ? 'btn-primary' : 'btn-ghost'}" onclick="markAttendance('${e.id}', 'leave')">${esc(t('attLeave'))}</button>
                <button class="btn btn-sm ${attBy[e.id] === 'absent' ? 'btn-danger' : 'btn-ghost'}" onclick="markAttendance('${e.id}', 'absent')">${esc(t('attAbsent'))}</button>
              </span>
            </div>`).join('')}
      </div>
      <div class="card">
        <h2>📋 ${esc(t('employeeListTitle'))}</h2>
        ${employees.length === 0
          ? '<p style="color:var(--muted)">' + esc(t('noEmployees')) + '</p>'
          : `<div class="table-wrap"><table>
              <thead><tr>
                <th>${esc(t('thName'))}</th><th>${esc(t('thPost'))}</th><th>${esc(t('thPhone'))}</th><th>${esc(t('thJoinDate'))}</th>
                <th class="ta-r">${esc(t('thMonthlySalary'))}</th><th class="ta-r">${esc(t('thAttendance'))}</th>
                <th class="ta-r">${esc(t('thTotalPaid'))}</th><th>${esc(t('thActions'))}</th>
              </tr></thead>
              <tbody>
                ${employees.map((e) => `
                  <tr>
                    <td><strong>${esc(e.name)}</strong>${e.active ? '' : ' <span class="badge badge-red">' + esc(t('thStatus')) + ': ✕</span>'}${e.hasLogin ? ' <span class="badge badge-purple">🔑 ' + esc(e.username) + '</span>' : ''}</td>
                    <td>${e.designation ? esc(e.designation) : '<span style="color:var(--muted)">—</span>'}</td>
                    <td dir="ltr">${e.phone ? esc(e.phone) : '<span style="color:var(--muted)">—</span>'}</td>
                    <td class="nowrap">${e.joinDate ? esc(e.joinDate) : '<span style="color:var(--muted)">—</span>'}</td>
                    <td class="ta-r">${taka(e.monthlySalary)}</td>
                    <td class="ta-r">✅ ${fmt(e.thisMonthPresent || 0)} / ❌ ${fmt(e.thisMonthAbsent || 0)}</td>
                    <td class="ta-r">${taka(e.totalPaid || 0)}</td>
                    <td>
                      <button class="btn btn-sm btn-green" onclick="payEmployee('${e.id}', '${esc(e.name).replace(/'/g, "\\'")}')">${esc(t('payEmployeeBtn'))}</button>
                      <button class="btn btn-sm btn-ghost" onclick="employeeLedger('${e.id}')">${esc(t('employeeLedgerBtn'))}</button>
                      <button class="btn btn-sm btn-ghost" onclick="editEmployee('${e.id}', '${esc(e.name).replace(/'/g, "\\'")}')">${esc(t('employeeEditBtn'))}</button>
                      <button class="btn btn-sm btn-danger" onclick="deleteEmployee('${e.id}', '${esc(e.name).replace(/'/g, "\\'")}')">${esc(t('btnDelete'))}</button>
                    </td>
                  </tr>`).join('')}
              </tbody>
            </table></div>`}
      </div>`;

    const form = $('#employee-form');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const body = Object.fromEntries(new FormData(e.target).entries());
        await api('/api/employees', { method: 'POST', body });
        toast(t('employeeSavedToast'));
        renderEmployees();
      } catch (err) {
        toast(terr(err), true);
      }
    });
  } catch (err) {
    toast(terr(err), true);
  }
}

window.markAttendance = async (id, status) => {
  try {
    const now = new Date();
    const date = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
    await api('/api/attendance', { method: 'POST', body: { employeeId: id, date, status } });
    toast(t('attSaved'));
    renderEmployees();
  } catch (err) {
    toast(terr(err), true);
  }
};

window.payEmployee = (id, name) => {
  openModal(`
    <h3>💵 ${esc(t('payEmployeeTitle', { name }))}</h3>
    <form id="pay-emp-form">
      <label>${esc(t('payKindLabel'))}</label>
      <select name="kind">
        <option value="salary">${esc(t('kindSalary'))}</option>
        <option value="bonus">${esc(t('kindBonus'))}</option>
        <option value="advance">${esc(t('kindAdvance'))}</option>
      </select>
      <label>${esc(t('payAmountLabel'))} *</label>
      <input name="amount" type="number" min="1" step="0.01" required dir="ltr" placeholder="0" />
      <label>${esc(t('payNoteLabel'))}</label>
      <input name="note" placeholder="${esc(t('payNotePh'))}" />
      <div class="form-actions"><button type="submit" class="btn btn-primary">${esc(t('saveBtn'))}</button></div>
    </form>`);
  $('#pay-emp-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/api/employees/' + id + '/pay', {
        method: 'POST',
        body: Object.fromEntries(new FormData(e.target).entries())
      });
      closeModal();
      toast(t('employeePaidToast'));
      renderEmployees();
    } catch (err) {
      toast(terr(err), true);
    }
  });
};

window.employeeLedger = async (id) => {
  try {
    const { employee, payments } = await api('/api/employees/' + id + '/ledger');
    openModal(`
      <h3>📒 ${esc(t('employeeLedgerTitle', { name: employee.name }))}</h3>
      ${payments.length === 0
        ? '<p style="color:var(--muted)">' + esc(t('noPayments')) + '</p>'
        : `<div class="table-wrap"><table>
            <thead><tr><th>${esc(t('thDate'))}</th><th>${esc(t('thType'))}</th><th class="ta-r">${esc(t('thAmount'))}</th><th>${esc(t('payNoteLabel'))}</th></tr></thead>
            <tbody>
              ${payments.map((p) => `
                <tr>
                  <td class="nowrap">${dfull(p.createdAt)}</td>
                  <td>${esc(t('kind' + p.kind.charAt(0).toUpperCase() + p.kind.slice(1)))}</td>
                  <td class="ta-r">${taka(p.amount)}</td>
                  <td>${p.note ? esc(p.note) : '<span style="color:var(--muted)">—</span>'}</td>
                </tr>`).join('')}
            </tbody>
          </table></div>`}`);
  } catch (err) {
    toast(terr(err), true);
  }
};

window.editEmployee = async (id, name) => {
  let emp = { name, phone: '', designation: '', monthlySalary: 0 };
  try {
    const { employees } = await api('/api/employees');
    const found = employees.find((e) => e.id === id);
    if (found) emp = found;
  } catch (e2) {
    /* keep defaults */
  }
  openModal(`
    <h3>✏️ ${esc(t('employeeEditTitle', { name }))}</h3>
    <form id="edit-emp-form">
      <label>${esc(t('employeeNameLabel'))}</label>
      <input name="name" required value="${esc(emp.name)}" />
      <label>${esc(t('employeePostLabel'))}</label>
      <input name="designation" value="${esc(emp.designation || '')}" />
      <label>${esc(t('employeePhoneLabel'))}</label>
      <input name="phone" dir="ltr" value="${esc(emp.phone || '')}" />
      <label>${esc(t('employeeSalaryLabel'))}</label>
      <input name="monthlySalary" type="number" min="0" step="0.01" dir="ltr" value="${emp.monthlySalary || 0}" />
      <label>${esc(t('joinDateLabel'))}</label>
      <input name="joinDate" type="date" dir="ltr" value="${emp.joinDate || ''}" />
      <div class="form-actions"><button type="submit" class="btn btn-primary">${esc(t('saveBtn'))}</button></div>
    </form>`);
  $('#edit-emp-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/api/employees/' + id, {
        method: 'POST',
        body: Object.fromEntries(new FormData(e.target).entries())
      });
      closeModal();
      toast(t('employeeSavedToast'));
      renderEmployees();
    } catch (err) {
      toast(terr(err), true);
    }
  });
};

window.deleteEmployee = (id, name) => {
  askPassword(t('employeeDeleteConfirm', { name }), async (pw) => {
    try {
      await api('/api/employees/' + id + '/delete', { method: 'POST', body: { password: pw } });
      toast(t('deletedToast'));
      renderEmployees();
    } catch (err) {
      toast(terr(err), true);
    }
  });
};

async function renderBranches() {
  const main = $('#main');
  main.innerHTML = '<div class="card"><h2>\ud83c\udfea ' + esc(t('navBranches').replace(/^\S+\s/, '')) + '</h2><p>' + esc(t('loading')) + '</p></div>';
  try {
    const [bRes, rRes] = await Promise.all([api('/api/branches'), api('/api/reports')]);
    const branches = bRes.branches;
    branchCredCache = {};
    for (const b of branches) branchCredCache[b.id] = b;
    const credMap = branchCredCache;
    const stats = rRes.branchStats || [];
    main.innerHTML = `
      <div class="card">
        <div class="section-row">
          <h2>\ud83c\udfea ${esc(t('branchTitle'))}</h2>
          <span class="badge badge-purple">${esc(t('branchListCount', { n: fmt(branches.length) }))}</span>
        </div>
        <p style="margin:0 0 12px;color:var(--muted);font-size:13.5px">${esc(t('branchAddNote'))}</p>
        <p style="margin:0 0 12px;color:var(--muted);font-size:13px">${esc(t('branchFormHint'))}</p>
        <form id="branch-form">
          <div class="form-grid">
            <div><label>${esc(t('branchNameLabel'))} *</label><input name="name" required placeholder="${esc(t('branchNamePh'))}" /></div>
            <div><label>${esc(t('branchCredsBtn'))} — ${esc(t('username'))}</label><input name="username" autocomplete="off" placeholder="${esc(t('branchUserPh'))}" /></div>
            <div><label>${esc(t('password'))}</label><input name="password" type="password" minlength="4" autocomplete="new-password" placeholder="${esc(t('branchPassPh'))}" /></div>
          </div>
          <div class="form-actions"><button type="submit" class="btn btn-primary">${esc(t('branchAddBtn'))}</button></div>
        </form>
      </div>
      <div class="card">
        <h3>${esc(t('branchStatsTitle'))}</h3>
        <div class="table-wrap"><table>
          <thead><tr>
            <th>${esc(t('branchCol'))}</th>
            <th class="ta-r">${esc(t('sellerTodayCol'))}</th>
            <th class="ta-r">${esc(t('sellerMonthCol'))}</th>
            <th class="ta-r">${esc(t('sellerDueRaised'))}</th>
            <th class="ta-r">${esc(t('sellerDueCollected'))}</th>
            <th>${esc(t('thActions'))}</th>
          </tr></thead>
          <tbody>
            ${stats.map((b) => `
              <tr>
                <td><strong>${esc(b.id ? b.name : t('branchMainTag'))}</strong>${!b.active ? ` <span class="badge badge-red">${esc(t('sellerInactiveBadge'))}</span>` : ''}${b.id && credMap[b.id] ? `<br /><small dir="ltr" style="color:var(--muted)">\uD83D\uDD11 ${esc(credMap[b.id].username || '')}</small>` : ''}</td>
                <td class="ta-r">${taka(b.todayTotal)} <small style="color:var(--muted)">(${fmt(b.todayCount)})</small></td>
                <td class="ta-r"><strong>${taka(b.monthTotal)}</strong></td>
                <td class="ta-r" style="color:${b.monthDue > 0 ? 'var(--red)' : 'var(--muted)'}">${taka(b.monthDue)}</td>
                <td class="ta-r" style="color:var(--green)">${taka(b.monthCollected)}</td>
                <td>${b.id
                  ? `<button class="btn btn-sm btn-blue" onclick="branchCreds('${b.id}')">\uD83D\uDD11 ${esc(t('branchCredsBtn'))}</button>
                     <button class="btn btn-sm ${b.active ? 'btn-danger' : 'btn-green'}" onclick="branchToggle('${b.id}')">${b.active ? esc(t('btnDeactivate')) : esc(t('btnActivate'))}</button>
                     <button class="btn btn-sm btn-danger" onclick="branchDelete('${b.id}', '${esc(b.name).replace(/'/g, "\\'")}')">${esc(t('btnDelete'))}</button>`
                  : ''}</td>
              </tr>`).join('')}
          </tbody>
        </table></div>
      </div>`;

    $('#branch-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await api('/api/branches', {
          method: 'POST',
          body: Object.fromEntries(new FormData(e.target).entries())
        });
        toast(t('branchAddedToast'));
        renderBranches();
      } catch (err) {
        toast(terr(err), true);
      }
    });
  } catch (err) {
    toast(terr(err), true);
  }
}

let branchCredCache = {};

window.branchCreds = (id) => {
  const b = branchCredCache[id];
  if (!b) return;
  openModal(`
    <h3>\uD83D\uDD11 ${esc(t('branchCredsTitle', { name: b.name }))}</h3>
    <p style="margin:4px 0 12px;color:var(--muted);font-size:13px">${esc(t('branchCredsHint'))}</p>
    <form id="branch-creds-form">
      <label>${esc(t('username'))}</label>
      <input id="branch-creds-user" dir="ltr" autocomplete="off" value="${esc(b.username || '')}" required />
      <label>${esc(t('password'))}</label>
      <input id="branch-creds-pass" type="password" minlength="4" autocomplete="new-password" required />
      <div class="form-actions"><button type="submit" class="btn btn-primary">${esc(t('saveBtn'))}</button></div>
    </form>`);
  $('#branch-creds-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/api/branches/' + id + '/credentials', {
        method: 'POST',
        body: { username: $('#branch-creds-user').value.trim(), password: $('#branch-creds-pass').value }
      });
      toast(t('branchCredsToast'));
      closeModal();
      renderBranches();
    } catch (err) {
      toast(terr(err), true);
    }
  });
};

window.branchToggle = async (id) => {
  try {
    await api('/api/branches/' + id + '/toggle', { method: 'POST' });
    renderBranches();
  } catch (err) {
    toast(terr(err), true);
  }
};

window.branchDelete = (id, name) => {
  askPassword(t('branchDeleteConfirm', { name }), async (pw) => {
    try {
      await api('/api/branches/' + id + '/delete', { method: 'POST', body: { password: pw } });
      toast(t('branchDeletedToast'));
      renderBranches();
    } catch (err) {
      toast(terr(err), true);
    }
  });
};

window.emiDetails = async (id) => {
  openModal(`<h3>${esc(t('loading'))}</h3>`);
  try {
    const { emi } = await api('/api/emis/' + id);
    openModal(`
      <h3>${esc(t('emiDetailsTitle', { name: emi.customerName || '' }))}</h3>
      <p style="margin:6px 0 12px;color:var(--muted)">${esc(
        t('emiPlanLine', {
          total: taka(emi.total),
          down: taka(emi.down),
          months: fmt(emi.months),
          per: taka(emi.perInstall)
        })
      )}</p>
      <p style="margin:0 0 12px"><strong>${esc(t('memNoLabel'))}:</strong> <span dir="ltr">${esc(emi.membership || '—')}</span>
        · <strong>${esc(t('thPaid'))}:</strong> ${taka(emi.paidAmount)}
        · <strong>${esc(t('thRemaining'))}:</strong> ${taka(emi.remaining)}</p>
      <h3 style="font-size:16px">${esc(t('emiHistoryTitle'))}</h3>
      ${(emi.payments || []).length === 0
        ? '<p style="color:var(--muted)">' + esc(t('noPayments')) + '</p>'
        : `<div class="table-wrap"><table>
            <thead><tr><th>${esc(t('thDate'))}</th><th class="ta-r">${esc(t('thAmount'))}</th><th>${esc(t('thType'))}</th></tr></thead>
            <tbody>
              ${emi.payments.slice().reverse().map((p) => `
                <tr>
                  <td class="nowrap">${dt(p.date)}</td>
                  <td class="ta-r"><strong>${taka(p.amount)}</strong></td>
                  <td>${esc(t('method' + String(p.method || 'cash').charAt(0).toUpperCase() + String(p.method || 'cash').slice(1)))}</td>
                </tr>`).join('')}
            </tbody>
          </table></div>`}`);
  } catch (err) {
    openModal(`<h3>${esc(t('emiTitle'))}</h3><p class="error">${esc(terr(err))}</p>`);
  }
};

/* ---------------- দোকান: বিক্রির তালিকা ---------------- */

async function renderSales() {
  const main = $('#main');
  main.innerHTML = '<div class="card"><h2>🧾 ' + esc(t('navSales').replace(/^\S+\s/, '')) + '</h2><p>' + esc(t('loading')) + '</p></div>';
  try {
    const { sales } = await api('/api/sales?range=week');
    main.innerHTML = `
      <div class="card">
        <div class="section-row">
          <h2>${esc(t('salesTitle', { n: fmt(sales.length) }))}</h2>
          <button class="btn btn-ghost btn-sm" onclick="downloadCsv('sales')">${esc(t('csvBtn'))}</button>
        </div>
        ${sales.length === 0
          ? '<p style="color:var(--muted)">' + esc(t('noSalesRange')) + '</p>'
          : `<div class="table-wrap"><table>
              <thead><tr><th>${esc(t('thTime'))}</th><th>${esc(t('thReceiptNo'))}</th><th>${esc(t('thProducts'))}</th><th class="ta-r">${esc(t('thTotal'))}</th><th>${esc(t('thType'))}</th><th class="ta-r">${esc(t('thProfit'))}</th><th>${esc(t('thActions'))}</th></tr></thead>
              <tbody>
                ${sales.map((s) => `
                  <tr>
                    <td class="nowrap">${dt(s.createdAt)}</td>
                    <td class="nowrap"><span dir="ltr" style="color:var(--blue-700)">${esc(s.receiptNo || '#' + String(s.id).slice(0, 6).toUpperCase())}</span></td>
                    <td>${s.items.map((i) => esc(i.name) + ' ×' + fmt(i.qty)).join(', ')}
                      ${s.sellerName ? `<br /><small style="color:var(--muted)">👤 ${esc(s.sellerName)}${s.sellerCode ? ' <span dir="ltr">(' + esc(s.sellerCode) + ')</span>' : ''}</small>` : ''}
                      ${s.branchName ? `<br /><small style="color:var(--muted)">🏪 ${esc(s.branchName)}</small>` : ''}
                      ${s.items.some((i) => i.imei || i.warrantyMonths > 0)
                        ? `<br /><small style="color:#6d28d9">🛡️ ${s.items.filter((i) => i.imei || i.warrantyMonths > 0).map((i) => esc(i.name) + (i.imei ? ' <span dir="ltr">[' + esc(i.imei) + ']</span>' : '')).join(', ')}</small>`
                        : ''}</td>
                    <td class="ta-r"><strong>${taka(s.total)}</strong></td>
                    <td>${s.returned
                      ? '<span class="badge badge-red">' + esc(t('returnedBadge')) + '</span>'
                      : s.type === 'cash'
                        ? '<span class="badge ' + (s.paymentMethod && s.paymentMethod !== 'cash' ? 'badge-blue' : 'badge-green') + '">' + esc(s.paymentMethod && s.paymentMethod !== 'cash' ? t('method' + s.paymentMethod.charAt(0).toUpperCase() + s.paymentMethod.slice(1)) : t('cashBadge')) + '</span>'
                        : s.type === 'emi'
                          ? '<span class="badge badge-purple">' + esc(t('emiBadge', { name: s.customerName || '' })) + '</span>'
                          : '<span class="badge badge-orange">' + esc(t('dueBadge', { name: s.customerName || '' })) + '</span>'}</td>
                    <td class="ta-r" style="color:${s.profit >= 0 ? 'var(--green)' : 'var(--red)'}">${taka(s.profit)}</td>
                    <td>
                      <button class="btn btn-sm btn-ghost" onclick="printReceiptById('${s.id}')">${esc(t('reprintBtn'))}</button>
                      ${!s.returned ? `<button class="btn btn-sm btn-danger" onclick="returnSale('${s.id}')">${esc(t('returnBtn'))}</button>` : ''}
                    </td>
                  </tr>`).join('')}
              </tbody>
            </table></div>`}
      </div>`;
  } catch (err) {
    toast(terr(err), true);
  }
}

window.returnSale = async (id) => {
  if (!confirm(t('returnConfirm'))) return;
  try {
    await api('/api/sales/' + id + '/return', { method: 'POST' });
    toast(t('returnDoneToast'));
    renderSales();
  } catch (err) {
    toast(terr(err), true);
  }
};

/* ---------------- দোকান: সরবরাহকারী (ভেন্ডর) ---------------- */

let vendorCache = [];

async function renderVendors() {
  const main = $('#main');
  main.innerHTML = '<div class="card"><h2>🚚 ' + esc(t('navVendors').replace(/^\S+\s/, '')) + '</h2><p>' + esc(t('loading')) + '</p></div>';
  try {
    const [vr, pr] = await Promise.all([api('/api/vendors'), api('/api/purchases')]);
    vendorCache = vr.vendors || [];
    const purchases = pr.purchases || [];
    const totalDue = vendorCache.reduce((a, v) => a + Math.max(0, v.due), 0);
    const totalBought = vendorCache.reduce((a, v) => a + (v.totalPurchased || 0), 0);
    main.innerHTML = `
      <div class="stats-grid">
        <div class="stat-card sc-blue">
          <div class="stat-icon">🚚</div>
          <div class="stat-label">${esc(t('vendorListCount', { n: fmt(vendorCache.length) }))}</div>
          <div class="stat-value">${fmt(vendorCache.length)}</div>
        </div>
        <div class="stat-card sc-green">
          <div class="stat-icon">📦</div>
          <div class="stat-label">${esc(t('thTotalPurchased'))}</div>
          <div class="stat-value">${taka(totalBought)}</div>
        </div>
        <div class="stat-card sc-orange">
          <div class="stat-icon">⚠️</div>
          <div class="stat-label">${esc(t('vendorDueLabel'))}</div>
          <div class="stat-value bad">${taka(totalDue)}</div>
        </div>
      </div>
      <div class="card">
        <h2>${esc(t('vendorTitle'))}</h2>
        <form id="vendor-form">
          <div class="form-grid">
            <div><label>${esc(t('vendorNameLabel'))} *</label><input name="name" required placeholder="${esc(t('vendorNamePh'))}" /></div>
            <div><label>${esc(t('vendorPhoneLabel'))}</label><input name="phone" dir="ltr" placeholder="${esc(t('phonePh'))}" /></div>
            <div><label>${esc(t('vendorNoteLabel'))}</label><input name="note" /></div>
          </div>
          <div class="form-actions"><button class="btn btn-primary" type="submit">${esc(t('saveBtn'))}</button></div>
        </form>
      </div>
      <div class="card">
        <h2>${esc(t('vendorListCount', { n: fmt(vendorCache.length) }))}</h2>
        ${vendorCache.length === 0
          ? '<p style="color:var(--muted)">' + esc(t('noVendors')) + '</p>'
          : `<div class="table-wrap"><table>
              <thead><tr><th>${esc(t('thName'))}</th><th>${esc(t('numberLabel'))}</th><th class="ta-r">${esc(t('thTotalPurchased'))}</th><th class="ta-r">${esc(t('vendorDueLabel'))}</th><th>${esc(t('thActions'))}</th></tr></thead>
              <tbody>
                ${vendorCache.map((v) => `
                  <tr>
                    <td><strong>${esc(v.name)}</strong>${v.note ? `<br /><small style="color:var(--muted)">${esc(v.note)}</small>` : ''}</td>
                    <td dir="ltr">${esc(v.phone || '—')}</td>
                    <td class="ta-r">${taka(v.totalPurchased)}</td>
                    <td class="ta-r" style="color:${v.due > 0 ? 'var(--red)' : 'var(--green)'}">${taka(v.due)}</td>
                    <td>
                      <button class="btn btn-sm btn-blue" onclick="openPurchase('${v.id}')">${esc(t('newPurchaseBtn'))}</button>
                      ${v.due > 0 ? `<button class="btn btn-sm btn-green" onclick="payVendor('${v.id}')">${esc(t('payVendorBtn'))}</button>` : ''}
                      <button class="btn btn-sm btn-ghost" onclick="editVendor('${v.id}')">${esc(t('vendorEditBtn'))}</button>
                      <button class="btn btn-sm btn-danger" onclick="deleteVendor('${v.id}')">${esc(t('btnDelete'))}</button>
                    </td>
                  </tr>`).join('')}
              </tbody>
            </table></div>`}
      </div>
      <div class="card">
        <h2>${esc(t('purchaseHistoryTitle'))}</h2>
        ${purchases.length === 0
          ? '<p style="color:var(--muted)">' + esc(t('purchaseNoRecords')) + '</p>'
          : `<div class="table-wrap"><table>
              <thead><tr><th>${esc(t('thDate'))}</th><th>${esc(t('thVendor'))}</th><th>${esc(t('thProducts'))}</th><th class="ta-r">${esc(t('thTotal'))}</th><th>${esc(t('thType'))}</th></tr></thead>
              <tbody>
                ${purchases.map((p) => `
                  <tr>
                    <td class="nowrap">${dt(p.createdAt)}</td>
                    <td><strong>${esc(p.vendorName || '—')}</strong></td>
                    <td>${esc((p.items || []).map((i) => i.name + ' ×' + fmt(i.qty)).join(', '))}</td>
                    <td class="ta-r">${taka(p.total)}</td>
                    <td><span class="badge ${p.payType === 'due' ? 'badge-orange' : 'badge-green'}">${esc(t(p.payType === 'due' ? 'payTypeDue' : 'payTypeCash'))}</span></td>
                  </tr>`).join('')}
              </tbody>
            </table></div>`}
      </div>`;

    $('#vendor-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const body = Object.fromEntries(new FormData(e.target).entries());
      try {
        await api('/api/vendors', { method: 'POST', body });
        toast(t('vendorSavedToast'));
        renderVendors();
      } catch (err) {
        toast(terr(err), true);
      }
    });
  } catch (err) {
    toast(terr(err), true);
  }
}

window.editVendor = (id) => {
  const v = vendorCache.find((x) => x.id === id);
  if (!v) return;
  openModal(`
    <h3>${esc(t('vendorEditTitle'))}</h3>
    <form id="vendor-edit-form">
      <label>${esc(t('vendorNameLabel'))} *</label>
      <input name="name" value="${esc(v.name)}" required />
      <label>${esc(t('vendorPhoneLabel'))}</label>
      <input name="phone" dir="ltr" value="${esc(v.phone || '')}" />
      <label>${esc(t('vendorNoteLabel'))}</label>
      <input name="note" value="${esc(v.note || '')}" />
      <div class="form-actions"><button class="btn btn-primary" type="submit">${esc(t('saveBtn'))}</button></div>
    </form>`);
  $('#vendor-edit-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target).entries());
    try {
      await api('/api/vendors/' + id, { method: 'POST', body });
      closeModal();
      toast(t('vendorSavedToast'));
      renderVendors();
    } catch (err) {
      toast(terr(err), true);
    }
  });
};

window.deleteVendor = (id) => {
  const v = vendorCache.find((x) => x.id === id);
  if (!v) return;
  askPassword(t('vendorDeleteConfirm', { name: v.name }), (pw) => {
    api('/api/vendors/' + id + '/delete', { method: 'POST', body: { password: pw } })
      .then(() => { toast(t('deletedToast')); renderVendors(); })
      .catch((err) => toast(terr(err), true));
  });
};

window.payVendor = (id) => {
  const v = vendorCache.find((x) => x.id === id);
  if (!v) return;
  openModal(`
    <h3>${esc(t('payVendorTitle', { name: v.name }))}</h3>
    <p style="color:var(--muted);margin:6px 0 10px">${esc(t('vendorDueLabel'))}: <strong style="color:var(--red)">${taka(v.due)}</strong></p>
    <form id="vendor-pay-form">
      <label>${esc(t('payAmountLabel'))}</label>
      <input name="amount" type="number" min="0.01" step="0.01" value="${v.due > 0 ? v.due : ''}" required dir="ltr" />
      <div class="form-actions"><button class="btn btn-green" type="submit">${esc(t('payVendorBtn'))}</button></div>
    </form>`);
  $('#vendor-pay-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await api('/api/vendors/' + id + '/pay', { method: 'POST', body: { amount: Number(fd.get('amount')) || 0 } });
      closeModal();
      toast(t('vendorPaidToast'));
      renderVendors();
    } catch (err) {
      toast(terr(err), true);
    }
  });
};

window.openPurchase = async (vendorId) => {
  const v = vendorCache.find((x) => x.id === vendorId);
  if (!v) return;
  let plist = [];
  try {
    const r = await api('/api/products');
    plist = r.products || [];
  } catch (err) {
    plist = [];
  }
  const opts = plist.map((p) => `<option value="p:${p.id}">${esc(p.name)}</option>`).join('');
  openModal(`
    <h3>${esc(t('purchaseModalTitle'))}</h3>
    <label>${esc(t('purchaseVendorLabel'))}</label>
    <select id="pur-vendor">${vendorCache.map((x) => `<option value="${x.id}"${x.id === vendorId ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select>
    <label>${esc(t('purchasePayType'))}</label>
    <select id="pur-paytype">
      <option value="cash">${esc(t('payTypeCash'))}</option>
      <option value="due">${esc(t('payTypeDue'))}</option>
    </select>
    <div id="pur-rows" style="margin-top:10px"></div>
    <button type="button" class="btn btn-sm btn-blue" id="pur-add">＋ ${esc(t('purchaseAddItem'))}</button>
    <p style="margin:10px 0 0;text-align:end"><strong>${esc(t('purchaseTotalLabel'))}:</strong> <span id="pur-total">${taka(0)}</span></p>
    <div class="form-actions"><button class="btn btn-primary" id="pur-save">${esc(t('purchaseSaveBtn'))}</button></div>`);
  fillCatalogDatalist();
  const rowsEl = $('#pur-rows');
  const rows = () => Array.from(rowsEl.querySelectorAll('.pur-row'));
  const updateTotal = () => {
    const total = rows().reduce((a, row) => {
      const qty = Number(row.querySelector('.pur-qty').value) || 0;
      const buy = Number(row.querySelector('.pur-buy').value) || 0;
      return a + qty * buy;
    }, 0);
    $('#pur-total').textContent = taka(Math.round(total * 100) / 100);
  };
  const addRow = () => {
    const div = document.createElement('div');
    div.className = 'pur-row';
    div.innerHTML = `
      <div class="pur-prod-cell">
        <select class="pur-prod"><option value="">${esc(t('purchaseProductLabel'))}</option><option value="__new__">${esc(t('purchaseNewProduct'))}</option>${opts}</select>
        <input class="pur-name" list="product-catalog" placeholder="${esc(t('purchaseNewNameLabel'))}" style="display:none" />
        <input class="pur-sell" type="number" min="0" step="0.01" dir="ltr" placeholder="${esc(t('purchaseSellPriceLabel'))}" style="display:none" />
      </div>
      <input class="pur-qty" type="number" min="0" step="1" dir="ltr" placeholder="${esc(t('purchaseQtyLabel'))}" />
      <input class="pur-buy" type="number" min="0" step="0.01" dir="ltr" placeholder="${esc(t('purchaseBuyPriceLabel'))}" />
      <button type="button" class="btn btn-sm btn-danger pur-del">✕</button>`;
    div.querySelector('.pur-prod').addEventListener('change', (e) => {
      const isNew = e.target.value === '__new__';
      div.querySelector('.pur-name').style.display = isNew ? '' : 'none';
      div.querySelector('.pur-sell').style.display = isNew ? '' : 'none';
      if (!isNew) {
        div.querySelector('.pur-name').value = '';
        div.querySelector('.pur-sell').value = '';
      }
    });
    div.querySelector('.pur-del').addEventListener('click', () => {
      div.remove();
      if (rows().length === 0) addRow();
      updateTotal();
    });
    div.addEventListener('input', updateTotal);
    rowsEl.appendChild(div);
  };
  addRow();
  $('#pur-add').addEventListener('click', addRow);
  $('#pur-save').addEventListener('click', async () => {
    const items = rows().map((row) => {
      const pv = row.querySelector('.pur-prod').value;
      const qty = Number(row.querySelector('.pur-qty').value) || 0;
      const buyPrice = Number(row.querySelector('.pur-buy').value) || 0;
      if (!qty) return null;
      if (pv === '__new__') {
        return {
          name: (row.querySelector('.pur-name').value || '').trim(),
          sellPrice: Number(row.querySelector('.pur-sell').value) || 0,
          qty,
          buyPrice
        };
      }
      if (!pv) return null;
      return { productId: pv.slice(2), qty, buyPrice };
    }).filter(Boolean);
    if (!items.length) {
      toast(t('purchaseNoItemsToast'), true);
      return;
    }
    for (const pit of items) {
      if (pit.sellPrice !== undefined && pit.buyPrice > 0 && pit.sellPrice > 0) {
        if (pit.sellPrice < pit.buyPrice) {
          toast(t('err.SELL_LT_BUY'), true);
          return;
        }
        if (pit.sellPrice === pit.buyPrice) {
          toast(t('sellEqBuyWarn'), true);
        }
      }
    }
    try {
      await api('/api/purchases', {
        method: 'POST',
        body: { vendorId: $('#pur-vendor').value, payType: $('#pur-paytype').value, items }
      });
      closeModal();
      toast(t('purchaseDoneToast'));
      renderVendors();
    } catch (err) {
      toast(terr(err), true);
    }
  });
};

/* ---------------- পাসওয়ার্ড নিশ্চিত করানি (ডিলিট) ---------------- */

function askPassword(msg, cb) {
  openModal(
    '<h3>' + esc(t('deletePasswordTitle')) + '</h3>' +
    '<p style="color:var(--muted);margin:6px 0 10px">' + esc(msg) + '</p>' +
    '<form id="pw-confirm-form">' +
    '<div><label>' + esc(t('password')) + '</label>' +
    '<input type="password" id="pw-confirm-input" required autocomplete="current-password" /></div>' +
    '<button type="submit" class="btn btn-danger" style="margin-top:12px;width:100%">' + esc(t('btnDelete')) + '</button>' +
    '</form>'
  );
  $('#pw-confirm-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const pw = $('#pw-confirm-input').value;
    closeModal();
    cb(pw);
  });
}

/* ---------------- অ্যাক্টিভিটি লগ ---------------- */

async function renderActivity() {
  const main = $('#main');
  main.innerHTML = '<div class="card"><h2>\ud83d\udccb ' + esc(t('activityTitle')) + '</h2><p>' + esc(t('loading')) + '</p></div>';
  try {
    const { logs } = await api('/api/activity');
    if (!logs || !logs.length) {
      main.innerHTML = '<div class="card"><h2>\ud83d\udccb ' + esc(t('activityTitle')) + '</h2><p style="color:var(--muted)">' + esc(t('activityEmpty')) + '</p></div>';
      return;
    }
    const rows = logs.map((l) => {
      const who = esc(l.username || '') +
        (l.shopName ? ' <span class="badge badge-purple">' + esc(l.shopName) + '</span>' : '');
      return '<tr>' +
        '<td style="white-space:nowrap">' + esc(dfull(l.createdAt)) + '</td>' +
        '<td>' + who + '</td>' +
        '<td>' + esc(t('act' + (l.action || 'UNKNOWN'))) + '</td>' +
        '<td style="color:var(--muted)">' + esc(l.details || '') + '</td>' +
        '</tr>';
    }).join('');
    main.innerHTML =
      '<div class="card">' +
      '<h2>\ud83d\udccb ' + esc(t('activityTitle')) + '</h2>' +
      '<div style="overflow-x:auto"><table>' +
      '<thead><tr>' +
      '<th>' + esc(t('thDate')) + '</th>' +
      '<th>' + esc(t('thUser')) + '</th>' +
      '<th>' + esc(t('thActions')) + '</th>' +
      '<th>' + esc(t('thDetails')) + '</th>' +
      '</tr></thead>' +
      '<tbody>' + rows + '</tbody>' +
      '</table></div></div>';
  } catch (err) {
    main.innerHTML = '<div class="card"><p>' + esc(terr(err)) + '</p></div>';
  }
}

/* ---------------- বারকোড প্রিন্ট: পণ্য বাছাই ---------------- */

window.openBarcodePick = async () => {
  try {
    const r = await api('/api/products');
    products = r.products || [];
  } catch (err) { /* ক্যাশ থাকলে সেটাই ব্যবহার হবে */ }
  const rows = products
    .map((p) =>
      '<button type="button" class="btn btn-sm btn-ghost" style="text-align:start;width:100%" onclick="closeModal();printBarcode(\'' + p.id + '\')">' +
      esc(p.name) + (p.size ? ' — ' + esc(p.size) : '') + '</button>'
    )
    .join('');
  openModal(
    '<h3>🏷️ ' + esc(t('barcodePrintTitle')) + '</h3>' +
    '<p style="color:var(--muted);margin:4px 0 10px">' + esc(t('barcodePickHint')) + '</p>' +
    '<div style="max-height:60vh;overflow:auto;display:flex;flex-direction:column;gap:6px">' +
    (rows || '<p style="color:var(--muted)">' + esc(t('noProducts')) + '</p>') +
    '</div>'
  );
};

window.downloadCsv = async (kind) => {
  try {
    const token = localStorage.getItem('nexora_token');
    const res = await fetch('/api/export/' + kind + '.csv', {
      headers: { Authorization: 'Bearer ' + token }
    });
    if (!res.ok) throw new Error('SERVER_ERROR');
    const blob = await res.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'nexora-' + kind + '-' + new Date().toISOString().slice(0, 10) + '.csv';
    a.click();
    URL.revokeObjectURL(a.href);
    toast(t('csvToast'));
  } catch (err) {
    toast(terr(err), true);
  }
};

/* ---------------- বারকোড স্ক্যানার ---------------- */

let scanStream = null;
let scanCallback = null;
let scanTimer = null;
let scanLoopRunning = false;
let scanZxing = null;
let scanZxingControls = null;
let scanHeld = '';
let mobileScan = null;

function isMobileDevice() {
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
    || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches && window.innerWidth < 900);
}

function openScanner(callback) {
  scanCallback = callback || null;
  scanHeld = '';
  if (mobileScan) {
    toast(t('mobileConnectedToast'));
    return;
  }
  if (isMobileDevice()) {
    $('#cam-status').textContent = t('scanStarting');
    $('#cam-modal').classList.remove('hidden');
    startScanner();
    return;
  }
  $('#scan-choice').classList.remove('hidden');
  $('#usb-scan-box').classList.add('hidden');
  $('#mobile-scan-box').classList.add('hidden');
  $('#usb-scan-status').textContent = '';
  $('#mobile-scan-status').textContent = '';
  $('#scan-title').textContent = scanCallback ? t('scanTitleProduct') : t('scanTitle');
  $('#scan-modal').classList.remove('hidden');
}

function closeScanner() {
  $('#scan-modal').classList.add('hidden');
  $('#cam-modal').classList.add('hidden');
  stopScanner();
  if (mobileScan && !mobileScan.connected) stopMobileScan();
}

$('#cam-close').addEventListener('click', closeScanner);
$('#cam-modal').addEventListener('click', (e) => {
  if (e.target.id === 'cam-modal') closeScanner();
});

$('#choose-usb').addEventListener('click', async () => {
  const status = $('#usb-scan-status');
  $('#scan-choice').classList.add('hidden');
  $('#usb-scan-box').classList.remove('hidden');
  if (!('hid' in navigator)) {
    status.textContent = t('usbNoSupport');
    $('#scan-choice').classList.remove('hidden');
    return;
  }
  status.textContent = t('usbSearching');
  try {
    const devices = await navigator.hid.requestDevice({ filters: [] });
    if (!devices || devices.length === 0) {
      status.textContent = t('usbNotFound');
      $('#scan-choice').classList.remove('hidden');
      return;
    }
    status.textContent = t('usbFound');
    beep();
    setTimeout(() => {
      $('#scan-modal').classList.add('hidden');
      const target = scanCallback ? $('#new-barcode') : $('#pos-barcode');
      if (target) target.focus();
    }, 1200);
  } catch (err) {
    status.textContent = t('usbNotFound');
    $('#scan-choice').classList.remove('hidden');
  }
});

$('#choose-mobile').addEventListener('click', async () => {
  $('#scan-choice').classList.add('hidden');
  await startMobileScan();
});

$('#mobile-scan-btn').addEventListener('click', () => {
  stopMobileScan();
  $('#mobile-scan-box').classList.add('hidden');
  $('#scan-choice').classList.remove('hidden');
});

async function startMobileScan() {
  if (mobileScan) {
    $('#mobile-scan-box').classList.remove('hidden');
    $('#mobile-scan-status').textContent = t('mobileScanConnected');
    return true;
  }
  $('#mobile-scan-status').textContent = t('mobileScanStarting');
  try {
    const { token } = await api('/api/scan/session', { method: 'POST' });
    mobileScan = { token, timer: null, connected: false };
    const url = window.location.origin + '/scan.html?t=' + token;
    const qrBox = $('#qr-holder');
    if (typeof window.qrcode === 'function') {
      const qr = window.qrcode(0, 'M');
      qr.addData(url);
      qr.make();
      qrBox.innerHTML = qr.createImgTag(5);
    } else {
      qrBox.innerHTML = '';
    }
    $('#mobile-scan-link').textContent = url;
    $('#mobile-scan-copy').onclick = async () => {
      if (await copyText(url)) toast(t('copiedToast'));
    };
    $('#mobile-scan-box').classList.remove('hidden');
    $('#mobile-scan-status').textContent = t('mobileScanWaiting');
    mobileScan.timer = setInterval(async () => {
      if (!mobileScan) return;
      try {
        const r = await api('/api/scan/' + token + '/pull');
        mobileScan.failures = 0;
        if (r.connected && !mobileScan.connected) {
          mobileScan.connected = true;
          $('#mobile-scan-status').textContent = t('mobileScanConnected');
          beep();
          setTimeout(() => {
            $('#scan-modal').classList.add('hidden');
          }, 1200);
        }
        for (const code of r.codes) {
          beep();
          if (scanCallback) {
            scanCallback(code);
          } else {
            await scanToCart(code);
          }
        }
      } catch (err) {
        if (mobileScan) {
          mobileScan.failures = (mobileScan.failures || 0) + 1;
          if (mobileScan.failures >= 3) stopMobileScan();
        }
      }
    }, 1200);
    return true;
  } catch (err) {
    $('#mobile-scan-status').textContent = terr(err);
    $('#scan-choice').classList.remove('hidden');
    return false;
  }
}

function stopMobileScan() {
  if (mobileScan) {
    clearInterval(mobileScan.timer);
    api('/api/scan/' + mobileScan.token + '/close', { method: 'POST' }).catch(() => {});
    mobileScan = null;
    scanCallback = null;
  }
}

function parseReceiptCode(code) {
  const s = String(code || '').trim();
  const m = s.match(/[?&]rcpt=([0-9a-fA-F-]{8,})/);
  if (m) return m[1];
  if (/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(s)) return s;
  return null;
}

window.resolveReceiptScan = async (code) => {
  let id = parseReceiptCode(code);
  if (id) return id;
  const s = String(code || '').trim();
  const m = s.match(/^(?:INV[- ]?)?(\d{3,})$/i);
  if (m) {
    try {
      const no = 'INV-' + m[1].padStart(6, '0');
      const r = await api('/api/sales/by-receipt/' + encodeURIComponent(no));
      if (r && r.sale) return r.sale.id;
    } catch (e) { /* পাওয়া যায়নি */ }
  }
  return null;
};

window.scanReceiptQr = () => {
  const handle = async (code) => {
    const id = await resolveReceiptScan(code);
    if (!id) {
      toast(t('scanNotReceipt'), true);
      return;
    }
    closeScanner();
    showSaleRecord(id);
  };
  if (mobileScan) {
    scanCallback = handle;
    toast(t('mobileConnectedToast'));
    return;
  }
  openScanner(handle);
  const title = t('scanReceiptTitle');
  $('#scan-title').textContent = title;
  const camTitle = $('#cam-title');
  if (camTitle) camTitle.textContent = title;
};

window.showSaleRecord = async (id) => {
  try {
    const { sale } = await api('/api/sales/' + id);
    const pm = sale.paymentMethod && sale.paymentMethod !== 'cash' ? sale.paymentMethod : null;
    const typeLabel = sale.returned
      ? t('returnedBadge')
      : sale.type === 'due'
        ? t('rcptDue')
        : sale.type === 'emi'
          ? t('navEmi')
          : (pm ? t('method' + pm.charAt(0).toUpperCase() + pm.slice(1)) : t('rcptCash'));
    openModal(`
      <h3>${esc(t('saleRecordTitle'))}</h3>
      <div class="table-wrap"><table>
        <thead><tr><th>${esc(t('thProducts'))}</th><th class="ta-r">${esc(t('thTotal'))}</th></tr></thead>
        <tbody>
          ${(sale.items || []).map((it) => `<tr><td>${esc(it.name)}<br /><small style="color:var(--muted)">${fmt(it.qty)} × ${taka(it.price)}</small></td><td class="ta-r"><strong>${taka(it.qty * it.price)}</strong></td></tr>`).join('')}
        </tbody>
      </table></div>
      <p style="margin:10px 0 0"><strong dir="ltr" style="color:var(--blue-700)">${esc(sale.receiptNo || String(sale.id || '').slice(0, 8).toUpperCase())}</strong></p>
      <p style="margin:4px 0 0;color:var(--muted)">${esc(dfull(sale.createdAt))} ${esc(dt(sale.createdAt))}</p>
      <p style="margin:6px 0 0">${esc(t('thType'))}: <strong>${esc(typeLabel)}</strong> · ${esc(t('rcptTotal'))}: <strong>${taka(sale.total)}</strong></p>
      ${sale.customerName ? `<p style="margin:4px 0 0">${esc(t('rcptCustomer'))}: ${esc(sale.customerName)}</p>` : ''}
      ${sale.sellerName ? `<p style="margin:4px 0 0">${esc(t('rcptSeller'))}: ${esc(sale.sellerName)}</p>` : ''}
      <div class="form-actions">
        <button class="btn btn-blue" id="sr-print-btn">${esc(t('receiptTitle'))}</button>
      </div>`);
    $('#sr-print-btn').addEventListener('click', () => window.printReceipt(sale));
  } catch (err) {
    toast(terr(err), true);
  }
};

$('#scan-close').addEventListener('click', closeScanner);
$('#scan-modal').addEventListener('click', (e) => {
  if (e.target.id === 'scan-modal') closeScanner();
});

async function startScanner() {
  const video = $('#cam-video');
  const status = $('#cam-status');
  const handleCode = async (code) => {
    status.textContent = t('scanFound', { code });
    beep();
    if (scanCallback) {
      const cb = scanCallback;
      scanCallback = null;
      cb(code);
      toast(t('scanFound', { code }));
      setTimeout(closeScanner, 450);
    } else {
      await scanToCart(code);
      toast(t('scanFound', { code }));
      setTimeout(closeScanner, 450);
    }
  };
  try {
    if ('BarcodeDetector' in window) {
      let detector;
      try {
        detector = new window.BarcodeDetector({
          formats: ['code_128', 'code_39', 'ean_13', 'ean_8', 'upc_a', 'upc_e', 'itf', 'qr_code', 'data_matrix', 'pdf417']
        });
      } catch (e1) {
        detector = new window.BarcodeDetector();
      }
      scanStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' }
      });
      video.srcObject = scanStream;
      await video.play();
      status.textContent = t('scanAim');
      scanLoopRunning = true;
      const tick = async () => {
        if (!scanLoopRunning) return;
        try {
          const codes = await detector.detect(video);
          if (codes.length > 0) {
            if (codes[0].rawValue !== scanHeld) {
              scanHeld = codes[0].rawValue;
              await handleCode(scanHeld);
            }
          } else {
            scanHeld = '';
          }
        } catch (err) { /* ignore frame errors */ }
        scanTimer = setTimeout(tick, 350);
      };
      tick();
    } else if (window.ZXing) {
      status.textContent = t('scanStarting');
      scanZxing = new window.ZXing.BrowserMultiFormatReader();
      scanZxingControls = await scanZxing.decodeFromVideoDevice(null, video, (result) => {
        if (!scanLoopRunning) return;
        const code = result ? result.getText() : '';
        if (!code) scanHeld = '';
        else if (code !== scanHeld) { scanHeld = code; handleCode(code); }
      });
      scanLoopRunning = true;
      status.textContent = t('scanAim');
    } else {
      status.textContent = t('scanUnsupported');
    }
  } catch (err) {
    status.textContent = t('scanCamFail', { msg: err.message });
  }
}

function stopScanner() {
  scanLoopRunning = false;
  scanHeld = '';
  if (scanTimer) { clearTimeout(scanTimer); scanTimer = null; }
  if (scanZxing) {
    try { if (scanZxingControls) scanZxingControls.stop(); } catch (err) { /* ignore */ }
    scanZxing = null;
    scanZxingControls = null;
  }
  if (scanStream) {
    scanStream.getTracks().forEach((t2) => t2.stop());
    scanStream = null;
  }
}

function beep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = 1000;
    gain.gain.value = 0.1;
    osc.start();
    osc.stop(ctx.currentTime + 0.12);
  } catch (err) { /* শব্দ না হলে সমস্যা নেই */ }
}

/* ---------------- মোডাল ---------------- */

function openModal(html) {
  closeModal();
  const wrap = document.createElement('div');
  wrap.className = 'modal';
  wrap.id = 'dynamic-modal';
  const m3 = html.match(/^\s*<h3>[\s\S]*?<\/h3>/);
  let head;
  if (m3) {
    head = `<div class="modal-head">${m3[0]}<button class="modal-close" id="dyn-close">✕</button></div>`;
    html = html.slice(m3[0].length);
  } else {
    head = `<div class="modal-head"><span></span><button class="modal-close" id="dyn-close">✕</button></div>`;
  }
  wrap.innerHTML = `<div class="modal-card">${head}${html}</div>`;
  wrap.addEventListener('click', (e) => {
    if (e.target === wrap) closeModal();
  });
  document.body.appendChild(wrap);
  $('#dyn-close').addEventListener('click', closeModal);
}

function closeModal() {
  const m = $('#dynamic-modal');
  if (m) m.remove();
}

/* ---------------- থিম (ডার্ক/লাইট) ---------------- */

function applyTheme() {
  const light = localStorage.getItem('nexora_theme') === 'light';
  document.documentElement.classList.toggle('light', light);
  const label = light ? t('themeDark') : t('themeLight');
  for (const id of ['#theme-toggle', '#theme-login']) {
    const b = $(id);
    if (b) {
      b.textContent = light ? '🌙' : '☀️';
      b.title = label;
    }
  }
}

window.toggleTheme = () => {
  const isLight = localStorage.getItem('nexora_theme') === 'light';
  localStorage.setItem('nexora_theme', isLight ? 'dark' : 'light');
  applyTheme();
};

/* ---------------- শুরু ---------------- */

$('#login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const username = $('#login-username').value.trim();
  const password = $('#login-password').value;
  const errEl = $('#login-error');
  errEl.classList.add('hidden');
  try {
    const data = await api('/api/login', { method: 'POST', body: { username, password } });
    localStorage.setItem('nexora_token', data.token);
    me = { username: data.user.username, role: data.user.role, shopId: data.user.shopId };
    await checkSession();
  } catch (err) {
    errEl.textContent = terr(err);
    errEl.classList.remove('hidden');
  }
});

$('#logout-btn').addEventListener('click', logout);

/* ---------------- পাসওয়ার্ড চোখ-আইকন (সব পাসওয়ার্ড ফিল্ডে স্বয়ংক্রিয়) ---------------- */
function pwEnhance() {
  document.querySelectorAll('input[type="password"]').forEach((inp) => {
    if (inp.dataset.pwEye) return;
    inp.dataset.pwEye = '1';
    const wrap = document.createElement('span');
    wrap.className = 'pw-wrap';
    inp.parentNode.insertBefore(wrap, inp);
    wrap.appendChild(inp);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pw-eye';
    btn.setAttribute('aria-label', 'show / hide password');
    btn.tabIndex = -1;
    btn.textContent = '\uD83D\uDC41\uFE0F'; // 👁️ = এখন ডট (চাপ দিলে দেখা যাবে)
    btn.onclick = () => {
      const show = inp.type === 'password';
      inp.type = show ? 'text' : 'password';
      btn.textContent = show ? '\uD83D\uDE48' : '\uD83D\uDC41\uFE0F';
    };
    wrap.appendChild(btn);
  });
}
window.pwEnhance = pwEnhance;
const pwObserver = new MutationObserver(() => pwEnhance());

pwEnhance();
pwObserver.observe(document.body, { childList: true, subtree: true });
applyTheme();
checkSession();
