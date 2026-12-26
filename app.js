// app.js
import { db } from "./firebase-config.js";
import { collection, getDocs, addDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// ضع رقم واتساب صاحب الشغل هنا بصيغة دولية بدون + أو أصفار في البداية
const OWNER_WHATSAPP = "201000000000";

let products = [];
let cart = JSON.parse(localStorage.getItem("store_cart") || "[]");
let userRole = localStorage.getItem("store_role") || null; // 'retail' | 'wholesale'
let shopData = JSON.parse(localStorage.getItem("store_shop_data") || "null");
let activeCategory = "all";

// بيانات تجريبية احتياطية لو كولكشن products لسه فاضي في Firebase
const fallbackProducts = [
  { id: "p1", name: "إيربودز برو 2 ماستر", category: "إيربودز", retailPrice: 650, wholesalePrice: 480, imageUrl: "https://via.placeholder.com/300x200?text=AirPods+Pro" },
  { id: "p2", name: "شاحن سريع 20W Type-C", category: "شواحن", retailPrice: 350, wholesalePrice: 240, imageUrl: "https://via.placeholder.com/300x200?text=Charger+20W" },
  { id: "p3", name: "كابل أصلي Type-C إلى Lightning", category: "كابلات", retailPrice: 180, wholesalePrice: 110, imageUrl: "https://via.placeholder.com/300x200?text=Cable" },
  { id: "p4", name: "سماعة سلك ستيريو", category: "سماعات", retailPrice: 150, wholesalePrice: 90, imageUrl: "https://via.placeholder.com/300x200?text=Headset" }
];

// عناصر الواجهة
const roleModal = document.getElementById("roleModal");
const roleSelection = document.getElementById("roleSelection");
const shopForm = document.getElementById("shopForm");
const switchRoleBtn = document.getElementById("switchRoleBtn");
const productsGrid = document.getElementById("productsGrid");
const searchInput = document.getElementById("searchInput");
const cartDrawer = document.getElementById("cartDrawer");
const cartOverlay = document.getElementById("cartOverlay");
const cartItemsEl = document.getElementById("cartItems");
const cartCountEl = document.getElementById("cartCount");
const cartTotalPriceEl = document.getElementById("cartTotalPrice");
const retailCheckoutFields = document.getElementById("retailCheckoutFields");

// التحقق من نوع الحساب عند فتح الموقع
function initRole() {
  if (!userRole) {
    roleModal.classList.remove("hidden");
  } else {
    updateRoleUI();
  }
}

function updateRoleUI() {
  if (userRole === "wholesale" && shopData) {
    switchRoleBtn.textContent = `🏪 حساب محل: ${shopData.shopName} (تغيير)`;
    retailCheckoutFields.classList.add("hidden");
  } else {
    switchRoleBtn.textContent = "👤 حساب زبون - قطاعي (تغيير)";
    retailCheckoutFields.classList.remove("hidden");
  }
  renderProducts();
  renderCart();
}

// اختيار زبون عادي
document.getElementById("btnSelectRetail").addEventListener("click", () => {
  userRole = "retail";
  localStorage.setItem("store_role", "retail");
  roleModal.classList.add("hidden");
  updateRoleUI();
});

// اختيار محل
document.getElementById("btnSelectWholesale").addEventListener("click", () => {
  roleSelection.classList.add("hidden");
  shopForm.classList.remove("hidden");
});

document.getElementById("btnBackToRoles").addEventListener("click", () => {
  shopForm.classList.add("hidden");
  roleSelection.classList.remove("hidden");
});

switchRoleBtn.addEventListener("click", () => {
  shopForm.classList.add("hidden");
  roleSelection.classList.remove("hidden");
  roleModal.classList.remove("hidden");
});

// حفظ بيانات المحل في Firebase
shopForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const data = {
    shopName: document.getElementById("shopName").value.trim(),
    ownerName: document.getElementById("ownerName").value.trim(),
    phone: document.getElementById("shopPhone").value.trim(),
    address: document.getElementById("shopAddress").value.trim(),
    createdAt: serverTimestamp()
  };

  try {
    await addDoc(collection(db, "shops"), data);
  } catch (err) {
    console.warn("لم يتم الربط بـ Firebase بعد، سيتم الحفظ محلياً مؤقتاً:", err.message);
  }

  userRole = "wholesale";
  shopData = data;
  localStorage.setItem("store_role", "wholesale");
  localStorage.setItem("store_shop_data", JSON.stringify(data));
  roleModal.classList.add("hidden");
  updateRoleUI();
});

