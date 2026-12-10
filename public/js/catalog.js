/* নেক্সোরা এসএমই — দোকানের ধরন অনুযায়ী কমন পণ্যের তালিকা
   প্রোডাক্ট অ্যাড করার সময় নামের ঘরে ক্লিক করলেই এই আইটেমগুলো ড্রপডাউনে আসবে।
   নিজে লিখতে চাইলে সরাসরি লেখা যাবে (datalist = সাজেশন + ফ্রি টাইপিং)। */
(function () {
  'use strict';

  var C = {
    /* চা দোকান / টি স্টল / ছোট রেস্টুরেন্ট */
    tea: [
      'মিল্ক চা', 'লাল চা', 'মালাই চা', 'আদা চা', 'লেবু চা', 'ডিম চা', 'কফি', 'কোল্ড কফি',
      'সিগারেট', 'রুটি', 'পরোটা', 'সিঙাড়া', 'পুরি', 'কেক', 'বিস্কুট', 'টোস্ট বিস্কুট',
      'বাদাম', 'মুড়ি', 'চানাচুর', 'খোঁয়া', 'আইসক্রিম', 'কোমল পানীয়', 'মিনারেল ওয়াটার',
      'জিলাপি', 'পায়েস', 'সালাদ', 'চিপস', 'ললি আইস', 'গোলাপ জল', 'ম্যাচ', 'চায়ের দুধ'
    ],
    /* মুদি দোকান / কিরানা */
    grocery: [
      'চাল', 'মিনিকেট চাল', 'আতপ চাল', 'পাইকারি চাল', 'মসুর ডাল', 'মুগ ডাল', 'ছোলা', 'খেসারি ডাল',
      'সয়াবিন তেল', 'সরিষার তেল', 'ডালডা/বনস্পতি', 'আটা', 'ময়দা', 'সুজি', 'সেমাই', 'চিনি',
      'গুড়', 'লবণ', 'হলুদ গুঁড়ো', 'মরিচ গুঁড়ো', 'ধনিয়া গুঁড়ো', 'জিরা গুঁড়ো', 'গরম মসলা',
      'পাঁচ ফোড়ন', 'সরিষা বাটা', 'পিঁয়াজ', 'রসুন', 'আলু', 'ডিম', 'ঘি', 'ভিনেগার',
      'চা পাতা', 'কনডেন্সড মিল্ক', 'পাউরুটি', 'বিস্কুট', 'নুডলস', 'মুড়ি', 'খই', 'বাদাম',
      'সাবান', 'ডিটারজেন্ট পাউডার', 'শ্যাম্পু', 'টুথপেস্ট', 'টুথব্রাশ', 'নেইলপলিশ',
      'মশকারী স্প্রে', 'মোমবাতি', 'ম্যাচ', 'শৌচকাগজ', 'স্যানিটারি ন্যাপকিন'
    ],
    /* মোবাইল / ইলেকট্রনিক্স দোকান */
    mobile: [
      'মোবাইল ফোন', 'চার্জার', 'ডেটা কেবল', 'ইয়ারফোন', 'হ্যান্ডসফ্রি', 'পাওয়ার ব্যাংক',
      'মোবাইল কভার', 'গ্লাস/স্ক্রিন গার্ড', 'মেমোরি কার্ড', 'সিম কার্ড', 'রিচার্জ', 'OTP/ফ্লেক্সিলোড',
      'ব্লুটুথ স্পিকার', 'স্মার্টওয়াচ', 'অ্যাডাপ্টার', 'কার চার্জার', 'ব্যাটারি', 'মোবাইল হোল্ডার',
      'ফ্যান', 'টর্চলাইট', 'এক্সটেনশন কর্ড', 'ইউএসবি হাব', 'ওয়্যারলেস ইয়ারবাড', 'ক্যালকুলেটর'
    ],
    /* কাপড় / ফ্যাশন দোকান */
    cloth: [
      'শাড়ি', 'থ্রি পিস', 'সালোয়ার কামিজ', 'কামিজ', 'ওড়না', 'পাঞ্জাবি', 'পাঞ্জাবি প্যান্ট',
      'লুঙ্গি', 'গেঞ্জি', 'টি-শার্ট', 'শার্ট', 'প্যান্ট', 'জিন্স প্যান্ট', 'পায়জামা',
      'জামা/জাকেট', 'সোয়েটার', 'চুড়ি', 'হিজাব', 'স্কার্ফ', 'টুপি', 'মোজা', 'জুতা',
      'স্কুল ড্রেস', 'বেবি ড্রেস', 'গামছা', 'বেডশিট', 'বালিশ কভার', 'তোয়ালে', 'কম্বল'
    ],
    /* ফার্মেসি / ওষুধের দোকান (ইংরেজি নাম) */
    pharmacy: [
      'Napa 500mg', 'Ace 500mg', 'Ace Susp 100ml', 'Paracetamol 500mg',
      'Napa Extra 500+65mg', 'Tufnil 200mg', 'Flotrol 400mg', 'Diclofenac 50mg',
      'Diclofenac Gel 30g', 'Aspirin 300mg', 'Alatrol 10mg', 'Atrizin 10mg',
      'Rupatrol 10mg', 'Loratin 10mg', 'Fexofen 120mg', 'Monas 10mg',
      'Monas 5mg Susp', 'Ventolin Inhaler', 'Asthma Inhaler', 'Beclomin Inhaler',
      'Seclo 20mg', 'Nexum 20mg', 'Nexum 40mg', 'Esonix 20mg',
      'Pantonix 20mg', 'Losectil 20mg', 'Omelor 20mg', 'Maxpro 20mg',
      'Risek 20mg', 'Famotack 20mg', 'Filmet 200mg', 'Amodis 400mg',
      'Emistat 10mg', 'Motigut 10mg', 'Albendazole 400mg', 'Moxacil 500mg',
      'Amoxin 500mg', 'Amoxi-Clav 625mg', 'Zimax 500mg', 'Azyth 500mg',
      'Axam 500mg', 'Ciprocin 500mg', 'Cef-3 400mg', 'Cef-3 Susp 60ml',
      'Cefotil Plus 400mg', 'Cefotil 500mg', 'Ceftron 500mg', 'Aristophin 500mg',
      'Cefotaxime 1gm Inj', 'Ceftriaxone 1gm Inj', 'Doxin 100mg', 'Metronidazole 400mg',
      'Azithral 250mg', 'Wallamox 625mg', 'Amlodipine 5mg', 'Amdocal 5mg',
      'Bisocor 5mg', 'Telmisartan 40mg', 'Olmesartan 20mg', 'Losartan 50mg',
      'Enalapril 5mg', 'Concor 5mg', 'Atenolol 50mg', 'Nitroglycerin 0.5mg',
      'Ecapril 5mg', 'Lasix 40mg', 'Bendopress 10mg', 'Atorva 10mg',
      'Atorin 20mg', 'Rosuva 10mg', 'Fenofibrate 145mg', 'Ecosprin 75mg',
      'Clopid 75mg', 'Insulin Mixtard 30/70', 'Insulin Glargine', 'Metformin 500mg',
      'Comet 500mg', 'Sitagliptin 25mg', 'Daonil 5mg', 'Amaryl 2mg',
      'Januvia 50mg', 'Gliclazide 60mg', 'Vildagliptin 50mg', 'Lipitor 20mg',
      'Glucophage 500mg', 'ORS Saline (Packet)', 'Fimoxyclav Susp', 'Cefixime Susp 60ml',
      'Napa Susp 60ml', 'Alatrol Susp 60ml', 'Salbutamol Syrup', 'Paracetamol Suppository',
      'Vitamin B Complex', 'Bevimet Tab', 'Zincovit Tab', 'Fefol Cap',
      'Calcium + D3 Tab', 'Calbo D', 'Sunny D (Vit D3)', 'Vitamin C 500mg',
      'Zinolen Susp', 'Multivitamin Syrup', 'Cod Liver Oil Cap', 'Iron + Folic Acid Tab',
      'Fluconazole 150mg', 'Ketoconazole Shampoo', 'Clotrimazole Cream 15g', 'Fungin Cream',
      'Itraconazole 100mg', 'Betnovate Cream', 'Fucidin Cream', 'Neomycin Ointment',
      'Bepanthen Cream', 'Aloe Vera Gel', 'Eye Drop (Tobramycin)', 'Eye Drop (Moxifloxacin)',
      'Eye Drop (Timolol)', 'Refresh Tears Eye Drop', 'Ear Drop (Clotrimazole)', 'Nasal Spray (Xylometazoline)',
      'Saline Nasal Spray', 'Hydrocortisone Cream', 'Cetaphil Lotion', 'Sunscreen SPF50',
      'Savlon 100ml', 'Dettol 110ml', 'Hand Sanitizer 100ml', 'Surgical Mask (Box)',
      'Glucose D Powder', 'Bandage Roll', 'Digital Thermometer', 'Blood Pressure Machine',
      'Glucometer Strips (25)', 'Pulse Oximeter'
    ]
  };

  /* সব কমন আইটেম — একসাথে, ডুপ্লিকেট ছাড়া */
  /* বাংলাদেশের ওষুধ কম্পানী (English) — প্রোডাক্ট ফর্মে কম্পানী ড্রপডাউনের জন্য */
  window.NEXORA_PHARMA_COMPANIES = [
    'ACME Laboratories Ltd.', 'Ad-din Pharmaceuticals Ltd.', 'Advanced Chemical Industries PLC.',
    'Aexim Pharmaceuticals Ltd.', 'Al-Madina Pharmaceuticals Ltd.', 'Albion Laboratories Limited',
    'Albion Specialized Pharma Limited', 'Alco Pharma Ltd.', 'Alien Pharma',
    'Alkad Laboratories', 'Allied Pharmaceuticals Ltd.', 'Ambee Pharmaceuticals PLC.',
    'Amico Laboratories Ltd.', 'Amulet Pharmaceuticals Ltd.', 'APC Pharma Ltd.',
    'Apex Pharma Ltd.', 'Apollo Pharmaceutical Ltd.', 'AqVida bangladesh',
    'Arges Life Science Limited', 'Aristopharma Ltd.', 'Army Pharma Limited',
    'Asiatic Laboratories Ltd.', 'Astra Biopharmaceuticals Ltd.', 'Avarox Pharmaceuticals Ltd.',
    'Aztec Pharmaceuticals Ltd.', 'Beacon Pharmaceuticals PLC.', 'Beauty Formulas',
    'Becton Dickinson', 'Belsen Pharmaceuticals Ltd.', 'Bengal drugs Ltd.',
    'Benham Pharmaceuticals Ltd.', 'Beximco Pharmaceuticals PLC.', 'Bexter Pharmaceuticals',
    'BIO Care pharmaceutical', 'Biocell Ayurvedic Limited', 'Biogen Pharmaceuticals Ltd.',
    'Biopharma Limited', 'BOTS Pvt. Limited', 'Bright HealthCare',
    'Bristol Pharmaceuticals Ltd.', 'Bronson  Laboratories (BD) Ltd.', 'C2C Pharma Ltd.',
    'Centeon Pharma Ltd.', 'Central Pharmaceuticals Ltd.', 'Chemist Laboratories  Ltd.',
    'City Overseas Ltd.', 'Concord Pharmaceuticals Ltd.', 'Cosmic Pharma Ltd.',
    'Cosmo Pharma Laboratories Ltd.', 'Credence Pharmaceuticals Ltd.', 'CuRx',
    'DBL Healthcare Ltd.', 'DBL Pharmaceuticals Ltd.', 'Decent Pharma Laboratories Ltd.',
    'Delta Pharma PLC.', 'Derma Health Care', 'Derma Pharmaceuticals Ltd.',
    'Dermolive', 'Desh Pharmaceuticals Ltd.', 'Discount Pharma',
    'Diva’s Secret', 'Doctor TIMS Pharmaceuticals Ltd.', 'Doctor’s Chemical Works Ltd.',
    'Dr Rhazes', 'Drug International Ltd.', 'Edruc Limited',
    'EMCS Pharma Limited', 'EMPECS Medical Device Co., Ltd.', 'Empiric Laboratories Ltd.',
    'Ergon Pharmaceuticals (AY)', 'Eskayef Pharmaceuticals Ltd.', 'Ethical Drugs Limited',
    'Euro Pharma Ltd.', 'Everest Pharmaceuticals Ltd.', 'FnF Pharmaceuticals Ltd.',
    'Gaco Pharmaceuticals Ltd.', 'General Pharmaceuticals Ltd.', 'Genvio Pharma Ltd.',
    'Get Well Limited', 'GlaxoSmithKline Pharmaceuticals', 'Globe Biotech Limited',
    'Globe Pharmaceuticals Ltd.', 'Globex Pharmaceuticals Ltd.', 'GLP Corporation',
    'Gonoshasthaya Pharma Ltd.', 'Good Health Laboratories Ltd.', 'Good Life Laboratories Ltd.',
    'Goodman Pharmaceuticals Ltd.', 'Green Laboratories (Unani)', 'Greenland Pharmaceuticals Ltd.',
    'Guardian Healthcare Ltd.', 'Hallmark Pharmaceuticals Ltd.', 'Healthcare Pharmaceuticals Ltd.',
    'Herbex &amp; co (Unani)', 'Hudson Pharmaceuticals Ltd.', 'Incepta Pharmaceuticals Ltd.',
    'Indo Bangla Pharmaceutical', 'Janata Traders', 'Jayson Natural Products Ltd.',
    'Jayson Pharmaceutical Ltd.', 'Jenphar Bangladesh Ltd.', 'JMI Syringes &amp; Medical Devices Ltd.',
    'Kawsar Chemicals', 'Kemiko Pharmaceuticals Ltd.', 'Kumudini Pharma Ltd.',
    'Labaid Pharma Ltd.', 'Leon Pharmaceuticals Ltd.', 'Lexicon Pharma',
    'Libra Infusions Ltd.', 'Libra Pharmaceuticls Ltd.', 'Maks Drug Limited',
    'Marie Stopes Bangladesh', 'Marker Pharma Ltd.', 'Marksman Pharmaceuticals Ltd.',
    'Medicon Pharmaceuticals Ltd.', 'Medimet Pharmaceuticals Ltd.', 'MedRx Life Science Ltd.',
    'MGH Healthcare Limited', 'Microlife Corporation', 'MicroMed',
    'Millat Pharmaceuticals Ltd.', 'Modern Pharmaceuticals Ltd.', 'Momotaz Pharmaceuticals Ltd.',
    'Monicopharma Ltd.', 'MST Pharma', 'Mundipharma (BD) Pvt. Ltd.',
    'Mystic Pharmaceuticals Ltd.', 'Naafco Pharma PLC.', 'National Drug Co. Ltd.',
    'Navana Pharmaceuticals Ltd.', 'NEMUS Pharmaceutical Pvt. Ltd.', 'Neoventis Pharmaceuticals Ltd.',
    'Nevian Lifescience PLC.', 'Nipa Pharmaceuticals Ltd.', 'NIPRO',
    'NIPRO JMI Pharma Ltd.', 'Novatek Pharmaceuticals Ltd.', 'Novelta Bestway Pharma Ltd.',
    'Novo Healthcare and Pharma Ltd.', 'Novo Nordisk Pharma (Pvt.) Ltd', 'Novus Pharmaceuticals Ltd.',
    'Nutrilife Pharma', 'Nuvista Pharma PLC.', 'One Pharma Ltd.',
    'Opsonin Herbal &amp; Nutraceuticals Ltd.', 'Opsonin Pharma Ltd.', 'Organic Herbal &amp; Nutraceuticals Ltd.',
    'Orion Infusion Ltd.', 'Orion Pharma Ltd.', 'OSL Pharma Limited',
    'Oyster Pharmaceuticals Ltd.', 'Pacific Pharmaceuticals Ltd.', 'Peoples Pharma Ltd.',
    'Pfizer', 'Pharmacil Limited', 'Pharmadesh Laboratories Ltd.',
    'Pharmasia Limited', 'Pharmik Laboratories Ltd.', 'Physic pharmaceuticals ltd.',
    'Popular Pharmaceuticals PLC.', 'Premier Pharmaceuticals Ltd.', 'Prime Pharmaceuticals Ltd.',
    'Pristine Pharmaceuticals Ltd', 'Purnava Limited', 'Quality Pharmaceuticals Ltd.',
    'Radiant Export Import Enterprise', 'Radiant Nutraceuticals Ltd.', 'Radiant Pharmaceuticals Ltd.',
    'Radius Pharmaceuticals Ltd.', 'Rangs Pharmaceuticals Ltd.', 'Reckitt &amp; Benckiser Ltd.',
    'Reliance Pharmaceuticals Ltd.', 'Reman Drug Laboratories Ltd.', 'Remark HB Limited (Remark LLC.)',
    'Renata PLC.', 'Rephco Pharmaceuticals Ltd.', 'River Pharma',
    'RN Pharmaceuticals', 'Roche Bangladesh Ltd.', 'Royal Pharmaceutical Ltd.',
    'S.N. Pharmaceutical Ltd.', 'Salton Pharmaceuticals Ltd.', 'Save Pharmaceuticals Ltd.',
    'SB Laboratories Ltd.', 'Seema Pharmaceuticals Ltd.', 'SEKO Laboratories (Unani)',
    'Servier Bangladesh Operation', 'Sharif Pharmaceuticals Ltd.', 'SHINIL Pharma Limited',
    'Shuvro Limited', 'Silco Pharmaceutical Ltd.', 'Silva Pharmaceuticals PLC.',
    'Skylab Pharmaceuticals Ltd.', 'SMC Enterprise Ltd', 'Somatec Pharmaceuticals Ltd.',
    'Sonear Laboratories Ltd.', 'Square Pharmaceuticals PLC.', 'Sun Pharmaceutical (Bangladesh) Ltd.',
    'Sun Pharmaceutical Industries Ltd.', 'Sunman-Birdem Pharma Ltd.', 'Supreme Pharmaceutical Ltd.',
    'Synbio Pharma', 'Synovia Pharma PLC.', 'Syntho Laboratories Ltd.',
    'Team Pharmaceuticals Ltd.', 'Techno Drugs Ltd.', 'The IBN SINA Natural Medicine Ltd.',
    'The IBN SINA Pharmaceutical PLC.', 'The White Horse Pharmaceuticals Ltd.', 'Total Herbal &amp; Nutraceuticals',
    'Total Natural Company (Unani)', 'Ultra Pharma Ltd.', 'UNIDO Pharmaceuticals Ltd.',
    'UniHealth Limited', 'UniMed UniHealth Pharmaceuticals Ltd.', 'Union Pharmaceuticals Ltd',
    'Unique Pharmaceuticals Ltd.', 'United Pharmaceuticals Ltd.', 'Veritas Pharmaceuticals Ltd.',
    'Virgo Pharmaceuticals Ltd.', 'Walmart pharma Ltd.', 'West-Coast pharmaceutical works ltd.',
    'ZAS Corporation', 'Zenith Pharmaceuticals Ltd.', 'Ziska Pharmaceuticals Ltd.'
  ];

  C.general = [];
  var seen = {};
  ['tea', 'grocery', 'mobile', 'cloth'].forEach(function (k) {
    C[k].forEach(function (it) {
      if (!seen[it]) { seen[it] = 1; C.general.push(it); }
    });
  });

  window.NEXORA_CATALOG = C;
})();
