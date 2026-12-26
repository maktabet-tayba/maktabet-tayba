/* مكتبة طيبة — تتبع الطلب
   بيدور بالرقم بس، وبيعرض الحالة والأصناف والإجمالي والتاريخ والمنطقة — مش العنوان الكامل. */

(function () {
  'use strict';

  var api = window.OrdersAPI;
  var form = document.getElementById('track-form');
  var input = document.getElementById('track-phone');
  var button = document.getElementById('track-submit');
  var error = document.getElementById('track-error');
  var results = document.getElementById('track-results');

  var STEPS = [
    ['new', 'الطلب اتسجل'],
    ['shipped', 'تم الشحن'],
    ['done', 'تم التوصيل'],
    ['received', 'تم الاستلام']
  ];

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function money(value) {
    return (Math.round(Number(value) || 0)).toLocaleString('en-US') + ' ج.م';
  }

  function whenText(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    try {
      return d.toLocaleString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch (err) {
      return String(iso).slice(0, 16).replace('T', ' ');
    }
  }

  function stageOf(status) {
    var s = status || {};
    if (s.cancelled) return { key: 'cancelled', label: 'ملغي', index: -1 };
    if (s.received) return { key: 'received', label: 'تم الاستلام', index: 3 };
    if (s.done) return { key: 'done', label: 'تم التوصيل', index: 2 };
    if (s.shipped) return { key: 'shipped', label: 'تم الشحن', index: 1 };
    return { key: 'new', label: 'جديد', index: 0 };
  }

  function stepsHtml(stage) {
    if (stage.key === 'cancelled') {
      return '<p class="trk-cancel-banner">الطلب ده اتلغى. لو محتاج حاجة منه كلمنا.</p>';
    }
    return '<div class="trk-steps">' + STEPS.map(function (step, i) {
      var cls = i < stage.index ? 'done' : (i === stage.index ? 'done current' : '');
      return '<div class="trk-step ' + cls + '">' +
        '<span class="trk-dot" aria-hidden="true"></span>' +
        '<span class="trk-step-label">' + step[1] + '</span>' +
      '</div>';
    }).join('') + '</div>';
  }

  function orderHtml(order) {
    var stage = stageOf(order.status);
    var items = (order.items || []).map(function (item) {
      var qty = Number(item.qty) || 0;
      var price = Number(item.price) || 0;
      return '<li><span>' + esc(item.name) + ' × ' + qty + '</span><span>' + money(price * qty) + '</span></li>';
    }).join('');

    return '<article class="trk-card trk-result">' +
      '<div class="trk-head">' +
        '<bdi class="trk-id">' + esc(order.id) + '</bdi>' +
        '<span class="trk-chip ' + stage.key + '">' + stage.label + '</span>' +
      '</div>' +
      '<p class="trk-when">' + esc(whenText(order.createdAt)) + '</p>' +
      stepsHtml(stage) +
      '<ul class="trk-items">' + items + '</ul>' +
      '<div class="trk-foot-row">' +
        '<span class="trk-total">' + money(order.total) + '</span>' +
        (order.area ? '<span class="trk-area">' + esc(order.area) + '</span>' : '') +
      '</div>' +
    '</article>';
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    if (error) error.hidden = true;
    var phone = input.value.trim();
    if (phone.replace(/\D/g, '').length < 8) {
      if (error) { error.textContent = 'اكتب رقم موبايل صحيح.'; error.hidden = false; }
      return;
    }
    button.disabled = true;
    button.textContent = 'بندوّر…';
    results.innerHTML = '';

    api.trackOrders(phone).then(function (list) {
      button.disabled = false;
      button.textContent = 'اعرض طلباتي';
      if (!list || !list.length) {
        results.innerHTML = '<div class="trk-empty">مفيش طلبات بالرقم ده. اتأكد من الرقم اللي طلبت بيه، أو اتصل بينا.</div>';
        return;
      }
      results.innerHTML = list.map(orderHtml).join('');
    }).catch(function (err) {
      button.disabled = false;
      button.textContent = 'اعرض طلباتي';
      if (error) {
        error.textContent = (err && (err.userMessage || err.message)) || 'مش قادر أجيب الطلبات دلوقتي. جرّب تاني.';
        error.hidden = false;
      }
    });
  });
})();
