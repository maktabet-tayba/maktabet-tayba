/* مكتبة طيبة — طبقة بيانات الطلبات (Orders API)
   ------------------------------------------------------------------
   الواجهة اللي بقية الكود بيستخدمها (ومش بيتغير لو الباك-إند اتغير):
     OrdersAPI.createOrder({ customer: {name, phone, address, notes}, items: [{id,name,price,qty}] })
     OrdersAPI.listOrders()
     OrdersAPI.updateOrderStatus(orderId, { read: true }) أو { done: true }
     OrdersAPI.configure({ backend: 'firestore', projectId: '...', apiKey: '...' })
     OrdersAPI.signInAdmin(email, password) / signOutAdmin() / isAdminSignedIn()
     OrdersAPI.backendName()

   الباك-إند الحالي: local (localStorage) — الطلبات بتتسجل على نفس الجهاز بس.
   الباك-إند التاني: firestore — جاهز للتشغيل بعد ما نعمل مشروع Firebase،
   من غير ما نلمس index.html ولا admin.html ولا shop.js ولا admin.js.
   (كود firestore متكتب على واجهة REST بتاعة جوجل، من غير أي مكتبة خارجية،
   لكنه متجربش لسه لأن مفيش مشروع Firebase لحد دلوقتي.)
   ------------------------------------------------------------------ */