// جلب المنتجات من Firebase
async function fetchProducts() {
  try {
    const snap = await getDocs(collection(db, "products"));
    if (!snap.empty) {
      products = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    } else {
      products = fallbackProducts;
    }
  } catch (err) {
    console.warn("عرض بيانات تجريبية لعدم ضبط Firebase:", err.message);
    products = fallbackProducts;
  }
  renderProducts();
}

function getPrice(product) {
  return userRole === "wholesale" ? Number(product.wholesalePrice) : Number(product.retailPrice);
}

// عرض المنتجات
function renderProducts() {
  const query = searchInput.value.trim().toLowerCase();
  const filtered = products.filter(p => {
    const matchCat = activeCategory === "all" || p.category === activeCategory;
    const matchSearch = p.name.toLowerCase().includes(query);
    return matchCat && matchSearch;
  });

  if (filtered.length === 0) {
    productsGrid.innerHTML = `<p style="grid-column:1/-1;text-align:center;color:#64748b;">لا توجد منتجات مطابقة للبحث.</p>`;
    return;
  }

  productsGrid.innerHTML = filtered.map(p => {
    const price = getPrice(p);
    const label = userRole === "wholesale" ? "سعر جملة" : "سعر قطاعي";
    return `
      <div class="product-card">
        <img src="${p.imageUrl || 'https://via.placeholder.com/300x200'}" alt="${p.name}" class="product-img" />
        <div class="product-body">
          <span class="product-cat">${p.category}</span>
          <h3 class="product-title">${p.name}</h3>
          <div class="price-row">
            <span class="product-price">${price} جنيه</span>
            <span class="price-tag">${label}</span>
          </div>
          <button class="btn-add" onclick="window.addToCart('${p.id}')">أضف للسلة +</button>
        </div>
      </div>
    `;
  }).join("");
}

// البحث وتبديل الأقسام
searchInput.addEventListener("input", renderProducts);
document.querySelectorAll(".cat-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".cat-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    activeCategory = btn.dataset.cat;
    renderProducts();
  });
});

// إدارة السلة
window.addToCart = (productId) => {
  const existing = cart.find(item => item.id === productId);
  if (existing) {
    existing.qty += 1;
  } else {
    cart.push({ id: productId, qty: 1 });
  }
  saveCart();
  renderCart();
};

window.changeQty = (productId, delta) => {
  const item = cart.find(i => i.id === productId);
  if (!item) return;
  item.qty += delta;
  if (item.qty <= 0) cart = cart.filter(i => i.id !== productId);
  saveCart();
  renderCart();
};

function saveCart() {
  localStorage.setItem("store_cart", JSON.stringify(cart));
}

function renderCart() {
  const totalItems = cart.reduce((sum, i) => sum + i.qty, 0);
  cartCountEl.textContent = totalItems;

  if (cart.length === 0) {
    cartItemsEl.innerHTML = `<p style="text-align:center;color:#64748b;margin-top:20px;">السلة فارغة حالياً.</p>`;
    cartTotalPriceEl.textContent = "0 جنيه";
    return;
  }

  let total = 0;
  cartItemsEl.innerHTML = cart.map(item => {
    const product = products.find(p => p.id === item.id);
    if (!product) return "";
    const price = getPrice(product);
    total += price * item.qty;
    return `
      <div class="cart-item">
        <div class="cart-item-info">
          <h4>${product.name}</h4>
          <span>${price} جنيه للقطعة</span>
        </div>
        <div class="qty-controls">
          <button onclick="window.changeQty('${item.id}', -1)">-</button>
          <strong>${item.qty}</strong>
          <button onclick="window.changeQty('${item.id}', 1)">+</button>
        </div>
      </div>
    `;
  }).join("");

  cartTotalPriceEl.textContent = `${total} جنيه`;
}

