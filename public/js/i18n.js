'use strict';

/* ---------------- ভাষা সেটিংস ---------------- */

const I18N = {
  bn: {
    brandNexora: 'নেক্সোরা',
    brandSME: 'এসএমই',
    loginSubtitle: 'ছোট ব্যবসার বিক্রি, স্টক ও বাকি খাতা',
    username: 'ইউজারনেম',
    password: 'পাসওয়ার্ড',
    loginBtn: 'লগইন',
    logout: 'লগআউট',
    contactCompany: 'নেক্সোরা টেকনোলজিস',
    callWhatsapp: '(কল ও WhatsApp)',
    ownerPanel: 'ওনার কন্ট্রোল প্যানেল',
    loading: 'লোড হচ্ছে…',

    navShops: '🏪 দোকান তালিকা',
    navNewShop: '➕ নতুন দোকান',
    navDashboard: '📊 ড্যাশবোর্ড',
    navPos: '🛒 বিক্রি',
    navProducts: '📦 স্টক',
    navCustomers: '👥 বাকি খাতা',
    navSales: '🧾 বিক্রির তালিকা',

    shopsTitle: '🏪 দোকান তালিকা',
    shopsCount: '🏪 দোকান তালিকা ({n})',
    newShopBtn: '➕ নতুন দোকান খুলুন',
    noShops: 'এখনো কোনো দোকান যোগ করা হয়নি।',
    thShopName: 'দোকানের নাম',
    thPhone: 'ফোন',
    thUsername: 'ইউজারনেম',
    thStatus: 'অবস্থা',
    thDate: 'যোগ তারিখ',
    thActions: 'কাজ',
    activeBadge: 'অ্যাক্টিভ',
    inactiveBadge: 'ডিঅ্যাক্টিভ',
    btnActivate: 'অ্যাক্টিভ',
    btnDeactivate: 'ডিঅ্যাক্টিভ',
    btnCredentials: '🔑 ইউজার/পাসওয়ার্ড',
    btnDelete: 'মুছুন',
    newShopTitle: '➕ নতুন দোকান যোগ করুন',
    shopName: 'দোকানের নাম',
    shopNamePh: 'যেমন: রহমান স্টোর',
    shopPhone: 'দোকানের ফোন',
    shopAddress: 'ঠিকানা',
    addressPh: 'যেমন: বাজার রোড, ঢাকা',
    loginUsername: 'লগইন ইউজারনেম',
    loginPassword: 'লগইন পাসওয়ার্ড',
    createShopBtn: 'দোকান তৈরি করুন',
    newShopHint: 'দোকান তৈরি হওয়ার সাথে সাথেই অ্যাক্টিভ হবে এবং দোকানি এই ইউজারনেম-পাসওয়ার্ড দিয়ে ঢুকতে পারবেন।',
    shopCreatedToast: 'দোকান তৈরি হয়েছে ✅',
    shopActivated: '"{name}" এখন অ্যাক্টিভ',
    shopDeactivated: '"{name}" এখন ডিঅ্যাক্টিভ',
    credsTitle: '🔑 ইউজারনেম ও পাসওয়ার্ড দিন',
    saveBtn: 'সংরক্ষণ করুন',
    credUpdatedToast: 'ইউজারনেম ও পাসওয়ার্ড আপডেট হয়েছে',
    deleteShopConfirm: '"{name}" দোকান ও তার সব তথ্য মুছে যাবে। নিশ্চিত?',
    shopDeletedToast: 'দোকান মুছে ফেলা হয়েছে',
    loginLinkCard: '🔗 দোকানিদের লগইন লিংক',
    loginLinkText: 'সব দোকানি এই একই লিংকে ঢুকবে — নিজের ইউজারনেম ও পাসওয়ার্ড দিয়ে:',
    loginLinkHint: 'নতুন দোকান খোলার পর টেবিলের "📤 শেয়ার" বাটনে চাপুন — লিংক, ইউজারনেম ও পাসওয়ার্ড একসাথে কপি করে WhatsApp/SMS-এ পাঠিয়ে দিতে পারবেন।',
    copyBtn: '📋 কপি',
    copiedToast: 'কপি হয়েছে ✅',
    backupBtn: '⬇️ ব্যাকআপ',
    backupToast: 'ব্যাকআপ ফাইল ডাউনলোড হচ্ছে 📥',
    receiptTitle: 'রিসিট প্রিন্ট',
    btPrintBtn: '📶 ব্লুটুথ প্রিন্টার',
    browserPrintBtn: '🖨️ প্রিন্ট / সেভ',
    closeNoPrint: 'বন্ধ করুন',
    printerWidth: 'প্রিন্টারের সাইজ',
    rcpt58: '৫৮ মিমি (ছোট)',
    rcpt80: '৮০ মিমি (বড়)',
    btNotSupported: 'এই ব্রাউজারে ব্লুটুথ সাপোর্ট নেই — Chrome (Android/কম্পিউটার) ব্যবহার করুন',
    btConnecting: 'প্রিন্টার খোঁজা হচ্ছে…',
    btDone: 'রিসিট প্রিন্ট হয়েছে ✅',
    btFail: 'প্রিন্ট হয়নি: {msg}',
    btNoPrinter: 'প্রিন্টার পাওয়া যায়নি — প্রিন্টারের ব্লুটুথ অন আছে কিনা দেখুন',
    rcptNo: 'রসিদ নং',
    rcptTotal: 'মোট',
    rcptCash: 'নগদ বিক্রি',
    rcptDue: 'বাকি',
    rcptCustomer: 'ক্রেতা',
    rcptThanks: 'ধন্যবাদ! আবার আসবেন',
    reprintBtn: '🧾 রিসিট',
    btnShare: '📤 শেয়ার',
    shareTitle: '📤 "{name}" এর লগইন তথ্য পাঠান',
    shareHint: 'নিচের তথ্য কপি করে WhatsApp বা SMS-এ পাঠিয়ে দিন:',
    shareCopyAll: '📋 সব কপি করুন',
    shareDoneHint: 'দোকানি লিংকে ঢুকে এই ইউজারনেম-পাসওয়ার্ড দিয়ে লগইন করবে।',
    shareExistingPassword: '(আগেরটাই কাজ করবে; ভুলে গেলে 🔑 বাটন দিয়ে নতুন দিন)',
    shareMessage: 'নেক্সোরা এসএমই — লগইন\nলিংক: {link}\nইউজারনেম: {username}\nপাসওয়ার্ড: {password}',

    todaySales: 'আজকের মোট বিক্রি',
    todayProfit: 'আজকের লাভ',
    todayCash: 'আজ নগদ বিক্রি',
    todayDueSale: 'আজ বাকি বিক্রি',
    totalDue: 'মোট বাকি (পাওনা)',
    monthSales: 'এই মাসের বিক্রি',
    monthProfit: 'এই মাসের লাভ',
    stockValue: 'স্টকের মূল্য',
    dashExpense: 'আজকের খরচ',
    dashNetProfit: 'নিট লাভ (মাস)',
    navExpenses: '💸 খরচ',
    expenseTitle: 'খরচ যোগ করুন',
    expenseNote: 'খরচের বিবরণ',
    expenseNotePh: 'যেমন: দোকান ভাড়া, বিদ্যুৎ বিল, পরিবহন…',
    expenseAmount: 'খরচের পরিমাণ',
    expenseAddBtn: '➕ খরচ যোগ করুন',
    expenseAddedToast: 'খরচ যোগ হয়েছে ✅',
    expenseListTitle: 'এই মাসের খরচ',
    noExpenses: 'এই মাসে এখনো কোনো খরচ নেই।',
    expenseDeleteToast: 'খরচ মুছে ফেলা হয়েছে',
    lowStockBadge: 'কম',
    outOfStockBadge: 'শেষ',
    lowStockThreshold: 'লো-স্টক লেভেল',
    lowStockThresholdPh: 'ডিফল্ট: ৫',
    payMethodLabel: 'পেমেন্ট মেথড',
    methodCash: 'নগদ (ক্যাশ)',
    methodBkash: 'বিকাশ',
    methodNagad: 'নগদ (মোবাইল)',
    methodBank: 'ব্যাংক',
    returnBtn: '↩️ ফেরত',
    returnedBadge: 'ফেরত',
    returnConfirm: 'এই বিক্রিটা কি ফেরত নিশ্চিত করবেন? প্রোডাক্ট স্টকে ফেরত যোগ হবে।',
    returnDoneToast: 'বিক্রি ফেরত হয়েছে, স্টকে যোগ হয়েছে ↩️',
    csvBtn: '⬇️ CSV',
    csvToast: 'CSV ফাইল ডাউনলোড হচ্ছে 📄',
    qaNewSale: 'নতুন বিক্রি',
    qaNewStock: 'নতুন স্টক',
    qaNewCustomer: 'নতুন ক্রেতা',
    qaReports: 'রিপোর্ট',
    todayLabel: 'আজ',
    ledgerBtn: '📖 লেজার',
    ledgerTitle: 'বাকির হিসাব — {name}',
    ledgerDue: 'বাকি',
    ledgerPay: 'জমা (পরিশোধ)',
    thDate: 'তারিখ',
    noLedger: 'কোনো লেনদেন নেই',
    countSummary: '{p} প্রোডাক্ট, {c} কাস্টমার',
    lowStockTitle: '⚠️ কম স্টকের প্রোডাক্ট (৫-এর নিচে)',
    noLowStock: 'সব প্রোডাক্টের স্টক ভালো আছে।',
    bestSellersTitle: '🏆 সবচেয়ে বেশি বিক্রি হওয়া প্রোডাক্ট',
    noSalesYet: 'এখনো বিক্রি হয়নি।',
    recentPaymentsTitle: '💰 সাম্প্রতিক বাকি পরিশোধ',
    noPayments: 'এখনো কোনো বাকি পরিশোধ হয়নি।',

    thName: 'নাম',
    thQty: 'পরিমাণ',
    thAmount: 'টাকা',
    thStock: 'স্টক',
    thCustomer: 'কাস্টমার',
    thTime: 'সময়',

    newSaleTitle: '🛒 নতুন বিক্রি',
    barcodePh: 'বারকোড স্ক্যান করুন বা লিখুন (Enter)',
    scannerBtn: '📷 স্ক্যানার',
    findProductLabel: 'প্রোডাক্ট খুঁজুন',
    searchPh: 'নাম বা বারকোড দিয়ে খুঁজুন',
    noProductsFound: 'কোনো প্রোডাক্ট পাওয়া যায়নি।',
    cartTitle: '🧾 কার্ট',
    cartEmpty: 'কার্ট খালি — প্রোডাক্ট যোগ করুন',
    totalLabel: 'মোট',
    cashSale: '💵 নগদ বিক্রি',
    dueSale: '📋 বাকি বিক্রি',
    customerNameLabel: 'কাস্টমারের নাম',
    customerNamePh: 'কাস্টমারের নাম',
    customerPhoneLabel: 'কাস্টমারের নাম্বার',
    phonePh: '01XXXXXXXXX',
    finishSale: '✅ বিক্রি সম্পন্ন করুন',
    saleDoneCash: 'বিক্রি সম্পন্ন ✅ মোট: {total} (নগদ আদায়)',
    saleDoneDue: 'বিক্রি সম্পন্ন ✅ মোট: {total} ({name} এর বাকিতে যোগ হয়েছে)',
    stockLabel: 'স্টক:',
    barcodeNotFound: 'এই বারকোডের প্রোডাক্ট পাওয়া যায়নি',
    scanTitle: 'বারকোড স্ক্যান করুন',
    scanTitleProduct: 'প্রোডাক্টের বারকোড স্ক্যান করুন',
    scanBuiltinYes: '✅ এই ডিভাইসে ইনবিল্ট স্ক্যানার আছে — নিচের ক্যামেরা দিয়ে সরাসরি স্ক্যান করতে পারবেন',
    scanBuiltinNo: 'এই ডিভাইসে ইনবিল্ট স্ক্যানার নেই — উপরের QR কোডটা মোবাইল দিয়ে স্ক্যান করুন, মোবাইলের ক্যামেরাই স্ক্যানার হয়ে যাবে',
    scanStarting: 'ক্যামেরা চালু হচ্ছে…',
    scanHint: 'ক্যামেরা না চললে USB বারকোড স্ক্যানারও ব্যবহার করা যাবে — স্ক্যান করলেই ঢুকবে।',
    scanAim: 'ক্যামেরায় বারকোড ধরুন…',
    scanFound: 'পাওয়া গেছে: {code}',
    scanAimAgain: 'আরেকটি বারকোড ধরুন…',
    scanUnsupported: 'এই ব্রাউজারে ক্যামেরা স্ক্যানিং সাপোর্ট নেই। উপরের "মোবাইল দিয়ে স্ক্যান" ব্যবহার করুন — মোবাইলের ক্যামেরাই স্ক্যানার হবে।',
    scanCamFail: 'ক্যামেরা চালু করা যায়নি: {msg}',
    scanOrDivider: '— অথবা এই কম্পিউটারের ক্যামেরা দিয়ে —',
    mobileScanBtn: '📱 মোবাইল দিয়ে স্ক্যান করুন',
    mobileScanDesc: 'আপনার মোবাইলটাই স্ক্যানার হবে — মোবাইল দিয়ে নিচের QR কোডটা স্ক্যান করুন (বা লিংকটা পাঠান)। মোবাইলে স্ক্যান হওয়া বারকোড সাথে সাথে এখানে এসে জমা হবে।',
    mobileScanStop: '⏹ মোবাইল স্ক্যান বন্ধ করুন',
    mobileScanStarting: 'মোবাইলের জন্য লিংক তৈরি হচ্ছে…',
    mobileScanWaiting: 'মোবাইল দিয়ে QR কোডটি স্ক্যান করুন (কিংবা লিংকটা পাঠান) — মোবাইলে স্ক্যান হওয়া বারকোড এখানেই এসে জমা হবে।',
    mobileScanConnected: '✅ মোবাইল কানেক্টেড — মোবাইলে বারকোড স্ক্যান করুন',
    mobileScanOpen: 'মোবাইলে খুলতে: লিংক কপি করে পাঠান',
    mobileScanClosed: 'মোবাইল স্ক্যান বন্ধ হয়েছে',

    addProductTitle: '➕ নতুন প্রোডাক্ট যোগ করুন',
    productName: 'প্রোডাক্টের নাম',
    productNamePh: 'যেমন: আতা চাল ১ কেজি',
    barcodeLabel: 'বারকোড',
    scanBtnSmall: '📷 স্ক্যান',
    buyPrice: 'কেনা দাম (প্রতি {unit})',
    sellPrice: 'বিক্রির দাম (প্রতি {unit})',
    stockQty: 'স্টক (পরিমাণ)',
    unitLabel: 'বিক্রির একক (ছোট একক)',
    unitPh: 'যেমন: পিস, শলাকা, কেজি',
    packSizeLabel: '১ বারকোডে কত {unit} (প্যাক সাইজ)',
    packSizePh: 'যেমন: সিগারেট ২০, সাধারণত ১',
    stockPacksLabel: 'স্টক (কত প্যাকেট/বান্ডিল)',
    unitBase: 'পিস',
    unitPack: 'প্যাকেট ({n} পিস)',
    stockApprox: '≈ {packs} প্যাক',
    packPriceHint: 'প্যাকেট = {price}',
    addProductBtn: 'প্রোডাক্ট যোগ করুন',
    productListCount: '📦 প্রোডাক্ট তালিকা ({n})',
    searchSmall: 'খুঁজুন…',
    thBarcode: 'বারকোড',
    thBuyPrice: 'কেনা দাম',
    thSellPrice: 'বিক্রির দাম',
    addStockBtn: 'স্টক +',
    productAddedToast: 'প্রোডাক্ট যোগ হয়েছে ✅',
    stockUpdatedToast: 'স্টক আপডেট হয়েছে ✅',
    deletedToast: 'মুছে ফেলা হয়েছে',
    deleteProductConfirm: 'প্রোডাক্টটি মুছে ফেলবেন?',
    stockModalTitle: '📦 "{name}" এ স্টক যোগ করুন',
    currentStockLabel: 'বর্তমান স্টক: {n}',
    stockEnterLabel: 'যত পিস ঢুকেছে সেটা লিখুন',
    addToStockBtn: 'যোগ করুন',
    noProducts: 'কোনো প্রোডাক্ট নেই।',

    newCustomerTitle: '➕ নতুন কাস্টমার',
    customerListCount: '👥 কাস্টমার তালিকা ({n})',
    customerSearchPh: 'নাম বা নাম্বার খুঁজুন…',
    numberLabel: 'নাম্বার',
    dueLabel: 'বাকি',
    clearBadge: 'ক্লিয়ার',
    advanceBadge: 'অগ্রিম {n}',
    payDueBtn: '💰 বাকি আদায়',
    customerAddedToast: 'কাস্টমার যোগ হয়েছে ✅',
    noCustomers: 'কোনো কাস্টমার নেই।',
    payModalTitle: '💰 "{name}" এর বাকি পরিশোধ',
    currentDueLabel: 'বর্তমান বাকি:',
    depositLabel: 'যত টাকা জমা দিলো সেটা লিখুন',
    takePaymentBtn: 'পরিশোধ নিন',
    paidToast: '{amount} আদায় হয়েছে ✅ এখন বাকি: {due}',

    salesTitle: '🧾 গত ৭ দিনের বিক্রি ({n} টি বিল)',
    noSalesRange: 'এই সময়ে কোনো বিক্রি হয়নি।',
    thProducts: 'প্রোডাক্ট',
    thTotal: 'মোট',
    thType: 'ধরন',
    thProfit: 'লাভ',
    cashBadge: 'নগদ',
    dueBadge: 'বাকি — {name}',

    err: {
      UNAUTH: 'অনুগ্রহ করে আবার লগইন করুন',
      ACCOUNT_DISABLED: 'এই অ্যাকাউন্ট নিষ্ক্রিয় করা হয়েছে',
      NO_PERMISSION: 'এই কাজের অনুমতি নেই',
      ALREADY_RETURNED: 'এই বিক্রিটা আগেই ফেরত হয়েছে',
      SHOP_INACTIVE: 'আপনার দোকান বর্তমানে নিষ্ক্রিয়। নেক্সোরা সাপোর্টের সাথে যোগাযোগ করুন।',
      BAD_LOGIN: 'ইউজারনেম বা পাসওয়ার্ড ভুল',
      NEED_SHOP_NAME: 'দোকানের নাম দিন',
      NEED_USERNAME: 'ইউজারনেম দিন',
      SHORT_PASSWORD: 'পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে',
      USERNAME_TAKEN: 'এই ইউজারনেম আগে থেকেই আছে',
      SHOP_NOT_FOUND: 'দোকান পাওয়া যায়নি',
      NEED_PRODUCT_NAME: 'প্রোডাক্টের নাম দিন',
      BARCODE_TAKEN: 'এই বারকোড আগে থেকেই আছে',
      PRODUCT_NOT_FOUND: 'প্রোডাক্ট পাওয়া যায়নি',
      NEED_CUSTOMER_NAME: 'কাস্টমারের নাম দিন',
      CUSTOMER_NOT_FOUND: 'কাস্টমার পাওয়া যায়নি',
      BAD_AMOUNT: 'সঠিক পরিমাণ টাকা লিখুন',
      NO_ITEMS: 'অন্তত একটি প্রোডাক্ট যোগ করুন',
      NEED_DUE_CUSTOMER: 'বাকি বিক্রির জন্য কাস্টমারের নাম দিন',
      OUT_OF_STOCK: '"{name}" এর স্টক যথেষ্ট নেই (স্টকে আছে: {stock})',
      BAD_QTY: 'সঠিক পরিমাণ দিন',
      NOT_FOUND: 'রিকোয়েস্ট পাওয়া যায়নি',
      BODY_LARGE: 'রিকোয়েস্ট খুব বড়',
      BAD_JSON: 'ভুল ডেটা ফরম্যাট',
      SERVER_ERROR: 'সার্ভারে সমস্যা হয়েছে',
      SCAN_SESSION_GONE: 'স্ক্যান সেশনের মেয়াদ শেষ — আবার চালু করুন'
    }
  },

  en: {
    brandNexora: 'NEXORA',
    brandSME: 'SME',
    loginSubtitle: 'Sales, stock & credit book for small businesses',
    username: 'Username',
    password: 'Password',
    loginBtn: 'Login',
    logout: 'Logout',
    contactCompany: 'Nexora Technologies',
    callWhatsapp: '(Call & WhatsApp)',
    ownerPanel: 'Owner Control Panel',
    loading: 'Loading…',

    navShops: '🏪 Shops',
    navNewShop: '➕ New Shop',
    navDashboard: '📊 Dashboard',
    navPos: '🛒 POS',
    navProducts: '📦 Stock',
    navCustomers: '👥 Credit Book',
    navSales: '🧾 Sales History',

    shopsTitle: '🏪 Shops',
    shopsCount: '🏪 Shops ({n})',
    newShopBtn: '➕ Open New Shop',
    noShops: 'No shops added yet.',
    thShopName: 'Shop name',
    thPhone: 'Phone',
    thUsername: 'Username',
    thStatus: 'Status',
    thDate: 'Added on',
    thActions: 'Actions',
    activeBadge: 'Active',
    inactiveBadge: 'Inactive',
    btnActivate: 'Activate',
    btnDeactivate: 'Deactivate',
    btnCredentials: '🔑 User/Password',
    btnDelete: 'Delete',
    newShopTitle: '➕ Add New Shop',
    shopName: 'Shop name',
    shopNamePh: 'e.g. Rahman Store',
    shopPhone: 'Shop phone',
    shopAddress: 'Address',
    addressPh: 'e.g. Bazar Road, Dhaka',
    loginUsername: 'Login username',
    loginPassword: 'Login password',
    createShopBtn: 'Create Shop',
    newShopHint: 'The shop becomes active immediately — the shopkeeper can log in with this username and password.',
    shopCreatedToast: 'Shop created ✅',
    shopActivated: '"{name}" is now active',
    shopDeactivated: '"{name}" is now inactive',
    credsTitle: '🔑 Set Username & Password',
    saveBtn: 'Save',
    credUpdatedToast: 'Username & password updated',
    deleteShopConfirm: '"{name}" shop and all its data will be deleted. Are you sure?',
    shopDeletedToast: 'Shop deleted',
    loginLinkCard: '🔗 Shop login link',
    loginLinkText: 'All shopkeepers use this same link — with their own username and password:',
    loginLinkHint: 'After opening a new shop, press the "📤 Share" button in the table — copy the link, username and password together and send them via WhatsApp/SMS.',
    copyBtn: '📋 Copy',
    copiedToast: 'Copied ✅',
    backupBtn: '⬇️ Backup',
    backupToast: 'Backup file downloading 📥',
    receiptTitle: 'Print receipt',
    btPrintBtn: '📶 Bluetooth printer',
    browserPrintBtn: '🖨️ Print / Save',
    closeNoPrint: 'Close',
    printerWidth: 'Printer width',
    rcpt58: '58 mm (small)',
    rcpt80: '80 mm (large)',
    btNotSupported: 'Bluetooth not supported in this browser — use Chrome (Android/desktop)',
    btConnecting: 'Looking for printer…',
    btDone: 'Receipt printed ✅',
    btFail: 'Print failed: {msg}',
    btNoPrinter: 'Printer not found — make sure its Bluetooth is on',
    rcptNo: 'Receipt no',
    rcptTotal: 'Total',
    rcptCash: 'Cash sale',
    rcptDue: 'Due',
    rcptCustomer: 'Customer',
    rcptThanks: 'Thank you! Please come again',
    reprintBtn: '🧾 Receipt',
    btnShare: '📤 Share',
    shareTitle: '📤 Send login details for "{name}"',
    shareHint: 'Copy the details below and send via WhatsApp or SMS:',
    shareCopyAll: '📋 Copy all',
    shareDoneHint: 'The shopkeeper opens the link and logs in with this username and password.',
    shareExistingPassword: '(the existing one still works; set a new one with 🔑 if forgotten)',
    shareMessage: 'Nexora SME — Login\nLink: {link}\nUsername: {username}\nPassword: {password}',

    todaySales: "Today's total sales",
    todayProfit: "Today's profit",
    todayCash: "Today's cash sales",
    todayDueSale: "Today's credit sales",
    totalDue: 'Total outstanding dues',
    monthSales: "This month's sales",
    monthProfit: "This month's profit",
    stockValue: 'Stock value',
    dashExpense: "Today's expenses",
    dashNetProfit: 'Net profit (month)',
    navExpenses: '💸 Expenses',
    expenseTitle: 'Add expense',
    expenseNote: 'Description',
    expenseNotePh: 'e.g. shop rent, electricity bill, transport…',
    expenseAmount: 'Amount',
    expenseAddBtn: '➕ Add expense',
    expenseAddedToast: 'Expense added ✅',
    expenseListTitle: "This month's expenses",
    noExpenses: 'No expenses recorded this month yet.',
    expenseDeleteToast: 'Expense deleted',
    lowStockBadge: 'Low',
    outOfStockBadge: 'Out',
    lowStockThreshold: 'Low-stock level',
    lowStockThresholdPh: 'Default: 5',
    payMethodLabel: 'Payment method',
    methodCash: 'Cash',
    methodBkash: 'bKash',
    methodNagad: 'Nagad',
    methodBank: 'Bank',
    returnBtn: '↩️ Return',
    returnedBadge: 'Returned',
    returnConfirm: 'Return this sale? Products will be added back to stock.',
    returnDoneToast: 'Sale returned, stock restored ↩️',
    csvBtn: '⬇️ CSV',
    csvToast: 'CSV file downloading 📄',
    qaNewSale: 'New Sale',
    qaNewStock: 'New Stock',
    qaNewCustomer: 'New Customer',
    qaReports: 'Reports',
    todayLabel: 'Today',
    ledgerBtn: '📖 Ledger',
    ledgerTitle: 'Due ledger — {name}',
    ledgerDue: 'Due',
    ledgerPay: 'Payment',
    thDate: 'Date',
    noLedger: 'No transactions yet',
    countSummary: '{p} products, {c} customers',
    lowStockTitle: '⚠️ Low stock products (below 5)',
    noLowStock: 'All products have healthy stock.',
    bestSellersTitle: '🏆 Best-selling products',
    noSalesYet: 'No sales yet.',
    recentPaymentsTitle: '💰 Recent due payments',
    noPayments: 'No due payments yet.',

    thName: 'Name',
    thQty: 'Qty',
    thAmount: 'Amount',
    thStock: 'Stock',
    thCustomer: 'Customer',
    thTime: 'Time',

    newSaleTitle: '🛒 New Sale',
    barcodePh: 'Scan or type barcode (Enter)',
    scannerBtn: '📷 Scanner',
    findProductLabel: 'Find product',
    searchPh: 'Search by name or barcode',
    noProductsFound: 'No products found.',
    cartTitle: '🧾 Cart',
    cartEmpty: 'Cart is empty — add products',
    totalLabel: 'Total',
    cashSale: '💵 Cash Sale',
    dueSale: '📋 Credit Sale',
    customerNameLabel: 'Customer name',
    customerNamePh: 'Customer name',
    customerPhoneLabel: 'Customer phone',
    phonePh: '01XXXXXXXXX',
    finishSale: '✅ Complete Sale',
    saleDoneCash: 'Sale completed ✅ Total: {total} (cash received)',
    saleDoneDue: 'Sale completed ✅ Total: {total} (added to {name}\'s dues)',
    stockLabel: 'Stock:',
    barcodeNotFound: 'No product with this barcode',
    scanTitle: 'Scan Barcode',
    scanTitleProduct: 'Scan the product barcode',
    scanBuiltinYes: '✅ This device has a built-in scanner — the camera below is ready to scan directly',
    scanBuiltinNo: 'No built-in scanner on this device — scan the QR code above with your phone and its camera becomes the scanner',
    scanStarting: 'Starting camera…',
    scanHint: 'If the camera does not work, a USB barcode scanner also works — it types like a keyboard.',
    scanAim: 'Point the camera at the barcode…',
    scanFound: 'Found: {code}',
    scanAimAgain: 'Scan another barcode…',
    scanUnsupported: 'Camera scanning is not supported in this browser. Use "Scan with your phone" above — your phone becomes the scanner.',
    scanCamFail: 'Could not start camera: {msg}',
    scanOrDivider: '— or this computer’s camera —',
    mobileScanBtn: '📱 Scan with your phone',
    mobileScanDesc: 'Your phone becomes the scanner — scan the QR code below with your phone (or send the link). Barcodes scanned on the phone arrive here instantly.',
    mobileScanStop: '⏹ Stop phone scanner',
    mobileScanStarting: 'Creating the link for your phone…',
    mobileScanWaiting: 'Scan the QR code with your phone (or send the link) — barcodes scanned on the phone will arrive here instantly.',
    mobileScanConnected: '✅ Phone connected — scan barcodes on the phone',
    mobileScanOpen: 'To open on the phone: copy the link and send it',
    mobileScanClosed: 'Phone scanner stopped',

    addProductTitle: '➕ Add New Product',
    productName: 'Product name',
    productNamePh: 'e.g. Rice 1 kg',
    barcodeLabel: 'Barcode',
    scanBtnSmall: '📷 Scan',
    buyPrice: 'Purchase price (per {unit})',
    sellPrice: 'Selling price (per {unit})',
    stockQty: 'Stock (quantity)',
    unitLabel: 'Selling unit (small unit)',
    unitPh: 'e.g. piece, stick, kg',
    packSizeLabel: '{unit} per barcode (pack size)',
    packSizePh: 'e.g. cigarettes 20, usually 1',
    stockPacksLabel: 'Stock (number of packs/bundles)',
    unitBase: 'Piece(s)',
    unitPack: 'Pack ({n} pcs)',
    stockApprox: '≈ {packs} packs',
    packPriceHint: 'Pack = {price}',
    addProductBtn: 'Add Product',
    productListCount: '📦 Products ({n})',
    searchSmall: 'Search…',
    thBarcode: 'Barcode',
    thBuyPrice: 'Buy price',
    thSellPrice: 'Sell price',
    addStockBtn: 'Stock +',
    productAddedToast: 'Product added ✅',
    stockUpdatedToast: 'Stock updated ✅',
    deletedToast: 'Deleted',
    deleteProductConfirm: 'Delete this product?',
    stockModalTitle: '📦 Add stock to "{name}"',
    currentStockLabel: 'Current stock: {n}',
    stockEnterLabel: 'Enter the quantity received',
    addToStockBtn: 'Add',
    noProducts: 'No products.',

    newCustomerTitle: '➕ New Customer',
    customerListCount: '👥 Customers ({n})',
    customerSearchPh: 'Search name or number…',
    numberLabel: 'Number',
    dueLabel: 'Due',
    clearBadge: 'Clear',
    advanceBadge: 'Advance {n}',
    payDueBtn: '💰 Collect Due',
    customerAddedToast: 'Customer added ✅',
    noCustomers: 'No customers.',
    payModalTitle: '💰 Collect due from "{name}"',
    currentDueLabel: 'Current due:',
    depositLabel: 'Enter the amount paid',
    takePaymentBtn: 'Receive Payment',
    paidToast: '{amount} collected ✅ Remaining due: {due}',

    salesTitle: "🧾 Last 7 days' sales ({n} bills)",
    noSalesRange: 'No sales in this period.',
    thProducts: 'Products',
    thTotal: 'Total',
    thType: 'Type',
    thProfit: 'Profit',
    cashBadge: 'Cash',
    dueBadge: 'Due — {name}',

    err: {
      UNAUTH: 'Please log in again',
      ACCOUNT_DISABLED: 'This account has been deactivated',
      NO_PERMISSION: "You don't have permission for this action",
      ALREADY_RETURNED: 'This sale has already been returned',
      SHOP_INACTIVE: 'Your shop is currently inactive. Please contact Nexora support.',
      BAD_LOGIN: 'Wrong username or password',
      NEED_SHOP_NAME: 'Enter the shop name',
      NEED_USERNAME: 'Enter a username',
      SHORT_PASSWORD: 'Password must be at least 4 characters',
      USERNAME_TAKEN: 'This username is already taken',
      SHOP_NOT_FOUND: 'Shop not found',
      NEED_PRODUCT_NAME: 'Enter the product name',
      BARCODE_TAKEN: 'This barcode already exists',
      PRODUCT_NOT_FOUND: 'Product not found',
      NEED_CUSTOMER_NAME: "Enter the customer's name",
      CUSTOMER_NOT_FOUND: 'Customer not found',
      BAD_AMOUNT: 'Enter a valid amount',
      NO_ITEMS: 'Add at least one product',
      NEED_DUE_CUSTOMER: "Enter the customer's name for a credit sale",
      OUT_OF_STOCK: 'Not enough stock for "{name}" (stock: {stock})',
      BAD_QTY: 'Enter a valid quantity',
      NOT_FOUND: 'Request not found',
      BODY_LARGE: 'Request too large',
      BAD_JSON: 'Invalid data format',
      SERVER_ERROR: 'Server error',
      SCAN_SESSION_GONE: 'Scan session expired — start it again'
    }
  }
};