(function (global) {
  'use strict';

  var ORDERS_KEY = 'tabiba_orders_v1';
  var TOKEN_KEY = 'tabiba_admin_token';
  var COLLECTION = 'orders';

  var config = {
    backend: 'supabase',                 // 'supabase' | 'local'
    supabaseUrl: 'https://dvtlfmimhgmmsvufnbem.supabase.co',
    supabaseKey: 'sb_publishable_OJlTiAOI_tCetsppl99NxQ_q-AzU2wa',
    table: 'orders'
  };

  /* ===== أدوات عامة ===== */

  function pad(value, size) {
    var text = String(value);
    while (text.length < size) text = '0' + text;
    return text;
  }

  function dayStamp(date) {
    return String(date.getFullYear()).slice(2) + pad(date.getMonth() + 1, 2) + pad(date.getDate(), 2);
  }

  function makeOrderId(existing) {
    var stamp = 'T-' + dayStamp(new Date()) + '-';
    var max = 0;
    (existing || []).forEach(function (order) {
      if (!order || typeof order.id !== 'string' || order.id.indexOf(stamp) !== 0) return;
      var n = parseInt(order.id.slice(stamp.length), 10);
      if (isFinite(n) && n > max) max = n;
    });
    return stamp + pad(max + 1, 3);
  }

  function text(value, max) {
    return String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, max);
  }

  function digits(value) {
    return String(value == null ? '' : value).replace(/[^0-9]/g, '');
  }

  function fail(message) {
    var error = new Error(message);
    error.userMessage = message;
    throw error;
  }

  // يبني طلب نضيف من مدخلات الفورم، ويتحقق من البيانات
  function buildOrder(input, existing) {
    input = input || {};
    var customer = input.customer || {};

    var name = text(customer.name, 80);
    var phone = digits(customer.phone);
    var address = text(customer.address, 300);
    var notes = text(customer.notes, 500);

    if (name.length < 3) fail('اكتب اسمك بالكامل.');
    if (phone.length < 10) fail('اكتب رقم موبايل صحيح (11 رقم).');
    if (address.length < 8) fail('اكتب العنوان بالتفصيل (المحافظة والحي والشارع).');

    var items = (input.items || []).map(function (item) {
      return {
        id: String(item.id || ''),
        name: text(item.name, 200),
        price: Math.max(0, Math.round(Number(item.price) || 0)),
        qty: Math.max(1, Math.min(99, Math.round(Number(item.qty) || 1)))
      };
    }).filter(function (item) {
      return item.name && item.qty > 0;
    });

    if (!items.length) fail('السلة فاضية، ضيف منتج الأول.');

    var total = items.reduce(function (sum, item) {
      return sum + item.price * item.qty;
    }, 0);

    return {
      id: makeOrderId(existing),
      createdAt: new Date().toISOString(),
      customer: { name: name, phone: phone, address: address, notes: notes },
      items: items,
      total: total,
      status: { read: false, done: false }
    };
  }

  /* ===== الباك-إند المحلي ===== */

  function readLocal() {
    try {
      var raw = global.localStorage.getItem(ORDERS_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (err) { /* تجاهل */ }
    return [];
  }

  function writeLocal(list) {
    try {
      global.localStorage.setItem(ORDERS_KEY, JSON.stringify(list));
    } catch (err) {
      fail('مساحة المتصفح اتملت، مش قادر أسجل الطلب. جرّب تمسح بيانات قديمة.');
    }
  }

  function byNewest(a, b) {
    return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
  }

  var localAdapter = {
    name: 'local',
    createOrder: function (input) {
      return new Promise(function (resolve) {
        var list = readLocal();
        var order = buildOrder(input, list);
        list.push(order);
        writeLocal(list);
        resolve(order);
      });
    },
    listOrders: function () {
      return new Promise(function (resolve) {
        resolve(readLocal().slice().sort(byNewest));
      });
    },
    updateOrderStatus: function (id, patch) {
      return new Promise(function (resolve) {
        var list = readLocal();
        var found = null;
        list = list.map(function (order) {
          if (order.id !== id) return order;
          found = {
            id: order.id,
            createdAt: order.createdAt,
            customer: order.customer,
            items: order.items,
            total: order.total,
            status: localStatus(order.status, patch)
          };
          return found;
        });
        if (!found) fail('الطلب ده مش موجود على الجهاز ده.');
        writeLocal(list);
        resolve(found);
      });
    }
  };

  /* ===== الباك-إند على Firestore (REST، من غير مكتبات) ===== */

  /* جلسة الأدمن بتتحفظ في localStorage (مش sessionStorage) عشان تفضل بعد ما الصفحة تقفل،
     وبتحتفظ بالـ refresh_token عشان تتجدد لوحدها من غير شاشة دخول. */
  var SESSION_KEY = 'tabiba_admin_session';

  function readSession() {
    try {
      var raw = global.localStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (err) { return null; }
  }

  function writeSession(session) {
    try {
      if (session && (session.access_token || session.refresh_token)) {
        global.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      } else {
        global.localStorage.removeItem(SESSION_KEY);
      }
    } catch (err) { /* تجاهل */ }
  }

  function adminToken() {
    var session = readSession();
    return (session && session.access_token) || '';
  }

  function setAdminToken(token) {
    if (!token) { writeSession(null); return; }
    writeSession({ access_token: token, refresh_token: '', expires_at: Date.now() + 3600 * 1000 });
  }

  function storeAuth(body) {
    if (!body || !body.access_token) return;
    writeSession({
      access_token: body.access_token,
      refresh_token: body.refresh_token || '',
      expires_at: Date.now() + (Number(body.expires_in) || 3600) * 1000
    });
  }

  /* بيرجّع توكن صالح، ويجدده لو انتهى أو قرب ينتهي. */
  function ensureToken() {
    var session = readSession();
    if (!session || (!session.access_token && !session.refresh_token)) return Promise.resolve('');
    if (session.access_token && session.expires_at && session.expires_at > Date.now() + 60000) {
      return Promise.resolve(session.access_token);
    }
    if (!session.refresh_token) return Promise.resolve(session.access_token || '');
    return request(sbUrl('/auth/v1/token?grant_type=refresh_token'), {
      method: 'POST',
      headers: { apikey: config.supabaseKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: session.refresh_token })
    }).then(function (body) {
      if (!body || !body.access_token) { writeSession(null); return ''; }
      writeSession({
        access_token: body.access_token,
        refresh_token: body.refresh_token || session.refresh_token,
        expires_at: Date.now() + (Number(body.expires_in) || 3600) * 1000
      });
      return body.access_token;
    }).catch(function () {
      writeSession(null);
      return '';
    });
  }

  function firestoreUrl(path) {
    if (!config.projectId) fail('مشروع Firebase مش متظبط: projectId ناقص.');
    return 'https://firestore.googleapis.com/v1/projects/' + encodeURIComponent(config.projectId) +
      '/databases/(default)/documents/' + (path || COLLECTION);
  }

  function withKey(url) {
    if (!config.apiKey) fail('مفتاح المشروع (apiKey) ناقص.');
    return url + (url.indexOf('?') === -1 ? '?' : '&') + 'key=' + encodeURIComponent(config.apiKey);
  }

  function toValue(value) {
    if (value === null || value === undefined) return { nullValue: null };
    if (typeof value === 'number') return { doubleValue: value };
    if (typeof value === 'boolean') return { booleanValue: value };
    if (Array.isArray(value)) return { arrayValue: { values: value.map(toValue) } };
    if (typeof value === 'object') return { mapValue: { fields: toFields(value) } };
    return { stringValue: String(value) };
  }

  function toFields(object) {
    var fields = {};
    Object.keys(object || {}).forEach(function (key) {
      fields[key] = toValue(object[key]);
    });
    return fields;
  }

  function fromValue(value) {
    if (!value) return null;
    if ('stringValue' in value) return value.stringValue;
    if ('doubleValue' in value) return Number(value.doubleValue);
    if ('integerValue' in value) return Number(value.integerValue);
    if ('booleanValue' in value) return !!value.booleanValue;
    if ('nullValue' in value) return null;
    if ('timestampValue' in value) return value.timestampValue;
    if ('arrayValue' in value) return (value.arrayValue.values || []).map(fromValue);
    if ('mapValue' in value) return fromFields(value.mapValue.fields);
    return null;
  }

  function fromFields(fields) {
    var out = {};
    Object.keys(fields || {}).forEach(function (key) {
      out[key] = fromValue(fields[key]);
    });
    return out;
  }

  function request(url, options) {
    return global.fetch(url, options).then(function (response) {
      return response.text().then(function (body) {
        var parsed = null;
        try { parsed = body ? JSON.parse(body) : null; } catch (err) { parsed = null; }
        if (!response.ok) {
          var message = (parsed && ((parsed.error && parsed.error.message) || parsed.msg ||
            parsed.message || parsed.error_description || parsed.error_code)) || ('HTTP ' + response.status);
          fail('مش قادر أوصل لقاعدة البيانات: ' + message);
        }
        return parsed;
      });
    });
  }

  var firestoreAdapter = {
    name: 'firestore',
    createOrder: function (input) {
      return Promise.resolve().then(function () {
        var order = buildOrder(input, []);
        return request(withKey(firestoreUrl() + '?documentId=' + encodeURIComponent(order.id)), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fields: toFields(order) })
        }).then(function () {
          return order;
        });
      });
    },
    listOrders: function () {
      return Promise.resolve().then(function () {
        var token = adminToken();
        if (!token) fail('محتاج تسجيل دخول الأدمن الأول عشان تشوف الطلبات.');
        return request(withKey(firestoreUrl() + '?pageSize=300&orderBy=createdAt%20desc'), {
          headers: { Authorization: 'Bearer ' + token }
        }).then(function (body) {
          var docs = (body && body.documents) || [];
          return docs.map(function (doc) {
            var order = fromFields(doc.fields);
            if (!order.id) order.id = String(doc.name || '').split('/').pop();
            return order;
          }).sort(byNewest);
        });
      });
    },
    updateOrderStatus: function (id, patch) {
      return Promise.resolve().then(function () {
        var token = adminToken();
        if (!token) fail('محتاج تسجيل دخول الأدمن الأول.');
        var mask = [];
        var fields = { status: { mapValue: { fields: {} } } };
        if (patch && patch.read != null) {
          mask.push('status.read');
          fields.status.mapValue.fields.read = { booleanValue: !!patch.read };
        }
        if (patch && patch.done != null) {
          mask.push('status.done');
          fields.status.mapValue.fields.done = { booleanValue: !!patch.done };
        }
        var query = mask.map(function (field) { return 'updateMask.fieldPaths=' + encodeURIComponent(field); }).join('&');
        return request(withKey(firestoreUrl() + '/' + encodeURIComponent(id) + '?' + query), {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
          body: JSON.stringify({ fields: fields })
        }).then(function (doc) {
          var order = fromFields(doc && doc.fields);
          if (!order.id) order.id = id;
          return order;
        });
      });
    }
  };

  /* ===== تسجيل دخول الأدمن (Firebase Auth REST) ===== */

  function signInAdmin(email, password) {
    if (config.backend === 'supabase') {
      return sbSignIn(email, password);
    }
    if (config.backend !== 'firestore') {
      return Promise.resolve({ skipped: true });
    }
    return Promise.resolve().then(function () {
      if (!config.apiKey) fail('مفتاح المشروع (apiKey) ناقص.');
      return request('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' +
        encodeURIComponent(config.apiKey), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email, password: password, returnSecureToken: true })
      }).then(function (body) {
        if (!body || !body.idToken) fail('تسجيل الدخول فشل.');
        setAdminToken(body.idToken);
        return body;
      });
    });
  }

  /* ===== الباك-إند على Supabase (REST، من غير مكتبات) ===== */

  function sbUrl(path) {
    if (!config.supabaseUrl) fail('عنوان مشروع Supabase ناقص.');
    return config.supabaseUrl.replace(/\/$/, '') + path;
  }

  function sbHeaders(withAuth) {
    var headers = { apikey: config.supabaseKey, 'Content-Type': 'application/json' };
    var token = adminToken();
    if (withAuth && token) headers.Authorization = 'Bearer ' + token;
    return headers;
  }

  function rowToOrder(row) {
    return {
      id: row.id,
      createdAt: row.created_at,
      customer: row.customer || {},
      items: row.items || [],
      total: Number(row.total) || 0,
      status: row.status || { read: false, done: false }
    };
  }

  function sbSignIn(email, password) {
    return request(sbUrl('/auth/v1/token?grant_type=password'), {
      method: 'POST',
      headers: sbHeaders(false),
      body: JSON.stringify({ email: email, password: password })
    }).then(function (body) {
      if (!body || !body.access_token) fail('تسجيل الدخول فشل.');
      storeAuth(body);
      return body;
    });
  }

  var supabaseAdapter = {
    name: 'supabase',
    createOrder: function (input) {
      return Promise.resolve().then(function () {
        var order = buildOrder(input, []);
        /* رقم الطلب بيتولّد في قاعدة البيانات (trigger + sequence) عشان يبقى فريد
           مهما كان اللي العميل شايفه. العميل مابيبعتش id خالص. */
        return request(sbUrl('/rest/v1/rpc/create_order'), {
          method: 'POST',
          headers: sbHeaders(false),
          body: JSON.stringify({
            p_customer: order.customer,
            p_items: order.items,
            p_total: order.total
          })
        }).then(function (id) {
          order.id = typeof id === 'string' ? id : order.id;
          return order;
        });
      });
    },
    listOrders: function () {
      return ensureToken().then(function (token) {
        if (!token) fail('محتاج تسجيل دخول الأدمن الأول عشان تشوف الطلبات.');
        return request(sbUrl('/rest/v1/' + config.table + '?select=*&order=created_at.desc&limit=300'), {
          headers: sbHeaders(true)
        }).then(function (rows) {
          return (rows || []).map(rowToOrder);
        });
      });
    },
    updateOrderStatus: function (id, patch) {
      return ensureToken().then(function (token) {
        if (!token) fail('محتاج تسجيل دخول الأدمن الأول.');
        return request(sbUrl('/rest/v1/' + config.table + '?id=eq.' + encodeURIComponent(id) + '&select=status'), {
          headers: sbHeaders(true)
        }).then(function (rows) {
          var current = (rows && rows[0] && rows[0].status) || {};
          var KEYS = ['shipped', 'done', 'received', 'cancelled'];
          var next = {
            read: patch && patch.read != null ? !!patch.read : !!current.read,
            shipped: !!current.shipped,
            done: !!current.done,
            received: !!current.received,
            cancelled: !!current.cancelled
          };
          KEYS.forEach(function (key) {
            if (patch && patch[key] != null) {
              next[key] = !!patch[key];
              if (patch[key]) {
                KEYS.forEach(function (other) { if (other !== key) next[other] = false; });
              }
            }
          });
          return request(sbUrl('/rest/v1/' + config.table + '?id=eq.' + encodeURIComponent(id)), {
            method: 'PATCH',
            headers: Object.assign(sbHeaders(true), { Prefer: 'return=representation' }),
            body: JSON.stringify({ status: next })
          }).then(function (updated) {
            var row = (updated && updated[0]) || null;
            return row ? rowToOrder(row) : { id: id, status: next };
          });
        });
      });
    }
  };

  function changePassword(newPassword) {
    return ensureToken().then(function (token) {
      if (!token) fail('محتاج تسجيل دخول الأدمن الأول.');
      if (!newPassword || String(newPassword).length < 8) fail('كلمة السر لازم 8 حروف على الأقل.');
      return request(sbUrl('/auth/v1/user'), {
        method: 'PUT',
        headers: { apikey: config.supabaseKey, 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({ password: String(newPassword) })
      }).then(function () {
        return { ok: true };
      });
    });
  }

  function deleteOrder(id) {
    return ensureToken().then(function (token) {
      if (!token) fail('محتاج تسجيل دخول الأدمن الأول.');
      if (!id) fail('الطلب مش محدد.');
      return request(sbUrl('/rest/v1/' + config.table + '?id=eq.' + encodeURIComponent(id)), {
        method: 'DELETE',
        headers: Object.assign(sbHeaders(true), { Prefer: 'return=minimal' })
      }).then(function () {
        return { ok: true, id: id };
      });
    });
  }

  function localStatus(current, patch) {
    current = current || {};
    var KEYS = ['shipped', 'done', 'received', 'cancelled'];
    var next = {
      read: patch && patch.read != null ? !!patch.read : !!current.read,
      shipped: !!current.shipped,
      done: !!current.done,
      received: !!current.received,
      cancelled: !!current.cancelled
    };
    KEYS.forEach(function (key) {
      if (patch && patch[key] != null) {
        next[key] = !!patch[key];
        if (patch[key]) {
          KEYS.forEach(function (other) { if (other !== key) next[other] = false; });
        }
      }
    });
    return next;
  }

  function trackOrders(phone) {
    return Promise.resolve().then(function () {
      if (!String(phone || '').replace(/\D/g, '')) fail('اكتب رقم الموبايل الأول.');
      return request(sbUrl('/rest/v1/rpc/track_orders'), {
        method: 'POST',
        headers: sbHeaders(false),
        body: JSON.stringify({ p_phone: String(phone) })
      }).then(function (rows) {
        return (rows || []).map(function (row) {
          return {
            id: row.id,
            createdAt: row.created_at,
            status: row.status || {},
            total: Number(row.total) || 0,
            items: row.items || [],
            area: row.area || ''
          };
        });
      });
    });
  }

  function whoAmI() {
    return ensureToken().then(function (token) {
      if (!token) return { email: '' };
      return request(sbUrl('/auth/v1/user'), {
        headers: { apikey: config.supabaseKey, Authorization: 'Bearer ' + token }
      }).then(function (body) {
        return { email: (body && body.email) || '' };
      });
    });
  }

  function requestPasswordReset(email, redirectTo) {
    return Promise.resolve().then(function () {
      if (!email) fail('اكتب إيميلك الأول.');
      var url = sbUrl('/auth/v1/recover' + (redirectTo ? '?redirect_to=' + encodeURIComponent(redirectTo) : ''));
      return request(url, {
        method: 'POST',
        headers: sbHeaders(false),
        body: JSON.stringify({ email: String(email) })
      }).then(function () {
        return { ok: true };
      });
    });
  }

  function updatePasswordWithToken(token, newPassword) {
    return Promise.resolve().then(function () {
      if (!token) fail('اللينك ده مش شغال أو انتهت صلاحيته. اطلب لينك جديد.');
      if (!newPassword || String(newPassword).length < 8) fail('كلمة السر لازم 8 حروف على الأقل.');
      return request(sbUrl('/auth/v1/user'), {
        method: 'PUT',
        headers: { apikey: config.supabaseKey, 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({ password: String(newPassword) })
      }).then(function () {
        return { ok: true };
      });
    });
  }

  function adapter() {
    if (config.backend === 'supabase') return supabaseAdapter;
    if (config.backend === 'firestore') return firestoreAdapter;
    return localAdapter;
  }

  /* ===== الواجهة ===== */

  var OrdersAPI = {
    configure: function (next) {
      if (!next) return config;
      Object.keys(next).forEach(function (key) { config[key] = next[key]; });
      return config;
    },
    backendName: function () { return adapter().name; },
    createOrder: function (input) { return adapter().createOrder(input); },
    listOrders: function () { return adapter().listOrders(); },
    updateOrderStatus: function (id, patch) { return adapter().updateOrderStatus(id, patch); },
    signInAdmin: signInAdmin,
    changePassword: changePassword,
    requestPasswordReset: requestPasswordReset,
    whoAmI: whoAmI,
    deleteOrder: deleteOrder,
    trackOrders: trackOrders,
    updatePasswordWithToken: updatePasswordWithToken,
    adoptSession: function (token) { setAdminToken(token); },
    signOutAdmin: function () { writeSession(null); },
    isAdminSignedIn: function () {
      var session = readSession();
      return !!(session && (session.access_token || session.refresh_token));
    },
    refreshSession: ensureToken,
    makeOrderId: makeOrderId,
    buildOrder: buildOrder
  };

  global.OrdersAPI = OrdersAPI;
})(window);
