/* مكتبة طيبة — منطق صفحة المتجر
   البيانات: window.SHOP_DATA (من assets/js/data.js) + أي تعديلات محفوظة من صفحة الأدمن.
   السلة والطلب: assets/js/orders-api.js */

(function () {
  'use strict';

  var STORAGE_KEY = 'tabiba_products_v1';
  var CART_KEY = 'tabiba_cart_v1';

  var data = window.SHOP_DATA || { shop: {}, categories: [], series: [], products: [] };
  var shop = data.shop || {};
  var categories = data.categories || [];
  var seriesList = data.series || [];

  /* ===== الحالة ===== */

  var state = {
    products: loadProducts(),
    query: '',
    category: '',
    series: ''
  };

  var cart = loadCart();

  function loadProducts() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length) return parsed;
      }
    } catch (err) {
      /* تجاهل: نكمل ببيانات الملف */
    }
    return (data.products || []).slice();
  }

  /* ===== أدوات مساعدة ===== */

  function normalize(text) {
    return String(text || '')
      .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي')
      .toLowerCase()
      .trim();
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function digitsOnly(value) {
    return String(value || '').replace(/[^0-9]/g, '');
  }

  function money(value) {
    var n = Number(value);
    if (!isFinite(n)) return '';
    return n.toLocaleString('en-US');
  }

  function discountPercent(price, oldPrice) {
    var p = Number(price);
    var o = Number(oldPrice);
    if (!isFinite(p) || !isFinite(o) || o <= p || o <= 0) return 0;
    return Math.round(((o - p) / o) * 100);
  }

  function seriesName(id) {
    for (var i = 0; i < seriesList.length; i++) {
      if (seriesList[i].id === id) return seriesList[i].name;
    }
    return id || 'منتجات متنوعة';
  }

  function seriesBlurb(id) {
    for (var i = 0; i < seriesList.length; i++) {
      if (seriesList[i].id === id && seriesList[i].blurb) return seriesList[i].blurb;
    }
    return '';
  }

  function findProduct(id) {
    for (var i = 0; i < state.products.length; i++) {
      if (state.products[i].id === id) return state.products[i];
    }
    return null;
  }

  /* ===== الهيدر والفوتر ===== */

  function fillStatic() {
    var name = shop.name || 'مكتبة طيبة';
    setText('shop-name', name);
    setText('shop-tagline', shop.tagline || 'أدوات مكتبية وأدوات منزلية');
    setText('footer-shop', name);
    setText('shipping-address', shop.address || '');
    setText('footer-address', shop.address || '');
    if (shop.shipping) setText('shipping-title', shop.shipping);

    var phones = shop.phones || [];
    if (phones.length) {
      setText('footer-phones', phones.join(' - '));
      setText('header-phone', phones[0]);
      var call = document.getElementById('header-call');
      if (call) call.setAttribute('href', 'tel:' + digitsOnly(phones[0]));
    }
  }

  function setText(id, value) {
    var node = document.getElementById(id);
    if (node) node.textContent = value;
  }

  /* ===== الفلاتر ===== */

  function buildControls() {
    var tabs = document.getElementById('category-tabs');
    if (tabs) {
      tabs.textContent = '';
      tabs.appendChild(makeTab('', 'كل الأقسام'));
      categories.forEach(function (category) {
        tabs.appendChild(makeTab(category.id, category.name));
      });
    }

    var select = document.getElementById('series-filter');
    if (select) {
      select.textContent = '';
      select.appendChild(new Option('كل السلاسل', ''));
      seriesList.forEach(function (series) {
        if (countFor({ series: series.id }) > 0) {
          select.appendChild(new Option(series.name, series.id));
        }
      });
    }

    var search = document.getElementById('search');
    if (search) {
      search.addEventListener('input', function () {
        state.query = search.value;
        toggleClear();
        render();
      });
    }

    var clear = document.getElementById('search-clear');
    if (clear) {
      clear.addEventListener('click', function () {
        if (search) search.value = '';
        state.query = '';
        toggleClear();
        render();
        if (search) search.focus();
      });
    }

    if (select) {
      select.addEventListener('change', function () {
        state.series = select.value;
        render();
      });
    }
  }

  function toggleClear() {
    var clear = document.getElementById('search-clear');
    if (clear) clear.hidden = !state.query;
  }

  function makeTab(value, label) {
    var button = el('button', 'tab', label);
    button.type = 'button';
    button.setAttribute('role', 'tab');
    button.setAttribute('aria-selected', String(state.category === value));
    button.addEventListener('click', function () {
      state.category = value;
      var tabs = document.getElementById('category-tabs');
      if (tabs) {
        Array.prototype.forEach.call(tabs.children, function (child) {
          child.setAttribute('aria-selected', String(child === button));
        });
      }
      render();
    });
    return button;
  }

  function countFor(filter) {
    return state.products.filter(function (product) {
      if (filter.series && product.series !== filter.series) return false;
      if (filter.category && product.category !== filter.category) return false;
      return true;
    }).length;
  }

  function matches(product) {
    if (state.category && product.category !== state.category) return false;
    if (state.series && product.series !== state.series) return false;
    var query = normalize(state.query);
    if (!query) return true;
    var haystack = normalize([
      product.name,
      seriesName(product.series),
      product.note
    ].join(' '));
    return query.split(/\s+/).every(function (word) {
      return haystack.indexOf(word) !== -1;
    });
  }

  /* ===== الرسم ===== */

  function render() {
    var root = document.getElementById('catalog');
    if (!root) return;
    root.textContent = '';

    var visible = state.products.filter(matches);

    var count = document.getElementById('result-count');
    if (count) {
      if (state.products.length === 0) {
        count.textContent = 'مفيش منتجات متسجلة لحد دلوقتي.';
      } else if (visible.length === state.products.length) {
        count.textContent = 'كل المنتجات: ' + state.products.length + ' منتج';
      } else {
        count.textContent = 'ظهر ' + visible.length + ' من ' + state.products.length + ' منتج';
      }
    }

    if (!visible.length) {
      var inCategory = state.products.filter(function (p) { return !state.category || p.category === state.category; });
      var message = inCategory.length
        ? 'مفيش نتايج للبحث ده. جرّب كلمة تانية أو اختار قسم مختلف.'
        : 'القسم ده لسه فاضي. أول ما توصل منتجات جديدة هتلاقيها هنا.';
      root.appendChild(el('p', 'empty', message));
      return;
    }

    var shownCategories = categories.filter(function (category) {
      return visible.some(function (product) { return product.category === category.id; });
    });

    shownCategories.forEach(function (category) {
      var section = el('section', 'category');
      section.setAttribute('aria-label', category.name);

      var head = el('div', 'category-head');
      head.appendChild(el('h2', 'category-title', category.name));
      var inCategory = visible.filter(function (p) { return p.category === category.id; });
      head.appendChild(el('span', 'category-count', inCategory.length + ' منتج'));
      section.appendChild(head);

      var order = seriesList.map(function (s) { return s.id; });
      var usedSeries = [];
      inCategory.forEach(function (product) {
        var id = product.series || '';
        if (usedSeries.indexOf(id) === -1) usedSeries.push(id);
      });
      usedSeries.sort(function (a, b) {
        var ia = order.indexOf(a);
        var ib = order.indexOf(b);
        if (ia === -1) ia = 999;
        if (ib === -1) ib = 999;
        return ia - ib;
      });

      usedSeries.forEach(function (seriesId) {
        var items = inCategory.filter(function (p) { return (p.series || '') === seriesId; });
        if (!items.length) return;

        var block = el('div', 'series');
        var seriesHead = el('div', 'series-head');
        seriesHead.appendChild(el('h3', 'series-title', seriesName(seriesId)));
        var blurb = seriesBlurb(seriesId);
        if (blurb) seriesHead.appendChild(el('p', 'series-blurb', blurb));
        block.appendChild(seriesHead);

        var grid = el('div', 'grid');
        items.forEach(function (product) {
          grid.appendChild(card(product));
        });
        block.appendChild(grid);
        section.appendChild(block);
      });

      root.appendChild(section);
    });
  }

  var eagerCards = 0;

  function card(product) {
    var article = el('article', 'card');

    var media = el('div', 'card-media');
    var img = document.createElement('img');
    img.src = product.image || '';
    img.alt = product.name || '';
    /* أول صف بيتحمل على طول، والباقي لما العميل ينزل ليه */
    img.loading = eagerCards < 4 ? 'eager' : 'lazy';
    img.decoding = 'async';
    if (eagerCards < 4) img.setAttribute('fetchpriority', 'high');
    eagerCards += 1;
    media.appendChild(img);

    var percent = discountPercent(product.price, product.oldPrice);
    if (percent > 0) {
      var badge = el('span', 'card-badge');
      badge.appendChild(el('bdi', null, '-' + percent + '%'));
      media.appendChild(badge);
    }
    article.appendChild(media);

    var body = el('div', 'card-body');
    body.appendChild(el('h4', 'card-name', product.name || ''));
    body.appendChild(el('p', 'card-series', seriesName(product.series)));

    var prices = el('p', 'card-prices');
    var now = el('span', 'price-now', money(product.price));
    prices.appendChild(now);
    prices.appendChild(el('span', 'price-cur', 'ج.م'));
    if (Number(product.oldPrice) > Number(product.price)) {
      prices.appendChild(el('span', 'price-old', money(product.oldPrice)));
    }
    body.appendChild(prices);

    if (product.note) body.appendChild(el('p', 'card-note', product.note));

    var add = el('button', 'card-order', '');
    add.type = 'button';
    add.setAttribute('data-add', product.id);
    body.appendChild(add);
    paintAddButton(add, cartQty(product.id));

    var phones = shop.phones || [];
    if (phones.length) {
      var call = document.createElement('a');
      call.className = 'card-call';
      call.href = 'tel:' + digitsOnly(phones[0]);
      call.appendChild(document.createTextNode('أو اتصل: '));
      var callNum = document.createElement('bdi');
      callNum.textContent = phones[0];
      call.appendChild(callNum);
      body.appendChild(call);
    }

    article.appendChild(body);
    return article;
  }

  function paintAddButton(button, qty) {
    button.textContent = qty > 0 ? 'في السلة (' + qty + ') — زوّد' : 'أضف للسلة';
    button.classList.toggle('is-in-cart', qty > 0);
  }

  /* ===== السلة ===== */

  function loadCart() {
    try {
      var raw = localStorage.getItem(CART_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.filter(function (line) {
            return line && line.id;
          }).map(function (line) {
            return { id: String(line.id), qty: Math.max(1, Math.min(99, Math.round(Number(line.qty) || 1))) };
          });
        }
      }
    } catch (err) { /* تجاهل */ }
    return [];
  }

  function saveCart() {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(cart));
    } catch (err) { /* تجاهل */ }
  }

  function cartQty(id) {
    for (var i = 0; i < cart.length; i++) {
      if (cart[i].id === id) return cart[i].qty;
    }
    return 0;
  }

  function flyToCart(sourceImage) {
    var target = document.getElementById('cart-open');
    if (!target || !sourceImage) return;
    var img = sourceImage.cloneNode();
    var from = sourceImage.getBoundingClientRect();
    var to = target.getBoundingClientRect();
    var w = Math.min(from.width, 120);
    var h = Math.min(from.height, 160);

    img.className = 'fly-thumb';
    img.style.left = from.left + 'px';
    img.style.top = from.top + 'px';
    img.style.width = w + 'px';
    img.style.height = h + 'px';
    document.body.appendChild(img);

    var dx = (to.left + to.width / 2) - (from.left + w / 2);
    var dy = (to.top + to.height / 2) - (from.top + h / 2);

    requestAnimationFrame(function () {
      img.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(.18)';
      img.style.opacity = '0.25';
    });

    setTimeout(function () {
      if (img.parentNode) img.parentNode.removeChild(img);
      target.classList.add('bump');
      setTimeout(function () { target.classList.remove('bump'); }, 420);
    }, 680);
  }

  function addToCart(product) {
    var qty = cartQty(product.id);
    if (qty > 0) {
      setQty(product.id, qty + 1);
    } else {
      cart.push({ id: product.id, qty: 1 });
      saveCart();
      afterCartChange();
    }
    toast('تمت إضافة «' + product.name + '» للسلة');
  }

  function setQty(id, qty) {
    qty = Math.max(0, Math.min(99, Math.round(Number(qty) || 0)));
    var found = false;
    cart = cart.map(function (line) {
      if (line.id !== id) return line;
      found = true;
      return { id: line.id, qty: qty };
    });
    if (!found && qty > 0) cart.push({ id: id, qty: qty });
    cart = cart.filter(function (line) { return line.qty > 0; });
    saveCart();
    afterCartChange();
  }

  function cartLines() {
    var lines = [];
    cart.forEach(function (line) {
      var product = findProduct(line.id);
      if (!product) return;
      lines.push({
        id: product.id,
        name: product.name,
        price: Number(product.price) || 0,
        qty: line.qty,
        image: product.image || ''
      });
    });
    return lines;
  }

  function cartTotal(lines) {
    return lines.reduce(function (sum, line) {
      return sum + line.price * line.qty;
    }, 0);
  }

  function cartCount() {
    return cart.reduce(function (sum, line) { return sum + line.qty; }, 0);
  }

  function afterCartChange() {
    updateCartBadge();
    renderCart();
    paintAllAddButtons();
  }

  function updateCartBadge() {
    var badge = document.getElementById('cart-count');
    var total = cartCount();
    if (badge) {
      badge.textContent = String(total);
      badge.hidden = total === 0;
    }
    var open = document.getElementById('cart-open');
    if (open) open.setAttribute('aria-label', 'السلة، فيها ' + total + ' منتج');
  }

  function paintAllAddButtons() {
    var buttons = document.querySelectorAll('[data-add]');
    Array.prototype.forEach.call(buttons, function (button) {
      paintAddButton(button, cartQty(button.getAttribute('data-add')));
    });
  }

  function renderCart() {
    var list = document.getElementById('cart-items');
    if (!list) return;
    list.textContent = '';

    var lines = cartLines();
    var empty = document.getElementById('cart-empty');
    var form = document.getElementById('order-form');
    var summary = document.getElementById('cart-summary');

    if (empty) empty.hidden = lines.length > 0;
    if (form) form.hidden = lines.length === 0;
    if (summary) summary.hidden = lines.length === 0;

    lines.forEach(function (line) {
      var row = el('div', 'cart-line');

      var thumb = document.createElement('img');
      thumb.src = line.image;
      thumb.alt = '';
      thumb.loading = 'lazy';
      row.appendChild(thumb);

      var info = el('div', 'cart-line-info');
      info.appendChild(el('p', 'cart-line-name', line.name));
      info.appendChild(el('p', 'cart-line-price', money(line.price) + ' ج.م'));
      row.appendChild(info);

      var stepper = el('div', 'stepper');
      var minus = el('button', 'step-btn', '−');
      minus.type = 'button';
      minus.setAttribute('aria-label', 'تقليل الكمية');
      minus.addEventListener('click', function () { setQty(line.id, line.qty - 1); });

      var value = el('span', 'step-value', String(line.qty));

      var plus = el('button', 'step-btn', '+');
      plus.type = 'button';
      plus.setAttribute('aria-label', 'زيادة الكمية');
      plus.addEventListener('click', function () { setQty(line.id, line.qty + 1); });

      stepper.appendChild(minus);
      stepper.appendChild(value);
      stepper.appendChild(plus);
      row.appendChild(stepper);

      var remove = el('button', 'cart-remove', 'حذف');
      remove.type = 'button';
      remove.addEventListener('click', function () { setQty(line.id, 0); });
      row.appendChild(remove);

      list.appendChild(row);
    });

    var totalNode = document.getElementById('cart-total');
    if (totalNode) totalNode.textContent = money(cartTotal(lines)) + ' ج.م';

    var countNode = document.getElementById('cart-lines-count');
    if (countNode) countNode.textContent = lines.length ? '(' + cartCount() + ' قطعة)' : '';
  }

  function openCart() {
    var drawer = document.getElementById('cart-drawer');
    var overlay = document.getElementById('cart-overlay');
    if (drawer) drawer.hidden = false;
    if (overlay) overlay.hidden = false;
    document.body.classList.add('is-cart-open');
    renderCart();
    var form = document.getElementById('order-form');
    var first = document.getElementById('order-name');
    if (first && form && !form.hidden) {
      setTimeout(function () { first.focus(); }, 120);
    }
  }

  function closeCart() {
    var drawer = document.getElementById('cart-drawer');
    var overlay = document.getElementById('cart-overlay');
    if (drawer) drawer.hidden = true;
    if (overlay) overlay.hidden = true;
    document.body.classList.remove('is-cart-open');
  }

  var toastTimer = null;
  function toast(message) {
    var node = document.getElementById('toast');
    if (!node) return;
    node.textContent = message;
    node.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { node.hidden = true; }, 2600);
  }

  /* ===== إرسال الطلب ===== */

  function submitOrder(event) {
    event.preventDefault();
    var form = event.target;
    var error = document.getElementById('order-error');
    var submit = document.getElementById('order-submit');
    var lines = cartLines();

    if (!lines.length) {
      if (error) { error.textContent = 'السلة فاضية.'; error.hidden = false; }
      return;
    }

    var payload = {
      customer: {
        name: document.getElementById('order-name').value,
        phone: document.getElementById('order-phone').value,
        address: document.getElementById('order-address').value,
        notes: document.getElementById('order-notes').value
      },
      items: lines
    };

    if (error) error.hidden = true;
    if (submit) { submit.disabled = true; submit.textContent = 'بنسجل الطلب…'; }

    var restore = function () {
      if (submit) { submit.disabled = false; submit.textContent = 'أرسل الطلب'; }
    };

    window.OrdersAPI.createOrder(payload).then(function (order) {
      cart = [];
      saveCart();
      afterCartChange();
      form.reset();
      restore();
      showOrderDone(order);
    }).catch(function (err) {
      restore();
      if (error) {
        error.textContent = (err && (err.userMessage || err.message)) || 'حصلت مشكلة، جرّب تاني.';
        error.hidden = false;
      }
    });
  }

  function showOrderDone(order) {
    var done = document.getElementById('order-done');
    var body = document.getElementById('cart-body');
    var form = document.getElementById('order-form');
    var summary = document.getElementById('cart-summary');
    if (!done) return;
    if (body) body.hidden = true;
    if (form) form.hidden = true;
    if (summary) summary.hidden = true;

    setText('order-number', order.id);
    setText('order-total-done', money(order.total) + ' ج.م');
    done.hidden = false;
  }

  function resetCartView() {
    var done = document.getElementById('order-done');
    var body = document.getElementById('cart-body');
    if (done) done.hidden = true;
    if (body) body.hidden = false;
    renderCart();
    closeCart();
  }

  /* ===== بدء التشغيل ===== */

  fillStatic();
  buildControls();
  render();
  updateCartBadge();
  renderCart();

  document.addEventListener('click', function (event) {
    var target = event.target;
    var add = target.closest ? target.closest('[data-add]') : null;
    if (add) {
      var product = findProduct(add.getAttribute('data-add'));
      if (product) {
        var cardEl = add.closest ? add.closest('.card') : null;
        var thumb = cardEl ? cardEl.querySelector('.card-media img') : null;
        flyToCart(thumb);
        addToCart(product);
      }
      return;
    }
    var byId = function (id) {
      return target.id === id || (target.closest && target.closest('#' + id));
    };
    if (byId('cart-open')) { openCart(); return; }
    if (byId('cart-close')) { closeCart(); return; }
    if (byId('cart-overlay')) { closeCart(); return; }
    if (byId('order-done-close')) { resetCartView(); return; }
  });

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') closeCart();
  });

  var form = document.getElementById('order-form');
  if (form) form.addEventListener('submit', submitOrder);

  var note = document.getElementById('backend-note');
  if (note && window.OrdersAPI && window.OrdersAPI.backendName() === 'local') {
    note.hidden = false;
  }
})();
