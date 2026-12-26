/* مكتبة طيبة — لوحة التحكم
   نفس بنية أدمن هاتلي: هيدر / تابات / كروت أرقام / جداول / درج جانبي.
   البيانات: الطلبات من Supabase، المنتجات من products.json (data.js) + تعديلات المتصفح. */

(function () {
  'use strict';

  var EMAIL_KEY = 'tabiba_admin_email';
  var PRODUCTS_KEY = 'tabiba_products_v1';
  var DELIVERY_KEY = 'tabiba_delivery_v1';

  var DATA = window.SHOP_DATA || { shop: {}, categories: [], series: [], products: [] };
  var SHOP = DATA.shop || {};
  var api = window.OrdersAPI;

  var TABS = [
    ['stats', 'stats', 'الأرباح'],
    ['orders', 'orders', 'الطلبات'],
    ['customers', 'users', 'العملاء'],
    ['products', 'box', 'المنتجات'],
    ['cats', 'tag', 'الأقسام'],
    ['delivery', 'truck', 'التوصيل']
  ];

  var state = {
    tab: 'stats',
    orders: [],
    loading: false,
    error: '',
    products: [],
    search: '',
    recovery: ''
  };

  /* ===== أدوات ===== */

  function $(id) { return document.getElementById(id); }


  /* ===== أيقونات SVG (من غير أي مكتبة) ===== */

  var ICONS = {
    stats: 'M3 20h18M6 20v-9M12 20V4M18 20v-6',
    orders: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
    users: 'M16 20v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 20v-1a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
    box: 'M21 8l-9-5-9 5v8l9 5 9-5zM3 8l9 5 9-5M12 13v8',
    tag: 'M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0l-7.2-7.2A2 2 0 0 1 3 12V5a2 2 0 0 1 2-2h7a2 2 0 0 1 1.4.6l7.2 7.2a2 2 0 0 1 0 2.6zM7.5 7.5h.01',
    truck: 'M1 3h15v13H1zM16 8h4l3 3v5h-7zM5.5 21a2 2 0 1 0 0-4 2 2 0 0 0 0 4M18.5 21a2 2 0 1 0 0-4 2 2 0 0 0 0 4',
    store: 'M3 9l1.5-5h15L21 9M3 9h18v11H3zM9 20v-6h6v6',
    logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
    lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
    key: 'M15 7a4 4 0 1 0-3.5 6L4 20l-1 1M15 7l2 2',
    user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8',
    refresh: 'M3 12a9 9 0 0 1 15-6.7L21 8M21 3v5h-5M21 12a9 9 0 0 1-15 6.7L3 16M3 21v-5h5',
    download: 'M12 3v12M7 10l5 5 5-5M4 21h16',
    upload: 'M12 21V9M7 14l5-5 5 5M4 3h16',
    plus: 'M12 5v14M5 12h14',
    close: 'M6 6l12 12M18 6L6 18',
    check: 'M4 12l5 5L20 6',
    eye: 'M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6',
    reset: 'M3 3v6h6M3.5 9a9 9 0 1 1 2.5 9.5',
    trash: 'M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6',
    arrow: 'M7 17 17 7M8 7h9v9'
  };

  function icon(name) {
    var path = ICONS[name] || '';
    return '<svg class="adm-svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
      '<path d="' + path + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function money(value) {
    var n = Math.round(Number(value) || 0);
    return n.toLocaleString('en-US') + ' ج.م';
  }

  function digits(value) { return String(value == null ? '' : value).replace(/\D/g, ''); }

  function store(key, value) {
    try {
      if (value === undefined) return localStorage.getItem(key);
      localStorage.setItem(key, value);
    } catch (err) { /* تجاهل */ }
    return null;
  }

  function session(key, value) {
    try {
      if (value === undefined) return sessionStorage.getItem(key);
      sessionStorage.setItem(key, value);
    } catch (err) { /* تجاهل */ }
    return null;
  }

  function signedIn() {
    return !!(api && api.isAdminSignedIn && api.isAdminSignedIn());
  }

  function adminEmail() {
    return session(EMAIL_KEY) || '';
  }

  function seriesName(id) {
    var found = (DATA.series || []).filter(function (s) { return s.id === id; })[0];
    return found ? found.name : '';
  }

  function categoryName(id) {
    var found = (DATA.categories || []).filter(function (c) { return c.id === id; })[0];
    return found ? found.name : '';
  }

  function authError(err) {
    var raw = (err && (err.userMessage || err.message)) || '';
    var low = raw.toLowerCase();
    if (low.indexOf('invalid login credentials') >= 0 || low.indexOf('invalid_credentials') >= 0) {
      return 'الإيميل أو كلمة السر غلط. جرّب تاني.';
    }
    if (low.indexOf('email not confirmed') >= 0) return 'الحساب محتاج تأكيد الإيميل الأول.';
    if (low.indexOf('failed to fetch') >= 0) return 'مش قادر أوصل للنت. اتأكد من الاتصال وجرّب تاني.';
    if (low.indexOf('user not found') >= 0) return 'مفيش حساب بالإيميل ده.';
    return raw || 'حصلت مشكلة. جرّب تاني.';
  }

  /* ===== البيانات ===== */

  function loadProducts() {
    var saved = store(PRODUCTS_KEY);
    if (saved) {
      try {
        var parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length) return parsed;
      } catch (err) { /* تجاهل */ }
    }
    return (DATA.products || []).slice();
  }

  function saveProducts() {
    try {
      localStorage.setItem(PRODUCTS_KEY, JSON.stringify(state.products));
      return true;
    } catch (err) {
      flash('مش قادر أحفظ التعديلات على المتصفح ده (مساحة ممتلئة؟).', 'bad');
      return false;
    }
  }

  function loadDelivery() {
    var saved = store(DELIVERY_KEY);
    if (saved) {
      try { return JSON.parse(saved); } catch (err) { /* تجاهل */ }
    }
    return { fee: '', note: 'الشحن والتوصيل متاح لجميع أنحاء الجمهورية.' };
  }

  function loadOrders() {
    if (!api) return;
    state.loading = true;
    state.error = '';
    renderApp();
    api.listOrders().then(function (list) {
      state.orders = list || [];
      state.loading = false;
      renderApp();
    }).catch(function (err) {
      state.orders = [];
      state.loading = false;
      state.error = (err && (err.userMessage || err.message)) || 'مش قادر أقرأ الطلبات.';
      renderApp();
    });
  }

  /* ===== الحساب ===== */

  function paintAccount() {
    var row = $('adm-account');
    var mail = $('adm-who-mail');
    if (!row) return;
    if (!signedIn()) {
      row.hidden = true;
      return;
    }
    row.hidden = false;
    var known = adminEmail();
    if (mail) mail.textContent = known || 'الأدمن';
    if (!known && api && api.whoAmI) {
      api.whoAmI().then(function (me) {
        if (!me || !me.email) return;
        session(EMAIL_KEY, me.email);
        if (mail) mail.textContent = me.email;
      }).catch(function () { /* تجاهل */ });
    }
  }

  function flash(text, kind) {
    var box = $('adm-note');
    if (!box) return;
    box.hidden = !text;
    box.textContent = text || '';
    box.className = 'adm-flash' + (kind === 'bad' ? ' bad' : kind === 'ok' ? ' ok' : '');
  }

  /* ===== الواجهة ===== */

  function renderApp() {
    var app = $('adm-app');
    if (!app) return;
    if (state.recovery) {
      app.innerHTML = recoverView();
      return;
    }
    if (!signedIn()) {
      app.innerHTML = loginView();
      return;
    }
    app.innerHTML = tabsView() + viewFor(state.tab);
  }

  function loginView() {
    return '' +
      '<section class="adm-card adm-login">' +
        '<h2>دخول الأدمن</h2>' +
        '<p class="adm-note">سجّل دخولك بإيميل الأدمن وكلمة السر. هتفضل مسجّل على الجهاز ده لحد ما تعمل تسجيل خروج بنفسك.</p>' +
        '<form id="login-form">' +
          '<label class="adm-field"><span>الإيميل</span>' +
            '<input type="email" id="login-email" autocomplete="username" placeholder="you@example.com" required>' +
          '</label>' +
          '<label class="adm-field"><span>كلمة السر</span>' +
            '<input type="password" id="login-password" autocomplete="current-password" required>' +
          '</label>' +
          '<button type="submit" class="adm-btn" id="login-submit">' + icon('lock') + '<span>دخول</span></button>' +
        '</form>' +
        '<p class="adm-err" id="login-error" hidden></p>' +
        '<button type="button" class="adm-forgot" id="btn-forgot">نسيت كلمة السر؟</button>' +
        '<form id="forgot-form" hidden>' +
          '<label class="adm-field"><span>إيميلك</span>' +
            '<input type="email" id="forgot-email" autocomplete="username" placeholder="you@example.com" required>' +
          '</label>' +
          '<button type="submit" class="adm-btn" id="forgot-submit">ابعتلي لينك تغيير كلمة السر</button>' +
        '</form>' +
        '<p class="adm-note" id="forgot-msg" hidden></p>' +
      '</section>';
  }

  function recoverView() {
    return '' +
      '<section class="adm-card adm-login">' +
        '<h2>كلمة سر جديدة</h2>' +
        '<p class="adm-note">اكتب كلمة السر الجديدة مرتين، وبعدها تدخل بيها على طول.</p>' +
        '<form id="recover-form">' +
          '<label class="adm-field"><span>كلمة السر الجديدة (8 حروف على الأقل)</span>' +
            '<input type="password" id="recover-password" autocomplete="new-password" minlength="8" required>' +
          '</label>' +
          '<label class="adm-field"><span>تأكيد كلمة السر</span>' +
            '<input type="password" id="recover-confirm" autocomplete="new-password" minlength="8" required>' +
          '</label>' +
          '<button type="submit" class="adm-btn" id="recover-submit">حفظ كلمة السر</button>' +
        '</form>' +
        '<p class="adm-err" id="recover-error" hidden></p>' +
      '</section>';
  }

  function tabsView() {
    var buttons = TABS.map(function (tab) {
      return '<button type="button" data-tab="' + tab[0] + '"' + (state.tab === tab[0] ? ' class="on"' : '') + '>' +
        icon(tab[1]) + '<span>' + tab[2] + '</span></button>';
    }).join('');
    return '<nav class="adm-tabs">' + buttons +
      '<a class="adm-store" href="index.html">' + icon('store') + '<span>المتجر</span>' + icon('arrow') + '</a>' +
      '</nav>';
  }

  function viewFor(tab) {
    if (tab === 'orders') return ordersView();
    if (tab === 'customers') return customersView();
    if (tab === 'products') return productsView();
    if (tab === 'cats') return catsView();
    if (tab === 'delivery') return deliveryView();
    return statsView();
  }

  /* ===== الأرباح ===== */

  function validOrders() {
    return state.orders.filter(function (o) {
      return !(o.status && o.status.cancelled);
    });
  }

  function statsView() {
    if (state.loading) return '<div class="adm-card"><p class="adm-note">بنجيب الطلبات…</p></div>';
    if (state.error) return '<div class="adm-card"><p class="adm-err">' + esc(state.error) + '</p></div>';

    var valid = validOrders();
    var revenue = valid.reduce(function (sum, o) { return sum + (Number(o.total) || 0); }, 0);
    var cost = 0;
    var profit = revenue - cost;
    var shipping = 0;

    var byProduct = {};
    valid.forEach(function (order) {
      (order.items || []).forEach(function (item) {
        var key = item.name || '—';
        var bucket = byProduct[key] || (byProduct[key] = { qty: 0, revenue: 0, profit: 0 });
        var line = (Number(item.price) || 0) * (Number(item.qty) || 0);
        bucket.qty += Number(item.qty) || 0;
        bucket.revenue += line;
        bucket.profit += line;
      });
    });

    var rows = Object.keys(byProduct).map(function (name) {
      var b = byProduct[name];
      return '<tr><td>' + esc(name) + '</td><td class="num">' + b.qty + '</td><td class="num">' + money(b.revenue) + '</td><td class="num">' + money(b.profit) + '</td></tr>';
    }).join('');

    if (!rows) {
      rows = '<tr><td colspan="4" class="adm-empty">لا مبيعات بعد</td></tr>';
    }

    return '' +
      '<div class="adm-stats">' +
        '<div class="adm-card adm-stat">الإيراد<b>' + money(revenue) + '</b></div>' +
        '<div class="adm-card adm-stat">التكلفة<b>' + money(cost) + '</b></div>' +
        '<div class="adm-card adm-stat">صافي الربح<b class="profit">' + money(profit) + '</b></div>' +
        '<div class="adm-card adm-stat">عدد الطلبات<b>' + valid.length + '</b></div>' +
        '<div class="adm-card adm-stat">رسوم التوصيل المحصلة<b>' + money(shipping) + '</b></div>' +
      '</div>' +
      '<h3 class="adm-h">الربح حسب المنتج</h3>' +
      '<div class="adm-tablewrap"><table class="adm-table">' +
        '<thead><tr><th>المنتج</th><th>الكمية</th><th>الإيراد</th><th>الربح</th></tr></thead>' +
        '<tbody>' + rows + '</tbody>' +
      '</table></div>' +
      '<p class="adm-note">الملغي غير محسوب. الربح = السعر بعد الخصم − التكلفة. رسوم التوصيل مش جزء من الربح.</p>';
  }

  /* ===== الطلبات ===== */

  var STATUS_FLOW = [
    ['shipped', 'تم الشحن'],
    ['done', 'تم التوصيل'],
    ['received', 'تم الاستلام']
  ];

  function statusOf(order) {
    var s = order.status || {};
    if (s.cancelled) return { key: 'cancelled', label: 'ملغي' };
    if (s.received) return { key: 'received', label: 'تم الاستلام' };
    if (s.done) return { key: 'done', label: 'تم التوصيل' };
    if (s.shipped) return { key: 'shipped', label: 'تم الشحن' };
    return { key: 'new', label: 'جديد' };
  }

  function statusButtons(order) {
    var s = order.status || {};
    var out = STATUS_FLOW.map(function (pair) {
      var on = !!s[pair[0]];
      return '<button type="button" class="adm-btn tiny ' + (on ? 'ok' : 'sec') + '" data-act="status" data-status="' + pair[0] + '">' +
        (on ? icon('check') : '') + '<span>' + pair[1] + '</span></button>';
    }).join('');
    return out +
      '<button type="button" class="adm-btn tiny ' + (s.cancelled ? 'bad' : 'sec') + '" data-act="status" data-status="cancelled">' +
      (s.cancelled ? icon('check') : '') + '<span>ملغي</span></button>' +
      '<button type="button" class="adm-btn tiny ' + (s.read ? 'ok' : 'sec') + '" data-act="status" data-status="read">' +
      icon('eye') + '<span>' + (s.read ? 'مقروء' : 'علّمه مقروء') + '</span></button>';
  }

  function whenText(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '—';
    try {
      return d.toLocaleString('en-GB', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
    } catch (err) {
      return String(iso).slice(0, 16).replace('T', ' ');
    }
  }

  function ordersView() {
    if (state.loading) return '<div class="adm-card"><p class="adm-note">بنجيب الطلبات…</p></div>';
    if (state.error) return '<div class="adm-card"><p class="adm-err">' + esc(state.error) + '</p></div>';
    if (!state.orders.length) {
      return '<div class="adm-card"><p class="adm-note">مفيش طلبات لسه.</p></div>';
    }

    var cards = state.orders.map(function (order) {
      var c = order.customer || {};
      var st = statusOf(order);
      var cls = st.key === 'new' ? 'is-new' : (st.key === 'done' || st.key === 'received') ? 'is-done' : st.key === 'cancelled' ? 'is-cancelled' : st.key === 'shipped' ? 'is-shipped' : '';
      var items = (order.items || []).map(function (item) {
        return '<li><bdi>× ' + esc(item.qty) + '</bdi> ' + esc(item.name) + '</li>';
      }).join('');
      var phone = c.phone ? '<a href="tel:' + esc(digits(c.phone)) + '"><bdi>' + esc(c.phone) + '</bdi></a>' : '—';

      return '' +
        '<article class="oc ' + cls + '" data-order="' + esc(order.id) + '">' +
          '<div class="oc-head"><bdi class="oc-id">' + esc(order.id) + '</bdi>' +
            '<span class="oc-chip ' + st.key + '">' + st.label + '</span></div>' +
          '<p class="oc-when">' + esc(whenText(order.createdAt)) + '</p>' +
          '<p class="oc-line"><span>الاسم</span>' + esc(c.name || '—') + '</p>' +
          '<p class="oc-line"><span>الموبايل</span>' + phone + '</p>' +
          '<p class="oc-line"><span>العنوان</span>' + esc(c.address || '—') + '</p>' +
          (c.notes ? '<p class="oc-notes">ملاحظة: ' + esc(c.notes) + '</p>' : '') +
          '<ul class="oc-items">' + items + '</ul>' +
          '<div class="oc-foot">' +
            '<span class="oc-total">' + money(order.total) + '</span>' +
            '<div class="oc-actions">' + statusButtons(order) + '</div>' +
            '<div class="oc-danger">' +
              '<button type="button" class="adm-btn tiny danger-outline" data-act="delete-order">' + icon('trash') + '<span>حذف نهائي</span></button>' +
            '</div>' +
          '</div>' +
        '</article>';
    }).join('');

    return '<div class="adm-actions-row" style="margin-bottom:12px">' +
        '<button type="button" class="adm-btn sec" data-act="refresh">' + icon('refresh') + '<span>تحديث</span></button>' +
        '<button type="button" class="adm-btn sec" data-act="export-orders">' + icon('download') + '<span>تصدير الطلبات</span></button>' +
      '</div><div class="adm-orders">' + cards + '</div>';
  }

  function setOrderStatus(orderId, patch) {
    if (!api) return;
    api.updateOrderStatus(orderId, patch).then(function (updated) {
      state.orders = state.orders.map(function (order) {
        if (order.id !== orderId) return order;
        var next = updated && updated.status ? updated.status : order.status || {};
        return { id: order.id, createdAt: order.createdAt, customer: order.customer, items: order.items, total: order.total, status: next };
      });
      renderApp();
    }).catch(function (err) {
      flash((err && (err.userMessage || err.message)) || 'مش قادر أعدّل الطلب.', 'bad');
    });
  }

  function exportOrders() {
    var blob = JSON.stringify(state.orders, null, 2);
    var url = URL.createObjectURL(new Blob([blob], { type: 'application/json' }));
    var a = document.createElement('a');
    a.href = url;
    a.download = 'orders-' + new Date().toISOString().slice(0, 10) + '.json';
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  /* ===== العملاء ===== */

  function customersView() {
    if (state.loading) return '<div class="adm-card"><p class="adm-note">بنجيب الطلبات…</p></div>';
    var map = {};
    state.orders.forEach(function (order) {
      var c = order.customer || {};
      var key = digits(c.phone) || c.name || '—';
      var row = map[key] || (map[key] = { name: c.name || '—', phone: c.phone || '', count: 0, total: 0 });
      row.name = c.name || row.name;
      if (!(order.status && order.status.cancelled)) {
        row.count += 1;
        row.total += Number(order.total) || 0;
      }
    });
    var list = Object.keys(map).map(function (k) { return map[k]; })
      .sort(function (a, b) { return b.total - a.total; });

    var rows = list.map(function (row) {
      return '<tr><td>' + esc(row.name) + '</td>' +
        '<td><bdi>' + esc(row.phone || '—') + '</bdi></td>' +
        '<td class="num">' + row.count + '</td>' +
        '<td class="num">' + money(row.total) + '</td></tr>';
    }).join('');

    if (!rows) rows = '<tr><td colspan="4" class="adm-empty">مفيش عملاء لسه</td></tr>';

    return '<h3 class="adm-h">العملاء (' + list.length + ')</h3>' +
      '<div class="adm-tablewrap"><table class="adm-table">' +
        '<thead><tr><th>العميل</th><th>الموبايل</th><th>عدد الطلبات</th><th>إجمالي</th></tr></thead>' +
        '<tbody>' + rows + '</tbody>' +
      '</table></div>' +
      '<p class="adm-note">الطلبات الملغية مش محسوبة في العدد ولا الإجمالي.</p>';
  }

  /* ===== المنتجات ===== */

  function productsView() {
    var term = state.search.trim();
    var list = state.products.filter(function (p) {
      if (!term) return true;
      return (p.name + ' ' + seriesName(p.series) + ' ' + categoryName(p.category)).indexOf(term) !== -1;
    });

    var rows = list.map(function (p) {
      return '<tr>' +
        '<td><img src="' + esc(p.image || '') + '" alt="" loading="lazy"></td>' +
        '<td>' + esc(p.name) + '</td>' +
        '<td class="num">' + (p.price != null ? money(p.price) : '—') + '</td>' +
        '<td class="num col-extra">' + (p.oldPrice ? money(p.oldPrice) : '—') + '</td>' +
        '<td class="col-extra">' + esc(seriesName(p.series) || '—') + '</td>' +
        '<td><div class="adm-actions-row">' +
          '<button type="button" class="adm-btn tiny sec" data-act="edit-product" data-id="' + esc(p.id) + '">تعديل</button>' +
          '<button type="button" class="adm-btn tiny bad" data-act="del-product" data-id="' + esc(p.id) + '">حذف</button>' +
        '</div></td>' +
      '</tr>';
    }).join('');

    if (!rows) rows = '<tr><td colspan="6" class="adm-empty">مفيش منتجات مطابقة</td></tr>';

    var discounted = state.products.filter(function (p) { return Number(p.oldPrice) > Number(p.price); }).length;

    return '' +
      '<div class="adm-actions-row" style="margin-bottom:12px">' +
        '<button type="button" class="adm-btn" data-act="new-product">' + icon('plus') + '<span>منتج جديد</span></button>' +
        '<button type="button" class="adm-btn sec" data-act="export-products">' + icon('download') + '<span>تصدير products.json</span></button>' +
        '<label class="adm-btn sec">' + icon('upload') + '<span>استيراد</span><input type="file" id="import-file" accept="application/json,.json" hidden></label>' +
        '<button type="button" class="adm-btn bad" data-act="reset-products">' + icon('reset') + '<span>رجوع للأصل</span></button>' +
      '</div>' +
      '<label class="adm-field" style="max-width:340px"><span>بحث في المنتجات</span>' +
        '<input type="search" id="product-search" value="' + esc(term) + '" placeholder="اسم المنتج أو السلسلة…"></label>' +
      '<p class="adm-note">عدد المنتجات: ' + state.products.length + ' — فيها خصم: ' + discounted + '</p>' +
      '<div class="adm-tablewrap"><table class="adm-table adm-table--products">' +
        '<thead><tr><th>الصورة</th><th>الاسم</th><th>السعر</th><th class="col-extra">قبل الخصم</th><th class="col-extra">السلسلة</th><th>إجراءات</th></tr></thead>' +
        '<tbody>' + rows + '</tbody>' +
      '</table></div>' +
      '<p class="adm-note">تعديلات المنتجات بتتحفظ على الجهاز ده، وتصدّرها products.json لما تحب تثبّتها للموقع.</p>';
  }

  function exportProducts() {
    var url = URL.createObjectURL(new Blob([JSON.stringify(state.products, null, 2)], { type: 'application/json' }));
    var a = document.createElement('a');
    a.href = url;
    a.download = 'products.json';
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  /* ===== الأقسام ===== */

  function catsView() {
    var cats = (DATA.categories || []).map(function (c) {
      var count = state.products.filter(function (p) { return p.category === c.id; }).length;
      return '<tr><td>' + esc(c.name) + '</td><td class="num">' + count + '</td></tr>';
    }).join('');
    var series = (DATA.series || []).map(function (s) {
      var count = state.products.filter(function (p) { return p.series === s.id; }).length;
      return '<tr><td>' + esc(s.name) + '</td><td class="num">' + count + '</td></tr>';
    }).join('');

    return '<h3 class="adm-h">الأقسام</h3>' +
      '<div class="adm-tablewrap"><table class="adm-table"><thead><tr><th>القسم</th><th>عدد المنتجات</th></tr></thead><tbody>' +
        (cats || '<tr><td colspan="2" class="adm-empty">—</td></tr>') + '</tbody></table></div>' +
      '<h3 class="adm-h">السلاسل</h3>' +
      '<div class="adm-tablewrap"><table class="adm-table"><thead><tr><th>السلسلة</th><th>عدد المنتجات</th></tr></thead><tbody>' +
        (series || '<tr><td colspan="2" class="adm-empty">—</td></tr>') + '</tbody></table></div>' +
      '<p class="adm-note">الأقسام والسلاسل بتيجي من ملف المنتجات، وبتتغيّر من قسم المنتجات.</p>';
  }

  /* ===== التوصيل ===== */

  function deliveryView() {
    var info = loadDelivery();
    return '<section class="adm-card">' +
        '<h3 class="adm-h" style="margin-top:0">التوصيل</h3>' +
        '<form class="adm-form" id="delivery-form">' +
          '<div class="adm-grid2">' +
            '<label class="adm-field"><span>رسوم التوصيل (ج.م)</span>' +
              '<input type="number" id="delivery-fee" min="0" step="1" value="' + esc(info.fee) + '" placeholder="مثال: 30"></label>' +
            '<label class="adm-field"><span>مدة التوصيل</span>' +
              '<input type="text" id="delivery-time" value="' + esc(info.time || '') + '" placeholder="مثال: من يوم ليومين"></label>' +
          '</div>' +
          '<label class="adm-field"><span>ملاحظة التوصيل</span>' +
            '<textarea id="delivery-note" rows="3">' + esc(info.note || '') + '</textarea></label>' +
          '<div class="adm-actions-row"><button type="submit" class="adm-btn">حفظ</button></div>' +
        '</form>' +
        '<p class="adm-note">بيتحفظ على الجهاز ده (الموقع لسه بيوري بوستر الشحن الثابت).</p>' +
      '</section>' +
      '<section class="adm-card" style="margin-top:14px">' +
        '<h3 class="adm-h" style="margin-top:0">بيانات المحل</h3>' +
        '<p class="oc-line"><span>العنوان</span>' + esc(SHOP.address || '—') + '</p>' +
        '<p class="oc-line"><span>التليفونات</span><bdi>' + esc((SHOP.phones || []).join(' / ')) + '</bdi></p>' +
        '<p class="oc-line"><span>واتساب</span><bdi>' + esc(SHOP.whatsapp || '—') + '</bdi></p>' +
      '</section>';
  }

  /* ===== الدرج الجانبي ===== */

  function openDrawer(html) {
    var drawer = $('adm-drawer');
    var panel = $('adm-panel');
    if (!drawer || !panel) return;
    panel.innerHTML = html;
    drawer.classList.add('open');
    drawer.setAttribute('aria-hidden', 'false');
  }

  function closeDrawer() {
    var drawer = $('adm-drawer');
    var panel = $('adm-panel');
    if (!drawer || !panel) return;
    drawer.classList.remove('open');
    drawer.setAttribute('aria-hidden', 'true');
    panel.innerHTML = '';
  }

  function productDrawer(id) {
    var product = id ? state.products.filter(function (p) { return p.id === id; })[0] : null;
    var cats = (DATA.categories || []).map(function (c) {
      return '<option value="' + esc(c.id) + '"' + (product && product.category === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>';
    }).join('');
    var series = '<option value="">بدون سلسلة</option>' + (DATA.series || []).map(function (s) {
      return '<option value="' + esc(s.id) + '"' + (product && product.series === s.id ? ' selected' : '') + '>' + esc(s.name) + '</option>';
    }).join('');
    var image = product && product.image ? product.image : '';

    openDrawer('' +
      '<div class="adm-panel-head"><h3>' + (product ? 'تعديل منتج' : 'منتج جديد') + '</h3>' +
        '<button type="button" class="adm-btn sec tiny" data-act="close-drawer">' + icon('close') + '<span>إغلاق</span></button></div>' +
      '<form class="adm-form" id="product-form">' +
        '<input type="hidden" id="pf-id" value="' + esc(product ? product.id : '') + '">' +
        '<label class="adm-field"><span>اسم المنتج</span>' +
          '<input type="text" id="pf-name" required value="' + esc(product ? product.name : '') + '"></label>' +
        '<div class="adm-grid2">' +
          '<label class="adm-field"><span>السعر (ج.م)</span>' +
            '<input type="number" id="pf-price" min="0" step="1" required value="' + esc(product ? product.price : '') + '"></label>' +
          '<label class="adm-field"><span>السعر قبل الخصم</span>' +
            '<input type="number" id="pf-old" min="0" step="1" value="' + esc(product && product.oldPrice ? product.oldPrice : '') + '"></label>' +
        '</div>' +
        '<div class="adm-grid2">' +
          '<label class="adm-field"><span>القسم</span><select id="pf-category">' + cats + '</select></label>' +
          '<label class="adm-field"><span>السلسلة</span><select id="pf-series">' + series + '</select></label>' +
        '</div>' +
        '<label class="adm-field"><span>ملاحظة تحت السعر</span>' +
          '<input type="text" id="pf-note" value="' + esc(product && product.note ? product.note : '') + '"></label>' +
        '<div class="adm-actions-row">' +
          '<div class="adm-img-preview" id="pf-preview">' + (image ? '<img src="' + esc(image) + '" alt="">' : 'مفيش صورة') + '</div>' +
          '<div>' +
            '<label class="adm-file">اختيار صورة من الجهاز<input type="file" id="pf-image" accept="image/*" hidden></label>' +
            '<label class="adm-field" style="margin-top:8px"><span>أو مسار صورة موجودة</span>' +
              '<input type="text" id="pf-image-path" value="' + esc(image && image.indexOf('data:') !== 0 ? image : '') + '" placeholder="assets/img/xxx.jpg"></label>' +
          '</div>' +
        '</div>' +
        '<div class="adm-actions-row">' +
          '<button type="submit" class="adm-btn">حفظ المنتج</button>' +
          '<span class="adm-err" id="pf-error" hidden></span>' +
        '</div>' +
      '</form>');
  }

  function deleteDrawer(order) {
    var c = order.customer || {};
    openDrawer('' +
      '<div class="adm-panel-head"><h3>حذف الطلب</h3>' +
        '<button type="button" class="adm-btn sec tiny" data-act="close-drawer">' + icon('close') + '<span>إلغاء</span></button></div>' +
      '<div class="adm-danger-box">' +
        '<p class="adm-danger-title">الطلب ده هيتحذف نهائيًا من قاعدة البيانات.</p>' +
        '<p class="adm-line"><span>رقم الطلب</span><bdi>' + esc(order.id) + '</bdi></p>' +
        '<p class="adm-line"><span>الإجمالي</span><b>' + money(order.total) + '</b></p>' +
        '<p class="adm-line"><span>العميل</span>' + esc(c.name || '—') + '</p>' +
        '<p class="adm-note">لو عايز الطلب يفضل في السجل وميتحسبش، استخدم «ملغي» بدل الحذف.</p>' +
      '</div>' +
      '<div class="adm-actions-row" style="margin-top:16px">' +
        '<button type="button" class="adm-btn bad" data-act="confirm-delete" data-id="' + esc(order.id) + '">' + icon('trash') + '<span>تأكيد الحذف النهائي</span></button>' +
        '<button type="button" class="adm-btn sec" data-act="close-drawer">رجوع</button>' +
      '</div>');
  }

  function passwordDrawer() {
    openDrawer('' +
      '<div class="adm-panel-head"><h3>تغيير كلمة السر</h3>' +
        '<button type="button" class="adm-btn sec tiny" data-act="close-drawer">✕ إغلاق</button></div>' +
      '<form class="adm-form" id="password-form">' +
        '<label class="adm-field"><span>كلمة السر الجديدة (8 حروف على الأقل)</span>' +
          '<input type="password" id="new-password" autocomplete="new-password" minlength="8" required></label>' +
        '<label class="adm-field"><span>تأكيد كلمة السر</span>' +
          '<input type="password" id="confirm-password" autocomplete="new-password" minlength="8" required></label>' +
        '<div class="adm-actions-row"><button type="submit" class="adm-btn">حفظ كلمة السر</button></div>' +
      '</form>' +
      '<p class="adm-note" id="password-msg" hidden></p>');
  }

  /* ===== الأحداث ===== */

  document.addEventListener('click', function (event) {
    if (event.target.closest('#btn-forgot')) {
      var form = $('forgot-form');
      if (!form) return;
      form.hidden = false;
      var loginMail = $('login-email');
      var field = $('forgot-email');
      if (loginMail && loginMail.value && field) field.value = loginMail.value.trim();
      if (field) field.focus();
      return;
    }

    var tabBtn = event.target.closest('[data-tab]');
    if (tabBtn) {
      state.tab = tabBtn.getAttribute('data-tab');
      renderApp();
      return;
    }

    var action = event.target.closest('[data-act]');
    if (!action) {
      if (event.target.id === 'adm-drawer') closeDrawer();
      return;
    }

    var act = action.getAttribute('data-act');

    if (act === 'refresh') { loadOrders(); return; }
    if (act === 'export-orders') { exportOrders(); return; }
    if (act === 'export-products') { exportProducts(); return; }
    if (act === 'close-drawer') { closeDrawer(); return; }
    if (act === 'new-product') { productDrawer(null); return; }
    if (act === 'edit-product') { productDrawer(action.getAttribute('data-id')); return; }
    if (act === 'del-product') {
      var pid = action.getAttribute('data-id');
      var product = state.products.filter(function (p) { return p.id === pid; })[0];
      if (!product || !confirm('تحذف «' + product.name + '»؟')) return;
      state.products = state.products.filter(function (p) { return p.id !== pid; });
      if (saveProducts()) renderApp();
      return;
    }
    if (act === 'reset-products') {
      if (!confirm('هترجع لكل المنتجات الأصلية والغي كل التعديلات المحفوظة. نكمل؟')) return;
      try { localStorage.removeItem(PRODUCTS_KEY); } catch (err) { /* تجاهل */ }
      state.products = (DATA.products || []).slice();
      renderApp();
      return;
    }
    if (act === 'delete-order') {
      var dcard = action.closest('[data-order]');
      if (!dcard) return;
      var did = dcard.getAttribute('data-order');
      var dorder = state.orders.filter(function (o) { return o.id === did; })[0];
      if (!dorder) return;
      deleteDrawer(dorder);
      return;
    }
    if (act === 'confirm-delete') {
      var orderId2 = action.getAttribute('data-id');
      if (!orderId2) return;
      action.disabled = true;
      api.deleteOrder(orderId2).then(function () {
        state.orders = state.orders.filter(function (o) { return o.id !== orderId2; });
        closeDrawer();
        renderApp();
        flash('تم حذف الطلب ' + orderId2 + ' نهائيًا.', 'ok');
      }).catch(function (err) {
        action.disabled = false;
        flash((err && (err.userMessage || err.message)) || 'مش قادر أحذف الطلب.', 'bad');
      });
      return;
    }
    if (act === 'status') {
      var card = action.closest('[data-order]');
      if (!card) return;
      var orderId = card.getAttribute('data-order');
      var order = state.orders.filter(function (o) { return o.id === orderId; })[0];
      var current = (order && order.status) || {};
      var which = action.getAttribute('data-status');
      var patch = {};
      if (which === 'read') {
        patch.read = !current.read;
      } else {
        patch[which] = !current[which];
        if (patch[which] === false) patch[which] = false;
      }
      setOrderStatus(orderId, patch);
      return;
    }
  });

  document.addEventListener('submit', function (event) {
    var form = event.target;

    if (form.id === 'login-form') {
      event.preventDefault();
      var email = $('login-email').value.trim();
      var pass = $('login-password').value;
      var error = $('login-error');
      var btn = $('login-submit');
      if (error) error.hidden = true;
      if (btn) { btn.disabled = true; btn.innerHTML = '<span>بيدخل…</span>'; }
      api.signInAdmin(email, pass).then(function () {
        session(EMAIL_KEY, email);
        state.tab = 'stats';
        paintAccount();
        renderApp();
        loadOrders();
      }).catch(function (err) {
        if (btn) { btn.disabled = false; btn.innerHTML = icon('lock') + '<span>دخول</span>'; }
        if (error) { error.textContent = authError(err); error.hidden = false; }
      });
      return;
    }

    if (form.id === 'forgot-form') {
      event.preventDefault();
      var mail = $('forgot-email').value.trim();
      var msg = $('forgot-msg');
      var fbtn = $('forgot-submit');
      if (fbtn) { fbtn.disabled = true; fbtn.textContent = 'بيبعت…'; }
      api.requestPasswordReset(mail, location.origin + '/admin').then(function () {
        if (fbtn) { fbtn.disabled = false; fbtn.textContent = 'ابعتلي لينك تغيير كلمة السر'; }
        if (msg) {
          msg.hidden = false;
          msg.className = 'adm-ok';
          msg.textContent = 'بعتنالك لينك على إيميلك (' + mail + '). افتحه وحط باسورد جديد. لو مش لاقيه بص في الـ Spam.';
        }
      }).catch(function (err) {
        if (fbtn) { fbtn.disabled = false; fbtn.textContent = 'ابعتلي لينك تغيير كلمة السر'; }
        if (msg) { msg.hidden = false; msg.className = 'adm-err'; msg.textContent = authError(err); }
      });
      return;
    }

    if (form.id === 'recover-form') {
      event.preventDefault();
      var p1 = $('recover-password').value;
      var p2 = $('recover-confirm').value;
      var rerr = $('recover-error');
      var rbtn = $('recover-submit');
      if (rerr) rerr.hidden = true;
      if (p1.length < 8) { if (rerr) { rerr.textContent = 'كلمة السر لازم 8 حروف على الأقل.'; rerr.hidden = false; } return; }
      if (p1 !== p2) { if (rerr) { rerr.textContent = 'كلمتين السر مش زي بعض.'; rerr.hidden = false; } return; }
      if (rbtn) { rbtn.disabled = true; rbtn.textContent = 'بيحفظ…'; }
      api.updatePasswordWithToken(state.recovery, p1).then(function () {
        api.adoptSession(state.recovery);
        state.recovery = '';
        try { history.replaceState(null, '', location.pathname); } catch (err) { /* تجاهل */ }
        /* بعد تغيير الباسورد بنعمل دخول كامل بالباسورد الجديد عشان الجلسة تفضل محفوظة
           وبتتجدد لوحدها (توكن الاستعادة بيخلص بسرعة). */
        return api.whoAmI().then(function (me) {
          if (!me || !me.email) return null;
          session(EMAIL_KEY, me.email);
          return api.signInAdmin(me.email, p1).catch(function () { return null; });
        }).catch(function () { return null; });
      }).then(function () {
        paintAccount();
        state.tab = 'stats';
        renderApp();
        loadOrders();
      }).catch(function (err) {
        if (rbtn) { rbtn.disabled = false; rbtn.textContent = 'حفظ كلمة السر'; }
        if (rerr) { rerr.textContent = authError(err); rerr.hidden = false; }
      });
      return;
    }

    if (form.id === 'password-form') {
      event.preventDefault();
      var np = $('new-password').value;
      var cp = $('confirm-password').value;
      var pmsg = $('password-msg');
      var show = function (text, ok) {
        if (!pmsg) return;
        pmsg.hidden = false;
        pmsg.className = ok ? 'adm-ok' : 'adm-err';
        pmsg.textContent = text;
      };
      if (np.length < 8) { show('كلمة السر لازم 8 حروف على الأقل.', false); return; }
      if (np !== cp) { show('كلمتين السر مش زي بعض.', false); return; }
      api.changePassword(np).then(function () {
        show('تم تغيير كلمة السر. إنت لسه داخل ومش محتاج تسجل دخول تاني.', true);
        form.reset();
      }).catch(function (err) {
        show((err && (err.userMessage || err.message)) || 'مش قادر أغيّر كلمة السر.', false);
      });
      return;
    }

    if (form.id === 'delivery-form') {
      event.preventDefault();
      var info = {
        fee: $('delivery-fee').value,
        time: $('delivery-time').value,
        note: $('delivery-note').value
      };
      store(DELIVERY_KEY, JSON.stringify(info));
      flash('تم حفظ بيانات التوصيل على الجهاز ده.', 'ok');
      return;
    }

    if (form.id === 'product-form') {
      event.preventDefault();
      var id = $('pf-id').value;
      var name = $('pf-name').value.trim();
      var price = Number($('pf-price').value);
      var oldPrice = Number($('pf-old').value) || 0;
      var perr = $('pf-error');
      if (perr) perr.hidden = true;
      if (!name) { if (perr) { perr.textContent = 'اكتب اسم المنتج.'; perr.hidden = false; } return; }
      if (!(price >= 0)) { if (perr) { perr.textContent = 'السعر غلط.'; perr.hidden = false; } return; }

      var imagePath = ($('pf-image-path') && $('pf-image-path').value.trim()) || '';
      var existing = id ? state.products.filter(function (p) { return p.id === id; })[0] : null;
      var image = imagePath || (existing && existing.image) || '';

      var record = {
        id: id || 'p-' + Date.now().toString(36),
        name: name,
        price: price,
        oldPrice: oldPrice > price ? oldPrice : 0,
        category: $('pf-category').value,
        series: $('pf-series').value,
        note: $('pf-note').value.trim(),
        image: image
      };

      if (existing) {
        state.products = state.products.map(function (p) { return p.id === id ? record : p; });
      } else {
        state.products = [record].concat(state.products);
      }
      if (saveProducts()) {
        closeDrawer();
        renderApp();
        flash('تم حفظ المنتج.', 'ok');
      }
      return;
    }
  });

  document.addEventListener('input', function (event) {
    if (event.target.id === 'product-search') {
      state.search = event.target.value;
      var list = state.products.filter(function (p) {
        var term = state.search.trim();
        if (!term) return true;
        return (p.name + ' ' + seriesName(p.series) + ' ' + categoryName(p.category)).indexOf(term) !== -1;
      });
      var table = document.querySelector('.adm-table tbody');
      if (!table) { renderApp(); return; }
      table.innerHTML = list.map(function (p) {
        return '<tr>' +
          '<td><img src="' + esc(p.image || '') + '" alt="" loading="lazy"></td>' +
          '<td>' + esc(p.name) + '</td>' +
          '<td class="num">' + (p.price != null ? money(p.price) : '—') + '</td>' +
          '<td class="num">' + (p.oldPrice ? money(p.oldPrice) : '—') + '</td>' +
          '<td>' + esc(seriesName(p.series) || '—') + '</td>' +
          '<td><div class="adm-actions-row">' +
            '<button type="button" class="adm-btn tiny sec" data-act="edit-product" data-id="' + esc(p.id) + '">تعديل</button>' +
            '<button type="button" class="adm-btn tiny bad" data-act="del-product" data-id="' + esc(p.id) + '">حذف</button>' +
          '</div></td></tr>';
      }).join('') || '<tr><td colspan="6" class="adm-empty">مفيش منتجات مطابقة</td></tr>';
    }
  });

  document.addEventListener('change', function (event) {
    if (event.target.id === 'import-file') {
      var file = event.target.files && event.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var parsed = JSON.parse(String(reader.result));
          var list = Array.isArray(parsed) ? parsed : parsed.products;
          if (!Array.isArray(list) || !list.length) throw new Error('الملف فاضي');
          state.products = list;
          if (saveProducts()) { renderApp(); flash('تم استيراد ' + list.length + ' منتج.', 'ok'); }
        } catch (err) {
          flash('الملف مش products.json صالح.', 'bad');
        }
      };
      reader.readAsText(file);
      return;
    }

    if (event.target.id === 'pf-image') {
      var picked = event.target.files && event.target.files[0];
      if (!picked) return;
      var fr = new FileReader();
      fr.onload = function () {
        var img = new Image();
        img.onload = function () {
          var max = 900;
          var scale = Math.min(1, max / Math.max(img.width, img.height));
          var canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          var data = canvas.toDataURL('image/jpeg', 0.82);
          var preview = $('pf-preview');
          if (preview) preview.innerHTML = '<img src="' + data + '" alt="">';
          var path = $('pf-image-path');
          if (path) path.value = data;
        };
        img.src = String(fr.result);
      };
      fr.readAsDataURL(picked);
    }
  });

  /* ===== تشغيل ===== */

  function readRecovery() {
    var hash = location.hash || '';
    if (hash.indexOf('access_token=') < 0) return '';
    var params = {};
    hash.replace(/^#/, '').split('&').forEach(function (pair) {
      var bits = pair.split('=');
      var key = decodeURIComponent(bits[0] || '');
      if (key) params[key] = decodeURIComponent((bits[1] || '').replace(/\+/g, ' '));
    });
    if (params.type && params.type !== 'recovery') return '';
    return params.access_token || '';
  }

  function boot() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-ico]'), function (node) {
      node.outerHTML = icon(node.getAttribute('data-ico'));
    });
    state.products = loadProducts();
    state.recovery = readRecovery();

    if ($('btn-logout')) {
      $('btn-logout').addEventListener('click', function () {
        if (api) api.signOutAdmin();
        session(EMAIL_KEY, '');
        try { sessionStorage.removeItem(EMAIL_KEY); } catch (err) { /* تجاهل */ }
        location.reload();
      });
    }
    if ($('btn-password')) {
      $('btn-password').addEventListener('click', passwordDrawer);
    }
    if ($('btn-forgot')) {
      $('btn-forgot').addEventListener('click', function () {
        var form = $('forgot-form');
        if (!form) return;
        form.hidden = false;
        var mail = $('login-email');
        var field = $('forgot-email');
        if (mail && mail.value && field) field.value = mail.value.trim();
        if (field) field.focus();
      });
    }

    paintAccount();
    renderApp();
    if (signedIn()) loadOrders();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
