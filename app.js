// app.js
import { db } from "./firebase-config.js";
import {
  collection, getDocs, addDoc, serverTimestamp, query, orderBy
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const DEFAULT_IMAGE = "https://placehold.co/300x200?text=Product";
const WHATSAPP_NUMBER = "201000234458"; // استبدله برقم واتساب أبو عايد الدولي (بدون + أو أصفار بادئة)

let products = [];
let cart = JSON.parse(localStorage.getItem("abu_ayed_cart") || "[]");
let currentRole = localStorage.getItem("abu_ayed_role") || "retail"; // retail | wholesale
let shopProfile = JSON.parse(localStorage.getItem("abu_ayed_shop") || "null");
let selectedCategory = "all";
let searchQuery = "";

const productsGrid = document.getElementById("productsGrid");
const cartDrawer = document.getElementById("cartDrawer");
const overlay = document.getElementById("overlay");

init();

async function init() {
  const waLink = document.getElementById("directWhatsappLink");
  if (waLink) waLink.href = `https://wa.me/${WHATSAPP_NUMBER}`;

  bindEvents();
  updateRoleUI();
  updateCartUI();
  await fetchProducts();
}

function bindEvents() {
  document.querySelectorAll(".cat-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".cat-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      selectedCategory = btn.dataset.category;
      renderProducts();
    });
  });

  document.getElementById("searchInput").addEventListener("input", (e) => {
    searchQuery = e.target.value.trim().toLowerCase();
    renderProducts();
  });

  document.getElementById("switchRoleBtn").addEventListener("click", () => {
    if (currentRole === "wholesale") {
      currentRole = "retail";
      localStorage.setItem("abu_ayed_role", "retail");
      updateRoleUI();
      renderProducts();
      updateCartUI();
    } else {
      openModal("shopModal");
    }
  });

  document.getElementById("shopForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const shopData = {
      shopName: document.getElementById("shopName").value.trim(),
      ownerName: document.getElementById("ownerName").value.trim(),
      phone: document.getElementById("shopPhone").value.trim(),
      address: document.getElementById("shopAddress").value.trim(),
      createdAt: serverTimestamp()
    };

    try {
      await addDoc(collection(db, "shops"), shopData);
      shopProfile = {
        shopName: shopData.shopName,
        ownerName: shopData.ownerName,
        phone: shopData.phone,
        address: shopData.address
      };
      localStorage.setItem("abu_ayed_shop", JSON.stringify(shopProfile));
      currentRole = "wholesale";
      localStorage.setItem("abu_ayed_role", "wholesale");
      closeAllModals();
      updateRoleUI();
      renderProducts();
      updateCartUI();
      alert("تم تفعيل أسعار الجملة لمحل " + shopProfile.shopName);
    } catch (err) {
      alert("تعذر تسجيل بيانات المحل: " + err.message);
    }
  });

  document.getElementById("cartBtn").addEventListener("click", () => {
    cartDrawer.classList.remove("hidden");
    overlay.classList.remove("hidden");
  });

  document.getElementById("closeCartBtn").addEventListener("click", closeCart);
  overlay.addEventListener("click", () => {
    closeCart();
    closeAllModals();
  });

  document.querySelectorAll(".close-modal").forEach(btn => {
    btn.addEventListener("click", closeAllModals);
  });

  document.getElementById("checkoutBtn").addEventListener("click", () => {
    if (!cart.length) return alert("السلة فارغة");
    renderCheckoutFields();
    closeCart();
    openModal("checkoutModal");
  });

  document.getElementById("checkoutForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!cart.length) return;

    const isWholesale = currentRole === "wholesale";
    const customerInfo = isWholesale
      ? {
          shopName: document.getElementById("custShopName").value.trim(),
          ownerName: document.getElementById("custOwnerName").value.trim(),
          phone: document.getElementById("custPhone").value.trim(),
          address: document.getElementById("custAddress").value.trim()
        }
      : {
          name: document.getElementById("custName").value.trim(),
          phone: document.getElementById("custPhone").value.trim(),
          address: document.getElementById("custAddress").value.trim()
        };

    const items = cart.map(item => {
      const unitPrice = getUnitPrice(item);
      return {
        id: item.id,
        name: item.name,
        qty: item.qty,
        unitPrice
      };
    });

    const totalPrice = items.reduce((sum, i) => sum + i.unitPrice * i.qty, 0);
    const notes = document.getElementById("orderNotes").value.trim();

    try {
      await addDoc(collection(db, "orders"), {
        customerType: currentRole,
        customerInfo,
        items,
        totalPrice,
        notes,
        createdAt: serverTimestamp()
      });

      const shouldOpenWa = document.getElementById("sendWhatsappCheck")?.checked;
      if (shouldOpenWa) {
        const lines = items.map(i => `• ${i.qty}x ${i.name} (${i.unitPrice} ج)`).join("\n");
        const clientLabel = isWholesale
          ? `محل: ${customerInfo.shopName} (${customerInfo.ownerName})`
          : `عميل: ${customerInfo.name}`;
        const notesLine = notes ? `\nملاحظات: ${notes}` : "";
        const msg =
          `طلب جديد - أبو عايد\n` +
          `${clientLabel}\n` +
          `الهاتف: ${customerInfo.phone}\n` +
          `العنوان: ${customerInfo.address}${notesLine}\n\n` +
          `المنتجات:\n${lines}\n\n` +
          `الإجمالي: ${totalPrice} جنيه`;

        const waUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`;
        window.open(waUrl, "_blank", "noopener");
      }

      cart = [];
      localStorage.setItem("abu_ayed_cart", "[]");
      updateCartUI();
      closeAllModals();
      e.target.reset();
      alert("تم إرسال طلبك بنجاح إلى متجر أبو عايد!");
    } catch (err) {
      alert("حدث خطأ أثناء إرسال الطلب: " + err.message);
    }
  });
}

async function fetchProducts() {
  try {
    const q = query(collection(db, "products"), orderBy("createdAt", "desc"));
    const snap = await getDocs(q);
    products = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    renderProducts();
  } catch (err) {
    console.error(err);
    productsGrid.innerHTML = "<p class='loading'>تعذر تحميل المنتجات حالياً.</p>";
  }
}

function getUnitPrice(product) {
  return currentRole === "wholesale"
    ? Number(product.wholesalePrice || product.retailPrice || 0)
    : Number(product.retailPrice || product.wholesalePrice || 0);
}

function renderProducts() {
  const filtered = products.filter(p => {
    const matchesCat = selectedCategory === "all" || p.category === selectedCategory;
    const matchesSearch = !searchQuery
      || (p.name || "").toLowerCase().includes(searchQuery)
      || (p.category || "").toLowerCase().includes(searchQuery);
    return matchesCat && matchesSearch;
  });

  if (!filtered.length) {
    productsGrid.innerHTML = "<p class='loading'>لا توجد منتجات مطابقة لهذا القسم أو البحث.</p>";
    return;
  }

  productsGrid.innerHTML = filtered.map(p => {
    const price = getUnitPrice(p);
    const imgSrc = p.imageUrl || DEFAULT_IMAGE;
    return `
      <article class="product-card">
        <img src="${imgSrc}" alt="${p.name}" loading="lazy" />
        <div class="product-body">
          <span class="product-cat">${p.category || "متنوعات"}</span>
          <h3 class="product-title">${p.name}</h3>
          <div class="product-price">${price} جنيه <span>(${currentRole === "wholesale" ? "جملة" : "قطاعي"})</span></div>
          <button class="btn-primary full-width" onclick="window.addToCart('${p.id}')">أضف إلى السلة</button>
        </div>
      </article>
    `;
  }).join("");
}

window.addToCart = (productId) => {
  const prod = products.find(p => p.id === productId);
  if (!prod) return;
  const existing = cart.find(i => i.id === productId);
  if (existing) {
    existing.qty += 1;
  } else {
    cart.push({
      id: prod.id,
      name: prod.name,
      retailPrice: Number(prod.retailPrice || 0),
      wholesalePrice: Number(prod.wholesalePrice || 0),
      imageUrl: prod.imageUrl || DEFAULT_IMAGE,
      qty: 1
    });
  }
  localStorage.setItem("abu_ayed_cart", JSON.stringify(cart));
  updateCartUI();
};

window.changeQty = (productId, delta) => {
  const item = cart.find(i => i.id === productId);
  if (!item) return;
  item.qty += delta;
  if (item.qty <= 0) {
    cart = cart.filter(i => i.id !== productId);
  }
  localStorage.setItem("abu_ayed_cart", JSON.stringify(cart));
  updateCartUI();
};

function updateCartUI() {
  const count = cart.reduce((sum, i) => sum + i.qty, 0);
  document.getElementById("cartCount").textContent = count;

  const container = document.getElementById("cartItems");
  if (!cart.length) {
    container.innerHTML = "<p style='color:var(--muted);text-align:center;'>السلة فارغة</p>";
    document.getElementById("cartTotal").textContent = "0 جنيه";
    return;
  }

  let total = 0;
  container.innerHTML = cart.map(item => {
    const unitPrice = getUnitPrice(item);
    total += unitPrice * item.qty;
    return `
      <div class="cart-item">
        <img src="${item.imageUrl || DEFAULT_IMAGE}" alt="${item.name}" />
        <div style="flex:1;">
          <div><strong>${item.name}</strong></div>
          <small>${unitPrice} جنيه × ${item.qty}</small>
        </div>
        <div class="qty-controls">
          <button onclick="window.changeQty('${item.id}', -1)">-</button>
          <span>${item.qty}</span>
          <button onclick="window.changeQty('${item.id}', 1)">+</button>
        </div>
      </div>
    `;
  }).join("");

  document.getElementById("cartTotal").textContent = `${total} جنيه`;
}

function renderCheckoutFields() {
  const box = document.getElementById("customerFields");
  if (currentRole === "wholesale") {
    box.innerHTML = `
      <input type="text" id="custShopName" placeholder="اسم المحل" value="${shopProfile?.shopName || ""}" required />
      <input type="text" id="custOwnerName" placeholder="اسم المسؤول" value="${shopProfile?.ownerName || ""}" required />
      <input type="tel" id="custPhone" placeholder="رقم الهاتف" value="${shopProfile?.phone || ""}" required />
      <input type="text" id="custAddress" placeholder="العنوان" value="${shopProfile?.address || ""}" required />
    `;
  } else {
    box.innerHTML = `
      <input type="text" id="custName" placeholder="الاسم بالكامل" required />
      <input type="tel" id="custPhone" placeholder="رقم الهاتف / واتساب" required />
      <input type="text" id="custAddress" placeholder="العنوان بالتفصيل" required />
    `;
  }
}

function updateRoleUI() {
  const badge = document.getElementById("userRoleBadge");
  const btn = document.getElementById("switchRoleBtn");
  if (currentRole === "wholesale") {
    badge.textContent = `وضع: محل (${shopProfile?.shopName || "جملة"})`;
    btn.textContent = "العودة لأسعار القطاعي";
  } else {
    badge.textContent = "وضع: زبون (قطاعي)";
    btn.textContent = "دخول أصحاب المحلات (جملة)";
  }
}

function openModal(id) {
  document.getElementById(id).classList.remove("hidden");
  overlay.classList.remove("hidden");
}

function closeAllModals() {
  document.querySelectorAll(".modal").forEach(m => m.classList.add("hidden"));
  overlay.classList.add("hidden");
}

function closeCart() {
  cartDrawer.classList.add("hidden");
  overlay.classList.add("hidden");
}
