/* ============================================================
   KIRANA 2.0 — GLOBAL.JS
   Frontend-only data layer (localStorage as mock DB)
   - Session, Auth, Cart, Products, Orders, Reviews
   - All modules MUST use KC.* helpers (single source of truth)
   ============================================================ */

(function (window) {
  "use strict";

  /* ---------- STORAGE KEYS ---------- */
  var KEYS = {
    USERS: "kc_users",
    SESSION: "kc_session",
    CART: "kc_cart",
    PRODUCTS: "kc_products",
    ORDERS: "kc_orders",
    REVIEWS: "kc_reviews",
    SHOP_SETTINGS: "kc_shop_settings",
    NOTIFICATIONS: "kc_notifications"
  };

  /* ---------- SAFE STORAGE HELPERS ---------- */
  function safeGet(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (raw === null || raw === undefined) return fallback;
      return JSON.parse(raw);
    } catch (e) {
      console.warn("KC.safeGet failed for key:", key, e);
      return fallback;
    }
  }

  function safeSet(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      console.error("KC.safeSet failed for key:", key, e);
      return false;
    }
  }

  function safeRemove(key) {
    try {
      localStorage.removeItem(key);
      return true;
    } catch (e) {
      return false;
    }
  }

  /* ---------- GENERIC GET/SET ---------- */
  function get(key, fallback) {
    return safeGet(key, fallback === undefined ? null : fallback);
  }

  function set(key, value) {
    return safeSet(key, value);
  }

  function remove(key) {
    return safeRemove(key);
  }

  /* ---------- ID GENERATOR ---------- */
  function uid(prefix) {
    var p = prefix || "id";
    return p + "_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
  }

  /* ---------- FORMAT HELPERS ---------- */
  function formatINR(amount) {
    var n = Number(amount);
    if (isNaN(n)) n = 0;
    try {
      return "\u20B9" + n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
    } catch (e) {
      return "\u20B9" + n;
    }
  }

  function formatDate(iso) {
    if (!iso) return "-";
    try {
      var d = new Date(iso);
      if (isNaN(d.getTime())) return iso;
      return d.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric"
      });
    } catch (e) {
      return iso;
    }
  }

  function formatDateTime(iso) {
    if (!iso) return "-";
    try {
      var d = new Date(iso);
      if (isNaN(d.getTime())) return iso;
      return d.toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      });
    } catch (e) {
      return iso;
    }
  }

  function escapeHTML(str) {
    if (str === null || str === undefined) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  /* ---------- TOAST ---------- */
  function toast(message, type) {
    var existing = document.getElementById("kc-toast");
    if (existing) existing.remove();

    var t = document.createElement("div");
    t.id = "kc-toast";
    t.textContent = message;
    t.style.cssText = [
      "position:fixed",
      "bottom:24px",
      "right:24px",
      "padding:12px 20px",
      "border-radius:10px",
      "color:#fff",
      "font-weight:600",
      "font-size:.9rem",
      "box-shadow:0 8px 24px rgba(0,0,0,.2)",
      "z-index:99999",
      "opacity:0",
      "transform:translateY(20px)",
      "transition:.3s",
      "background:" + (type === "error" ? "#b91c1c" : type === "success" ? "#166534" : "#183153")
    ].join(";");
    document.body.appendChild(t);
    requestAnimationFrame(function () {
      t.style.opacity = "1";
      t.style.transform = "translateY(0)";
    });
    setTimeout(function () {
      t.style.opacity = "0";
      t.style.transform = "translateY(20px)";
      setTimeout(function () { t.remove(); }, 300);
    }, 2400);
  }

  /* ============================================================
     SESSION / AUTH
     ============================================================ */
  function getSession() {
    return safeGet(KEYS.SESSION, null);
  }

  function setSession(session) {
    if (!session) return safeRemove(KEYS.SESSION);
    return safeSet(KEYS.SESSION, session);
  }

  function getUsers() {
    return safeGet(KEYS.USERS, []);
  }

  function saveUsers(users) {
    return safeSet(KEYS.USERS, users || []);
  }

  function findUser(email, password) {
    if (!email) return null;
    var e = String(email).trim().toLowerCase();
    return getUsers().find(function (u) {
      var matchEmail = String(u.email || "").toLowerCase() === e;
      var matchPass = password === undefined ? true : String(u.password || "") === String(password);
      return matchEmail && matchPass;
    }) || null;
  }

  function login(email, password, role) {
    var user = findUser(email, password);
    if (!user) return { ok: false, error: "Invalid email or password" };
    if (role && user.role !== role) {
      return { ok: false, error: "This account is not a " + role };
    }
    var session = {
      userId: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      shopId: user.shopId || (user.role === "shopkeeper" ? user.id : null),
      loggedInAt: new Date().toISOString()
    };
    setSession(session);
    return { ok: true, session: session, user: user };
  }

  function logout(redirectTo) {
    safeRemove(KEYS.SESSION);
    if (redirectTo) {
      window.location.href = redirectTo;
    }
  }

  function getCurrentUser() {
    var s = getSession();
    if (!s) return null;
    var users = getUsers();
    return users.find(function (u) { return u.id === s.userId; }) || null;
  }

  function requireRole(role, redirectTo) {
    var s = getSession();
    if (!s || (role && s.role !== role)) {
      window.location.href = redirectTo || "../auth/login.html";
      return null;
    }
    return s;
  }

  /* ============================================================
     CART
     ============================================================ */
  function getCart() {
    return safeGet(KEYS.CART, []);
  }

  function saveCart(cart) {
    return safeSet(KEYS.CART, cart || []);
  }

  function addToCart(item) {
    if (!item || !item.productId) return false;
    var cart = getCart();
    var existing = cart.find(function (c) { return c.productId === item.productId; });
    if (existing) {
      existing.quantity = (Number(existing.quantity) || 0) + (Number(item.quantity) || 1);
    } else {
      cart.push({
        productId: item.productId,
        name: item.name || "",
        price: Number(item.price) || 0,
        shopId: item.shopId || null,
        quantity: Number(item.quantity) || 1
      });
    }
    return saveCart(cart);
  }

  function removeFromCart(productId) {
    var cart = getCart().filter(function (c) { return c.productId !== productId; });
    return saveCart(cart);
  }

  function updateCartQty(productId, qty) {
    var cart = getCart();
    var it = cart.find(function (c) { return c.productId === productId; });
    if (!it) return false;
    var q = Number(qty);
    if (isNaN(q) || q <= 0) {
      return removeFromCart(productId);
    }
    it.quantity = q;
    return saveCart(cart);
  }

  function cartCount() {
    return getCart().reduce(function (s, i) { return s + (Number(i.quantity) || 0); }, 0);
  }

  function cartSubtotal() {
    return getCart().reduce(function (s, i) {
      return s + (Number(i.price) || 0) * (Number(i.quantity) || 0);
    }, 0);
  }

  function clearCart() {
    return saveCart([]);
  }

  function updateCartBadge(elementId) {
    var el = document.getElementById(elementId || "cartCount");
    if (el) el.textContent = String(cartCount());
  }

  /* ============================================================
     PRODUCTS
     ============================================================ */
  function getProducts() {
    return safeGet(KEYS.PRODUCTS, []);
  }

  function saveProducts(list) {
    return safeSet(KEYS.PRODUCTS, list || []);
  }

  function getProductById(id) {
    return getProducts().find(function (p) { return p.id === id; }) || null;
  }

  function addProduct(product) {
    if (!product || !product.name) return null;
    var all = getProducts();
    var p = {
      id: product.id || uid("p"),
      shopId: product.shopId || null,
      name: product.name,
      category: product.category || "Others",
      price: Number(product.price) || 0,
      stock: Number(product.stock) || 0,
      unit: product.unit || "",
      img: product.img || "📦",
      sku: product.sku || "",
      description: product.description || "",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    all.push(p);
    saveProducts(all);
    return p;
  }

  function updateProduct(id, patch) {
    var all = getProducts();
    var p = all.find(function (x) { return x.id === id; });
    if (!p) return null;
    Object.keys(patch || {}).forEach(function (k) { p[k] = patch[k]; });
    p.updatedAt = new Date().toISOString();
    saveProducts(all);
    return p;
  }

  function deleteProduct(id) {
    var all = getProducts().filter(function (p) { return p.id !== id; });
    return saveProducts(all);
  }

  function getShopProducts(shopId) {
    if (!shopId) return [];
    return getProducts().filter(function (p) { return p.shopId === shopId; });
  }

  function getCategories() {
    var set = {};
    getProducts().forEach(function (p) {
      if (p.category) set[p.category] = true;
    });
    return Object.keys(set).sort();
  }

  /* ============================================================
     ORDERS
     ============================================================ */
  function getOrders() {
    return safeGet(KEYS.ORDERS, []);
  }

  function saveOrders(list) {
    return safeSet(KEYS.ORDERS, list || []);
  }

  function getOrderById(id) {
    return getOrders().find(function (o) { return o.id === id; }) || null;
  }

  function getShopOrders(shopId) {
    if (!shopId) return [];
    return getOrders().filter(function (o) { return o.shopId === shopId; });
  }

  function getCustomerOrders(customerId) {
    if (!customerId) return [];
    return getOrders().filter(function (o) { return o.customerId === customerId; });
  }

  function updateOrderStatus(orderId, status) {
    var all = getOrders();
    var o = all.find(function (x) { return x.id === orderId; });
    if (!o) return false;
    o.status = status;
    o.updatedAt = new Date().toISOString();
    if (status === "delivered" && o.paymentMethod === "Pay at Shop") {
      o.paymentStatus = "paid";
    }
    return saveOrders(all);
  }

  /* ============================================================
     REVIEWS
     ============================================================ */
  function getReviews() {
    return safeGet(KEYS.REVIEWS, []);
  }

  function saveReviews(list) {
    return safeSet(KEYS.REVIEWS, list || []);
  }

  function getProductReviews(productId) {
    return getReviews().filter(function (r) { return r.productId === productId; });
  }

  function hasReviewed(productId, customerId) {
    if (!productId || !customerId) return false;
    return getReviews().some(function (r) {
      return r.productId === productId && r.customerId === customerId;
    });
  }

  function addReview(review) {
    if (!review || !review.productId || !review.customerId) return false;
    if (hasReviewed(review.productId, review.customerId)) return false;
    var all = getReviews();
    all.push({
      id: review.id || uid("rev"),
      productId: review.productId,
      shopId: review.shopId || null,
      customerId: review.customerId,
      customerName: review.customerName || "Customer",
      rating: Math.max(1, Math.min(5, Number(review.rating) || 5)),
      comment: review.comment || "",
      date: review.date || new Date().toISOString()
    });
    return saveReviews(all);
  }

  /* ============================================================
     SHOPKEEPER HELPERS (optional, used by dashboard)
     ============================================================ */
  function getShopSettings(shopId) {
    var all = safeGet(KEYS.SHOP_SETTINGS, {});
    return all[shopId] || null;
  }

  function saveShopSettings(shopId, settings) {
    var all = safeGet(KEYS.SHOP_SETTINGS, {});
    all[shopId] = settings;
    return safeSet(KEYS.SHOP_SETTINGS, all);
  }

  /* ============================================================
     EXPORT
     ============================================================ */
  window.KC = {
    // keys
    KEYS: KEYS,

    // storage
    get: get,
    set: set,
    remove: remove,
    safeGet: safeGet,
    safeSet: safeSet,
    safeRemove: safeRemove,
    uid: uid,

    // format
    formatINR: formatINR,
    formatDate: formatDate,
    formatDateTime: formatDateTime,
    escapeHTML: escapeHTML,
    toast: toast,

    // session / auth
    getSession: getSession,
    setSession: setSession,
    getCurrentUser: getCurrentUser,
    getUsers: getUsers,
    saveUsers: saveUsers,
    findUser: findUser,
    login: login,
    logout: logout,
    requireRole: requireRole,

    // cart
    getCart: getCart,
    saveCart: saveCart,
    addToCart: addToCart,
    removeFromCart: removeFromCart,
    updateCartQty: updateCartQty,
    cartCount: cartCount,
    cartSubtotal: cartSubtotal,
    clearCart: clearCart,
    updateCartBadge: updateCartBadge,

    // products
    getProducts: getProducts,
    saveProducts: saveProducts,
    getProductById: getProductById,
    addProduct: addProduct,
    updateProduct: updateProduct,
    deleteProduct: deleteProduct,
    getShopProducts: getShopProducts,
    getCategories: getCategories,

    // orders
    getOrders: getOrders,
    saveOrders: saveOrders,
    getOrderById: getOrderById,
    getShopOrders: getShopOrders,
    getCustomerOrders: getCustomerOrders,
    updateOrderStatus: updateOrderStatus,

    // reviews
    getReviews: getReviews,
    saveReviews: saveReviews,
    getProductReviews: getProductReviews,
    hasReviewed: hasReviewed,
    addReview: addReview,

    // shop settings
    getShopSettings: getShopSettings,
    saveShopSettings: saveShopSettings
  };

})(window);