let LANG = localStorage.getItem('nexora_lang') || 'bn';

function hasKey(key) {
  const keyParts = key.split('.');
  let node = I18N[LANG];
  let fallback = I18N.bn;
  for (const part of keyParts) {
    if (!node || typeof node !== 'object' || !(part in node)) return false;
    node = node[part];
  }
  let fb = fallback;
  for (const part of keyParts) {
    if (!fb || typeof fb !== 'object' || !(part in fb)) return true;
    fb = fb[part];
  }
  return true;
}

function t(key, params) {
  const keyParts = key.split('.');
  let node = I18N[LANG];
  for (const part of keyParts) {
    if (!node || typeof node !== 'object' || !(part in node)) {
      node = I18N.bn;
      for (const p2 of keyParts) {
        if (!node || typeof node !== 'object' || !(p2 in node)) return key;
        node = node[p2];
      }
      break;
    }
    node = node[part];
  }
  let text = typeof node === 'string' ? node : key;
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      text = text.split('{' + k + '}').join(v);
    }
  }
  return text;
}

function terr(err) {
  if (err && err.message && hasKey('err.' + err.message)) {
    return t('err.' + err.message, err.params || {});
  }
  return (err && err.message) || t('err.SERVER_ERROR');
}

const fmt = (n) =>
  Number(n || 0).toLocaleString(LANG === 'bn' ? 'bn-BD' : 'en-IN', {
    maximumFractionDigits: 2
  });

const taka = (n) => '৳ ' + fmt(n);

const dt = (ts) =>
  new Date(ts).toLocaleString(LANG === 'bn' ? 'bn-BD' : 'en-GB', {
    dateStyle: 'short',
    timeStyle: 'short'
  });

const dfull = (ts) =>
  new Date(ts || Date.now()).toLocaleDateString(LANG === 'bn' ? 'bn-BD' : 'en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });

function renderLangToggles() {
  for (const containerId of ['lang-top', 'lang-login']) {
    const box = document.getElementById(containerId);
    if (!box) continue;
    box.innerHTML = '';
    for (const [code, label] of [['bn', 'বাংলা'], ['en', 'English']]) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = label;
      btn.classList.toggle('active', LANG === code);
      btn.addEventListener('click', () => setLang(code));
      box.appendChild(btn);
    }
  }
}

function applyStaticI18n() {
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  document.documentElement.lang = LANG;
}

function setLang(lang) {
  LANG = lang;
  localStorage.setItem('nexora_lang', lang);
  applyStaticI18n();
  renderLangToggles();
  if (typeof window.onLangChange === 'function') window.onLangChange();
}

applyStaticI18n();
renderLangToggles();
