/* مكتبة طيبة — صفحة إدارة المنتجات
   التخزين: localStorage (على الجهاز ده بس). التصدير/الاستيراد بملف products.json.
   القفل هنا شكلي: بيمنع الدخول العابر، ومش حماية حقيقية. */

(function () {
  'use strict';

  var STORAGE_KEY = 'tabiba_products_v1';
  var PASSWORD_KEY = 'tabiba_admin_password';
  var SESSION_KEY = 'tabiba_admin_unlocked';
  var DEFAULT_PASSWORD = 'tabiba2027';

  var data = window.SHOP_DATA || { shop: {}, categories: [], series: [], products: [] };
  var categories = data.categories || [];
  var seriesList = data.series || [];

  var products = [];
  var editingId = null;
  var pendingImage = '';

  /* ===== القفل ===== */

  function getPassword() {
    try {
      return localStorage.getItem(PASSWORD_KEY) || DEFAULT_PASSWORD;
    } catch (err) {
      return DEFAULT_PASSWORD;
    }
  }

  function unlock() {
    document.getElementById('login-panel').hidden = true;
    document.getElementById('admin-app').hidden = false;
    boot();
  }

  document.getElementById('login-form').addEventListener('submit', function (event) {
    event.preventDefault();
    var input = document.getElementById('login-password');
    var error = document.getElementById('login-error');
    if (input.value === getPassword()) {
      try { sessionStorage.setItem(SESSION_KEY, '1'); } catch (err) { /* تجاهل */ }
      error.hidden = true;
      input.value = '';
      unlock();
    } else {
      error.hidden = false;
      input.select();
    }
  });

  var already = false;
  try { already = sessionStorage.getItem(SESSION_KEY) === '1'; } catch (err) { already = false; }
  if (already) {
    unlock();
  } else {
    document.getElementById('login-password').focus();
  }

  /* ===== التحميل والحفظ ===== */

  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length) return parsed;
      }
    } catch (err) { /* تجاهل */ }
    return (data.products || []).slice();
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(products));
      return true;
    } catch (err) {
      alert('مساحة التخزين في المتصفح اتملت. صدّر products.json وامسح صور قديمة أو كبيرة.');
      return false;
    }
  }

  /* ===== أدوات ===== */

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function seriesName(id) {
    for (var i = 0; i < seriesList.length; i++) {
      if (seriesList[i].id === id) return seriesList[i].name;
    }
    return id || '—';
  }

  function normalize(text) {
    return String(text || '')
      .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .toLowerCase()
      .trim();
  }

  function uid() {
    return 'p-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
  }

  /* ===== التشغيل ===== */

  function boot() {
    products = load();
    buildSelects();
    renderTable();
    wire();
    initTabs();
    initOrders();
    switchTab('orders');
    paintAdminEmail();
  }

  function paintAdminEmail() {
    var node = document.getElementById('admin-email');
    if (!node) return;
    var api = window.OrdersAPI;
    var email = '';
    try { email = sessionStorage.getItem('tabiba_admin_email') || ''; } catch (err) { email = ''; }
    if (api && api.backendName() === 'supabase') {
      node.textContent = email ? email : 'مش داخل بحساب الأدمن';
    } else {
      node.textContent = 'نسخة محلية';
    }
  }

  function buildSelects() {
    var categorySelect = document.getElementById('f-category');
    categorySelect.textContent = '';
    categories.forEach(function (category) {
      categorySelect.appendChild(new Option(category.name, category.id));
    });

    var seriesSelect = document.getElementById('f-series');
    seriesSelect.textContent = '';
    seriesSelect.appendChild(new Option('بدون سلسلة', ''));
    seriesList.forEach(function (series) {
      seriesSelect.appendChild(new Option(series.name, series.id));
    });
  }

  function wire() {
    document.getElementById('btn-new').addEventListener('click', function () {
      openForm(null);
    });

    document.getElementById('btn-cancel').addEventListener('click', closeForm);

    document.getElementById('admin-search').addEventListener('input', renderTable);

    document.getElementById('product-form').addEventListener('submit', onSubmit);

    document.getElementById('f-image').addEventListener('change', onPickImage);

    document.getElementById('f-image-path').addEventListener('input', function () {
      pendingImage = this.value.trim();
      previewImage(pendingImage);
    });

    document.getElementById('btn-export').addEventListener('click', exportJson);

    document.getElementById('file-import').addEventListener('change', importJson);

    document.getElementById('btn-password').addEventListener('click', function () {
      var next = prompt('كلمة السر الجديدة (على الأقل 4 حروف):');
      if (next === null) return;
      next = next.trim();
      if (next.length < 4) {
        alert('كلمة السر قصيرة.');
        return;
      }
      try {
        localStorage.setItem(PASSWORD_KEY, next);
        alert('تم تغيير كلمة السر على الجهاز ده.');
      } catch (err) {
        alert('مش قادر أحفظ كلمة السر على المتصفح ده.');
      }
    });

    document.getElementById('btn-reset').addEventListener('click', function () {
      if (!confirm('هترجع لكل المنتجات الأصلية والغي كل التعديلات المحفوظة. نكمل؟')) return;
      try { localStorage.removeItem(STORAGE_KEY); } catch (err) { /* تجاهل */ }
      products = (data.products || []).slice();
      renderTable();
      closeForm();
    });
  }

  /* ===== الجدول ===== */

  function renderTable() {
    var tbody = document.getElementById('admin-rows');
    var search = normalize(document.getElementById('admin-search').value || '');
    tbody.textContent = '';

    var visible = products.filter(function (product) {
      if (!search) return true;
      return normalize(product.name + ' ' + seriesName(product.series)).indexOf(search) !== -1;
    });

    visible.forEach(function (product) {
      var tr = document.createElement('tr');

      var tdImage = document.createElement('td');
      var img = document.createElement('img');
      img.src = product.image || '';
      img.alt = '';
      img.loading = 'lazy';
      tdImage.appendChild(img);
      tr.appendChild(tdImage);

      var tdName = document.createElement('td');
      tdName.setAttribute('data-label', 'الاسم');
      tdName.appendChild(el('span', 'row-name', product.name || ''));
      tr.appendChild(tdName);

      var tdPrice = document.createElement('td');
      tdPrice.setAttribute('data-label', 'السعر');
      tdPrice.textContent = product.price != null ? product.price + ' ج.م' : '—';
      tr.appendChild(tdPrice);

      var tdOld = document.createElement('td');
      tdOld.setAttribute('data-label', 'قبل الخصم');
      tdOld.textContent = product.oldPrice ? product.oldPrice + ' ج.م' : '—';
      tr.appendChild(tdOld);

      var tdSeries = document.createElement('td');
      tdSeries.setAttribute('data-label', 'السلسلة');
      tdSeries.textContent = seriesName(product.series);
      tr.appendChild(tdSeries);

      var tdActions = document.createElement('td');
      tdActions.setAttribute('data-label', 'إجراءات');
      var actions = el('div', 'row-actions');

      var edit = el('button', 'btn btn-small', 'تعديل');
      edit.type = 'button';
      edit.addEventListener('click', function () { openForm(product.id); });

      var del = el('button', 'btn btn-small btn-danger', 'حذف');
      del.type = 'button';
      del.addEventListener('click', function () {
        if (!confirm('تحذف «' + product.name + '»؟')) return;
        products = products.filter(function (item) { return item.id !== product.id; });
        if (save()) renderTable();
      });

      actions.appendChild(edit);
      actions.appendChild(del);
      tdActions.appendChild(actions);
      tr.appendChild(tdActions);

      tbody.appendChild(tr);
    });

    document.getElementById('list-empty').hidden = visible.length > 0;

    var stats = document.getElementById('admin-stats');
    var withOld = products.filter(function (p) { return Number(p.oldPrice) > Number(p.price); }).length;
    stats.textContent = 'عدد المنتجات: ' + products.length + ' — فيها خصم: ' + withOld;
  }

  /* ===== الفورم ===== */

  function openForm(id) {
    editingId = id || null;
    var product = id ? products.filter(function (p) { return p.id === id; })[0] : null;

    document.getElementById('form-panel').hidden = false;
    document.getElementById('form-title').textContent = product ? 'تعديل منتج' : 'منتج جديد';
    document.getElementById('f-id').value = product ? product.id : '';
    document.getElementById('f-name').value = product ? product.name : '';
    document.getElementById('f-price').value = product ? product.price : '';
    document.getElementById('f-old').value = product && product.oldPrice ? product.oldPrice : '';
    document.getElementById('f-note').value = product && product.note ? product.note : '';
    document.getElementById('f-category').value = product ? product.category : (categories[0] && categories[0].id) || 'office';
    document.getElementById('f-series').value = product ? (product.series || '') : '';
    document.getElementById('f-image-path').value = product && product.image && product.image.indexOf('data:') !== 0 ? product.image : '';

    pendingImage = product && product.image ? product.image : '';
    previewImage(pendingImage);

    document.getElementById('form-error').hidden = true;
    document.getElementById('f-name').focus();
    document.getElementById('form-panel').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function closeForm() {
    editingId = null;
    pendingImage = '';
    document.getElementById('form-panel').hidden = true;
    document.getElementById('product-form').reset();
  }

  function previewImage(src) {
    var box = document.getElementById('image-preview');
    box.textContent = '';
    if (!src) {
      box.textContent = 'مفيش صورة';
      return;
    }
    var img = document.createElement('img');
    img.src = src;
    img.alt = '';
    box.appendChild(img);
  }

  function onPickImage() {
    var file = this.files && this.files[0];
    if (!file) return;
    if (!/^image\//.test(file.type)) {
      alert('اختار ملف صورة.');
      return;
    }
    var reader = new FileReader();
    reader.onload = function () {
      compress(reader.result, function (dataUrl) {
        pendingImage = dataUrl;
        document.getElementById('f-image-path').value = '';
        previewImage(dataUrl);
      });
    };
    reader.readAsDataURL(file);
  }

  // تصغير الصورة قبل الحفظ: أعرض ضلع 720 بكسل، JPEG 0.82
  function compress(dataUrl, done) {
    var image = new Image();
    image.onload = function () {
      var maxWidth = 720;
      var scale = Math.min(1, maxWidth / image.width);
      var canvas = document.createElement('canvas');
      canvas.width = Math.round(image.width * scale);
      canvas.height = Math.round(image.height * scale);
      var ctx = canvas.getContext('2d');
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      done(canvas.toDataURL('image/jpeg', 0.82));
    };
    image.onerror = function () {
      alert('مش قادر أقرا الصورة دي. جرّب صورة تانية.');
    };
    image.src = dataUrl;
  }

  function onSubmit(event) {
    event.preventDefault();

    var name = document.getElementById('f-name').value.trim();
    var price = Number(document.getElementById('f-price').value);
    var oldPrice = Number(document.getElementById('f-old').value) || 0;
    var category = document.getElementById('f-category').value;
    var series = document.getElementById('f-series').value;
    var note = document.getElementById('f-note').value.trim();
    var error = document.getElementById('form-error');

    if (!name) {
      error.textContent = 'اكتب اسم المنتج.';
      error.hidden = false;
      return;
    }
    if (!isFinite(price) || price <= 0) {
      error.textContent = 'اكتب سعر صحيح أكبر من صفر.';
      error.hidden = false;
      return;
    }
    if (oldPrice && oldPrice <= price) {
      error.textContent = 'السعر قبل الخصم لازم يكون أكبر من السعر الحالي.';
      error.hidden = false;
      return;
    }
    error.hidden = true;

    var image = pendingImage || document.getElementById('f-image-path').value.trim();

    if (editingId) {
      products = products.map(function (product) {
        if (product.id !== editingId) return product;
        return {
          id: product.id,
          name: name,
          price: price,
          oldPrice: oldPrice || 0,
          category: category,
          series: series,
          image: image,
          note: note
        };
      });
    } else {
      products.unshift({
        id: uid(),
        name: name,
        price: price,
        oldPrice: oldPrice || 0,
        category: category,
        series: series,
        image: image,
        note: note
      });
    }

    if (!save()) return;
    closeForm();
    renderTable();
  }

  /* ===== التصدير والاستيراد ===== */

  function exportJson() {
    var payload = {
      shop: data.shop || {},
      categories: categories,
      series: seriesList,
      products: products
    };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = 'products.json';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function importJson() {
    var file = this.files && this.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var parsed = JSON.parse(reader.result);
        var list = Array.isArray(parsed) ? parsed : parsed.products;
        if (!Array.isArray(list)) throw new Error('bad shape');
        var clean = list.filter(function (item) {
          return item && item.name && isFinite(Number(item.price));
        }).map(function (item) {
          return {
            id: item.id || uid(),
            name: String(item.name),
            price: Number(item.price),
            oldPrice: Number(item.oldPrice) || 0,
            category: item.category || (categories[0] && categories[0].id) || 'office',
            series: item.series || '',
            image: item.image || '',
            note: item.note || ''
          };
        });
        if (!clean.length) throw new Error('empty');
        products = clean;
        if (!save()) return;
        renderTable();
        closeForm();
        alert('تم استيراد ' + clean.length + ' منتج.');
      } catch (err) {
        alert('الملف مش مقروء أو مش بصيغة products.json الصح.');
      }
    };
    reader.readAsText(file);
    this.value = '';
  }
  /* ===== التابات ===== */

  var currentTab = 'products';

  function initTabs() {
    var buttons = document.querySelectorAll('.admin-tab');
    Array.prototype.forEach.call(buttons, function (button) {
      button.addEventListener('click', function () {
        switchTab(button.getAttribute('data-tab'));
      });
    });
  }

  function switchTab(name) {
    currentTab = name;
    var productsTab = document.getElementById('tabbtn-products');
    var ordersTab = document.getElementById('tabbtn-orders');
    if (productsTab) productsTab.setAttribute('aria-selected', String(name === 'products'));
    if (ordersTab) ordersTab.setAttribute('aria-selected', String(name === 'orders'));
    document.getElementById('tab-products').hidden = name !== 'products';
    document.getElementById('tab-orders').hidden = name !== 'orders';
    if (name !== 'products') document.getElementById('form-panel').hidden = true;
    if (name === 'orders') refreshOrders();
  }

  /* ===== الطلبات ===== */

  var orders = [];

  function initOrders() {
    var api = window.OrdersAPI;
    var note = document.getElementById('orders-note');
    if (note && api) {
      note.textContent = api.backendName() === 'local'
        ? 'الطلبات بتتسجل على الجهاز ده بس (localStorage). عشان الطلبات توصلك من أي جهاز لازم نوصّل قاعدة بيانات.'
        : 'الطلبات جاية من قاعدة البيانات.';
    }
    var loginForm = document.getElementById('orders-login');
    if (loginForm) {
      loginForm.addEventListener('submit', function (event) {
        event.preventDefault();
        var error = document.getElementById('orders-login-error');
        if (error) error.hidden = true;
        api.signInAdmin(
          document.getElementById('orders-email').value.trim(),
          document.getElementById('orders-password').value
        ).then(function () {
          loginForm.hidden = true;
          document.getElementById('orders-password').value = '';
          try { sessionStorage.setItem('tabiba_admin_email', document.getElementById('orders-email').value.trim()); } catch (err) { /* تجاهل */ }
          paintAdminEmail();
          refreshOrders();
        }).catch(function (err) {
          if (error) {
            error.textContent = (err && (err.userMessage || err.message)) || 'الدخول فشل.';
            error.hidden = false;
          }
        });
      });
    }

    var logout = document.getElementById('btn-logout');
    if (logout) {
      logout.addEventListener('click', function () {
        if (window.OrdersAPI) window.OrdersAPI.signOutAdmin();
        try { sessionStorage.removeItem('tabiba_admin_email'); } catch (err) { /* تجاهل */ }
        try { sessionStorage.removeItem('tabiba_admin_unlocked'); } catch (err) { /* ignore */ }
        location.reload();
      });
    }

    var pwForm = document.getElementById('password-form');
    if (pwForm) {
      pwForm.addEventListener('submit', function (event) {
        event.preventDefault();
        var msg = document.getElementById('password-msg');
        var next = document.getElementById('new-password').value;
        var confirm = document.getElementById('confirm-password').value;
        var show = function (text, ok) {
          if (!msg) return;
          msg.hidden = false;
          msg.textContent = text;
          msg.style.color = ok ? 'var(--teal-dark)' : 'var(--sale)';
        };
        if (next.length < 8) { show('كلمة السر لازم 8 حروف على الأقل.', false); return; }
        if (next !== confirm) { show('كلمتين السر مش زي بعض.', false); return; }
        api.changePassword(next).then(function () {
          show('تم تغيير كلمة السر. إنت لسه داخل ومش محتاج تسجل دخول تاني.', true);
          pwForm.reset();
        }).catch(function (err) {
          show((err && (err.userMessage || err.message)) || 'مش قادر أغيّر كلمة السر.', false);
        });
      });
    }

    var refresh = document.getElementById('btn-orders-refresh');
    if (refresh) refresh.addEventListener('click', refreshOrders);
    var exportBtn = document.getElementById('btn-orders-export');
    if (exportBtn) exportBtn.addEventListener('click', exportOrders);
    refreshOrders();
  }

  function refreshOrders() {
    var api = window.OrdersAPI;
    if (!api) return;
    var loginForm = document.getElementById('orders-login');
    if (loginForm && api.backendName() === 'supabase' && !api.isAdminSignedIn()) {
      loginForm.hidden = false;
      var tbody0 = document.getElementById('orders-rows');
      if (tbody0) tbody0.textContent = '';
      var empty0 = document.getElementById('orders-empty');
      if (empty0) { empty0.hidden = false; empty0.textContent = 'سجّل دخول الأدمن عشان تشوف الطلبات.'; }
      return;
    }
    if (loginForm) loginForm.hidden = true;
    var pwRow = document.getElementById('password-form');
    if (pwRow && api.backendName() === 'supabase') pwRow.hidden = false;
    api.listOrders().then(function (list) {
      orders = list || [];
      paintOrders('');
      updateOrdersBadge();
    }).catch(function (err) {
      orders = [];
      paintOrders((err && (err.userMessage || err.message)) || 'مش قادر أقرأ الطلبات.');
      updateOrdersBadge();
    });
  }

  function updateOrdersBadge() {
    var badge = document.getElementById('orders-badge');
    if (!badge) return;
    var unread = orders.filter(function (order) {
      return !(order.status && (order.status.read || order.status.cancelled));
    }).length;
    badge.textContent = String(unread);
    badge.hidden = unread === 0;
  }

  function orderWhen(iso) {
    var date = new Date(iso);
    if (isNaN(date.getTime())) return '—';
    try {
      return date.toLocaleString('en-GB', {
        day: '2-digit', month: '2-digit', year: '2-digit',
        hour: '2-digit', minute: '2-digit'
      });
    } catch (err) {
      return date.toISOString().slice(0, 16).replace('T', ' ');
    }
  }

  function statusChip(order) {
    var status = order.status || {};
    var chip = el('span', 'order-status');
    if (status.cancelled) {
      chip.className += ' is-cancelled';
      chip.textContent = 'ملغي';
    } else if (status.done) {
      chip.className += ' is-done';
      chip.textContent = 'تم التوصيل';
    } else if (status.read) {
      chip.className += ' is-read';
      chip.textContent = 'مقروء';
    } else {
      chip.className += ' is-new';
      chip.textContent = 'جديد';
    }
    return chip;
  }

  function paintOrders(errorMessage) {
    var wrap = document.getElementById('orders-rows');
    if (!wrap) return;
    wrap.textContent = '';

    var empty = document.getElementById('orders-empty');
    if (empty) {
      empty.hidden = orders.length > 0;
      empty.textContent = errorMessage || 'مفيش طلبات لسه.';
    }

    orders.forEach(function (order) {
      var customer = order.customer || {};
      var status = order.status || {};

      var card = el('article', 'order-card');
      if (status.cancelled) card.className += ' is-cancelled';
      else if (status.done) card.className += ' is-done';
      else if (!status.read) card.className += ' is-new';

      var head = el('div', 'oc-head');
      head.appendChild(el('bdi', 'oc-id', order.id || '—'));
      head.appendChild(statusChip(order));
      card.appendChild(head);

      card.appendChild(el('p', 'oc-when', orderWhen(order.createdAt)));

      var info = el('div', 'oc-customer');
      info.appendChild(line('الاسم', customer.name || '—'));
      var phoneLine = el('p', 'oc-line');
      phoneLine.appendChild(el('span', null, 'الموبايل'));
      if (customer.phone) {
        var phoneLink = document.createElement('a');
        phoneLink.href = 'tel:' + customer.phone;
        phoneLink.appendChild(el('bdi', null, customer.phone));
        phoneLine.appendChild(phoneLink);
      } else {
        phoneLine.appendChild(el('b', null, '—'));
      }
      info.appendChild(phoneLine);
      info.appendChild(line('العنوان', customer.address || '—'));
      card.appendChild(info);

      if (customer.notes) card.appendChild(el('p', 'oc-notes', 'ملاحظة: ' + customer.notes));

      var items = el('ul', 'oc-items');
      (order.items || []).forEach(function (item) {
        var li = document.createElement('li');
        li.appendChild(el('bdi', null, '× ' + item.qty + ' '));
        li.appendChild(document.createTextNode(item.name || ''));
        items.appendChild(li);
      });
      card.appendChild(items);

      var foot = el('div', 'oc-foot');
      foot.appendChild(el('span', 'oc-total', (Number(order.total) || 0) + ' ج.م'));

      var actions = el('div', 'oc-actions');

      var doneBtn = el('button', 'oc-btn oc-btn-done', status.done ? 'رجّعه جديد' : 'تم التوصيل');
      doneBtn.type = 'button';
      doneBtn.addEventListener('click', function () {
        setOrderStatus(order.id, { done: !status.done, cancelled: false, read: true });
      });
      actions.appendChild(doneBtn);

      var cancelBtn = el('button', 'oc-btn oc-btn-cancel', status.cancelled ? 'إرجاع الطلب' : 'ملغي');
      cancelBtn.type = 'button';
      cancelBtn.addEventListener('click', function () {
        setOrderStatus(order.id, { cancelled: !status.cancelled, read: true });
      });
      actions.appendChild(cancelBtn);

      if (!status.read) {
        var readBtn = el('button', 'oc-btn', 'علّمه مقروء');
        readBtn.type = 'button';
        readBtn.addEventListener('click', function () {
          setOrderStatus(order.id, { read: true });
        });
        actions.appendChild(readBtn);
      }

      foot.appendChild(actions);
      card.appendChild(foot);

      wrap.appendChild(card);
    });
  }

  function line(label, value) {
    var p = el('p', 'oc-line');
    p.appendChild(el('span', null, label));
    p.appendChild(el('b', null, value));
    return p;
  }

  function setOrderStatus(id, patch) {
    var api = window.OrdersAPI;
    if (!api) return;
    api.updateOrderStatus(id, patch).then(function () {
      refreshOrders();
    }).catch(function (err) {
      alert((err && (err.userMessage || err.message)) || 'مش قادر أعدّل الطلب.');
    });
  }

  function exportOrders() {
    var blob = new Blob([JSON.stringify({ orders: orders }, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = 'orders.json';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }
})();