// فتح وغلق السلة
document.getElementById("openCartBtn").addEventListener("click", () => {
  cartDrawer.classList.remove("hidden");
  cartOverlay.classList.remove("hidden");
});
const closeCart = () => {
  cartDrawer.classList.add("hidden");
  cartOverlay.classList.add("hidden");
};
document.getElementById("closeCartBtn").addEventListener("click", closeCart);
cartOverlay.addEventListener("click", closeCart);

// إتمام الطلب: حفظ في Firebase + إرسال واتساب
document.getElementById("checkoutWhatsAppBtn").addEventListener("click", async () => {
  if (cart.length === 0) return alert("السلة فارغة!");

  let customerInfo = {};
  if (userRole === "wholesale" && shopData) {
    customerInfo = shopData;
  } else {
    const name = document.getElementById("customerName").value.trim();
    const phone = document.getElementById("customerPhone").value.trim();
    const address = document.getElementById("customerAddress").value.trim();
    if (!name || !phone || !address) return alert("من فضلك أكمل الاسم ورقم الموبايل والعنوان.");
    customerInfo = { name, phone, address };
  }

  let total = 0;
  const orderItems = cart.map(item => {
    const p = products.find(prod => prod.id === item.id);
    const price = getPrice(p);
    total += price * item.qty;
    return { id: p.id, name: p.name, qty: item.qty, unitPrice: price };
  });

  // حفظ الطلب في Firebase
  try {
    await addDoc(collection(db, "orders"), {
      customerType: userRole,
      customerInfo,
      items: orderItems,
      totalPrice: total,
      status: "new",
      createdAt: serverTimestamp()
    });
  } catch (err) {
    console.warn("لم يتم حفظ الأوردر في Firebase بعد:", err.message);
  }

  // تجهيز رسالة الواتساب
  let message = userRole === "wholesale"
    ? `🏪 *طلب جملة (محل)*\n*اسم المحل:* ${shopData.shopName}\n*المسؤول:* ${shopData.ownerName}\n*الهاتف:* ${shopData.phone}\n*العنوان:* ${shopData.address}\n`
    : `👤 *طلب زبون (قطاعي)*\n*الاسم:* ${customerInfo.name}\n*الهاتف:* ${customerInfo.phone}\n*العنوان:* ${customerInfo.address}\n`;

  message += `----------------\n*المنتجات:*\n`;
  orderItems.forEach(item => {
    message += `- ${item.qty}x ${item.name} (${item.unitPrice} ج)\n`;
  });
  message += `----------------\n*الإجمالي:* ${total} جنيه`;

  const waUrl = `https://wa.me/${OWNER_WHATSAPP}?text=${encodeURIComponent(message)}`;
  window.open(waUrl, "_blank");
});

// ويدجت شات الواتساب العائم
const waBox = document.getElementById("waBox");
document.getElementById("toggleWaBtn").addEventListener("click", () => waBox.classList.toggle("hidden"));
document.getElementById("closeWaBox").addEventListener("click", () => waBox.classList.add("hidden"));
document.getElementById("sendWaQuickBtn").addEventListener("click", () => {
  const msg = document.getElementById("waQuickMsg").value.trim() || "السلام عليكم، أستفسر عن المنتجات المتاحة.";
  window.open(`https://wa.me/${OWNER_WHATSAPP}?text=${encodeURIComponent(msg)}`, "_blank");
});

// تشغيل التطبيق
initRole();
fetchProducts();