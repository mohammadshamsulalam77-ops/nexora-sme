/* নেক্সোরা এসএমই — CODE-128 বারকোড জেনারেটর (নির্ভরতাহীন, SVG আউটপুট)
   প্রোডাক্টের বারকোড প্রিন্ট করার জন্য — কোনো বাইরের লাইব্রেরি লাগে না। */
(function () {
  'use strict';

  /* CODE-128 স্ট্যান্ডার্ড প্যাটার্ন টেবিল — ০ থেকে ১০৬ (প্রতিটি সিম্বল ১১ মডিউল, STOP ১৩) */
  var PAT = [
    '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
    '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
    '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
    '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
    '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
    '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
    '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
    '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
    '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
    '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
    '114131', '311141', '411131', '211412', '211214', '211232', '2331112'
  ];

  function encodeB(text) {
    var vals = [104]; /* START B */
    var s = String(text);
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c < 32 || c > 126) throw new Error('BAD_CHAR');
      vals.push(c - 32);
    }
    var sum = vals[0];
    for (var j = 1; j < vals.length; j++) sum += j * vals[j];
    vals.push(sum % 103); /* চেকসাম */
    vals.push(106); /* STOP */
    return vals;
  }

  function escXml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* window.nexoraCode128Svg('12345', {height, module, quiet, showText, color}) → SVG স্ট্রিং */
  window.nexoraCode128Svg = function (text, opts) {
    var o = Object.assign({ height: 46, module: 2, quiet: 10, showText: true, color: '#111111' }, opts || {});
    var vals = encodeB(text);
    var mods = o.quiet * 2;
    for (var k = 0; k < vals.length; k++) {
      var p = PAT[vals[k]];
      for (var e = 0; e < p.length; e++) mods += p.charCodeAt(e) - 48;
    }
    var w = mods * o.module;
    var h = o.height;
    var textH = o.showText ? 15 : 0;
    var x = o.quiet * o.module;
    var bars = '';
    for (var v = 0; v < vals.length; v++) {
      var pat = PAT[vals[v]];
      for (var i2 = 0; i2 < pat.length; i2++) {
        var wid = (pat.charCodeAt(i2) - 48) * o.module;
        if (i2 % 2 === 0) {
          bars += '<rect x="' + x + '" y="0" width="' + wid + '" height="' + h + '" fill="' + o.color + '" />';
        }
        x += wid;
      }
    }
    var txt = o.showText
      ? '<text x="' + (w / 2) + '" y="' + (h + 13) + '" text-anchor="middle" font-family="monospace" font-size="12" letter-spacing="1" fill="' + o.color + '">' + escXml(text) + '</text>'
      : '';
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + (h + textH) +
      '" viewBox="0 0 ' + w + ' ' + (h + textH) + '" shape-rendering="crispEdges">' + bars + txt + '</svg>';
  };

  /* window.nexoraCode128Canvas('INV-000001', {height, module, quiet, color}) → canvas রিসিট প্রিন্টের জন্য */
  window.nexoraCode128Canvas = function (text, opts) {
    var o = Object.assign({ height: 46, module: 2, quiet: 10, color: '#111111' }, opts || {});
    var vals = encodeB(text);
    var mods = o.quiet * 2;
    for (var k = 0; k < vals.length; k++) {
      var pp = PAT[vals[k]];
      for (var e = 0; e < pp.length; e++) mods += pp.charCodeAt(e) - 48;
    }
    var cv = document.createElement('canvas');
    cv.width = mods * o.module;
    cv.height = o.height;
    var g = cv.getContext('2d');
    g.fillStyle = o.color;
    var x = o.quiet * o.module;
    for (var v = 0; v < vals.length; v++) {
      var pat = PAT[vals[v]];
      for (var i2 = 0; i2 < pat.length; i2++) {
        var wid = (pat.charCodeAt(i2) - 48) * o.module;
        if (i2 % 2 === 0) g.fillRect(x, 0, wid, o.height);
        x += wid;
      }
    }
    return cv;
  };
})();
