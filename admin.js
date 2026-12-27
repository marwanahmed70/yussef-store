// admin.js
import { db } from "./firebase-config.js";
import {
  collection, getDocs, addDoc, deleteDoc, doc, serverTimestamp, query, orderBy
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// كلمة مرور بسيطة للوحة التحكم (غيّرها قبل التسليم النهائي)
const ADMIN_PASS = "123456";
const DEFAULT_IMAGE = "https://placehold.co/300x200?text=Product";

const adminLogin = document.getElementById("adminLogin");
const adminApp = document.getElementById("adminApp");

const prodImageFile = document.getElementById("prodImageFile");
const prodImageUrlInput = document.getElementById("prodImage");
const previewWrap = document.getElementById("prodImagePreviewWrap");
const previewImg = document.getElementById("prodImagePreview");
const clearImageBtn = document.getElementById("clearProdImageBtn");

let uploadedImageDataUrl = "";

if (sessionStorage.getItem("admin_auth") === "true") {
  showAdmin();
}

document.getElementById("adminLoginBtn").addEventListener("click", () => {
  const val = document.getElementById("adminPassInput").value;
  if (val === ADMIN_PASS) {
    sessionStorage.setItem("admin_auth", "true");
    showAdmin();
  } else {
    alert("كلمة المرور غير صحيحة");
  }
});

document.getElementById("logoutBtn").addEventListener("click", () => {
  sessionStorage.removeItem("admin_auth");
  location.reload();
});

function showAdmin() {
  adminLogin.classList.add("hidden");
  adminApp.classList.remove("hidden");
  loadProducts();
  loadOrders();
  loadShops();
}

// التبديل بين التبويبات
document.querySelectorAll(".tab-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    ["productsTab", "ordersTab", "shopsTab"].forEach(id => {
      document.getElementById(id).classList.toggle("hidden", id !== btn.dataset.tab);
    });
  });
});

// ضغط الصورة في المتصفح لتناسب حد حجم مستند Firestore
function compressImageToDataUrl(file, maxWidth = 800, quality = 0.72) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("تعذر قراءة الملف"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("الملف ليس صورة صالحة"));
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        const dataUrl = canvas.toDataURL("image/jpeg", quality);
        if (dataUrl.length > 750_000) {
          resolve(canvas.toDataURL("image/jpeg", 0.5));
        } else {
          resolve(dataUrl);
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

prodImageFile.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    uploadedImageDataUrl = await compressImageToDataUrl(file);
    prodImageUrlInput.value = "";
    previewImg.src = uploadedImageDataUrl;
    previewWrap.classList.remove("hidden");
  } catch (err) {
    alert(err.message);
    prodImageFile.value = "";
  }
});

function resetImageInputs() {
  uploadedImageDataUrl = "";
  prodImageFile.value = "";
  prodImageUrlInput.value = "";
  previewImg.src = "";
  previewWrap.classList.add("hidden");
}

clearImageBtn.addEventListener("click", resetImageInputs);

// 1. إدارة المنتجات
document.getElementById("addProductForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const submitBtn = e.target.querySelector('button[type="submit"]');
  submitBtn.disabled = true;
  submitBtn.textContent = "جاري الحفظ...";

  try {
    const manualUrl = prodImageUrlInput.value.trim();
    const finalImage = uploadedImageDataUrl || manualUrl || DEFAULT_IMAGE;

    const data = {
      name: document.getElementById("prodName").value.trim(),
      category: document.getElementById("prodCategory").value,
      retailPrice: Number(document.getElementById("prodRetail").value),
      wholesalePrice: Number(document.getElementById("prodWholesale").value),
      imageUrl: finalImage,
      createdAt: serverTimestamp()
    };

    const docRef = await Promise.race([
      addDoc(collection(db, "products"), data),
      new Promise((_, reject) => setTimeout(() => reject(new Error("انتهت مهلة الاتصال بـ Firestore")), 12000))
    ]);

    e.target.reset();
    resetImageInputs();
    await loadProducts();
    alert("تم إضافة المنتج بنجاح! ID: " + docRef.id);
  } catch (err) {
    console.error("Save error:", err);
    alert("فشل الحفظ: " + (err?.message || err));
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = "حفظ المنتج في المتجر";
  }
});

async function loadProducts() {
  const tbody = document.getElementById("productsTableBody");
  tbody.innerHTML = "<tr><td colspan='6'>جاري التحميل...</td></tr>";
  try {
    const snap = await getDocs(collection(db, "products"));
    if (snap.empty) {
      tbody.innerHTML = "<tr><td colspan='6'>لا توجد منتجات مضافة بعد.</td></tr>";
      return;
    }
    tbody.innerHTML = snap.docs.map(d => {
      const p = d.data();
      const imgSrc = p.imageUrl || DEFAULT_IMAGE;
      return `
        <tr>
          <td><img src="${imgSrc}" alt="${p.name}" class="thumb-img" /></td>
          <td><strong>${p.name}</strong></td>
          <td>${p.category}</td>
          <td>${p.retailPrice} جنيه</td>
          <td>${p.wholesalePrice} جنيه</td>
          <td><button class="btn-danger" onclick="window.removeProduct('${d.id}')">حذف</button></td>
        </tr>
      `;
    }).join("");
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan='6'>تأكد من إعدادات Firebase: ${err.message}</td></tr>`;
  }
}

window.removeProduct = async (id) => {
  if (!confirm("متأكد من حذف المنتج؟")) return;
  await deleteDoc(doc(db, "products", id));
  loadProducts();
};

// 2. عرض الطلبات
async function loadOrders() {
  const tbody = document.getElementById("ordersTableBody");
  tbody.innerHTML = "<tr><td colspan='5'>جاري التحميل...</td></tr>";
  try {
    const q = query(collection(db, "orders"), orderBy("createdAt", "desc"));
    const snap = await getDocs(q);
    if (snap.empty) {
      tbody.innerHTML = "<tr><td colspan='5'>لا توجد طلبات حتى الآن.</td></tr>";
      return;
    }
    tbody.innerHTML = snap.docs.map(d => {
      const o = d.data();
      const isShop = o.customerType === "wholesale";
      const badge = isShop
        ? `<span class="badge badge-wholesale">محل (جملة)</span>`
        : `<span class="badge badge-retail">زبون (قطاعي)</span>`;

      const info = isShop
        ? `<strong>${o.customerInfo.shopName}</strong><br>${o.customerInfo.ownerName} - ${o.customerInfo.phone}<br>${o.customerInfo.address}`
        : `<strong>${o.customerInfo.name}</strong><br>${o.customerInfo.phone}<br>${o.customerInfo.address}`;

      const itemsHtml = (o.items || [])
        .map(i => `<li>• ${i.qty}x ${i.name} (${i.unitPrice} ج)</li>`)
        .join("");

      return `
        <tr>
          <td>${badge}</td>
          <td>${info}</td>
          <td><ul class="order-items-list">${itemsHtml}</ul></td>
          <td><strong>${o.totalPrice} جنيه</strong></td>
          <td><button class="btn-danger" onclick="window.removeOrder('${d.id}')">حذف</button></td>
        </tr>
      `;
    }).join("");
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan='5'>خطأ: ${err.message}</td></tr>`;
  }
}

window.removeOrder = async (id) => {
  if (!confirm("حذف هذا الطلب من السجل؟")) return;
  await deleteDoc(doc(db, "orders", id));
  loadOrders();
};

// 3. عرض المحلات المسجلة
async function loadShops() {
  const tbody = document.getElementById("shopsTableBody");
  tbody.innerHTML = "<tr><td colspan='4'>جاري التحميل...</td></tr>";
  try {
    const snap = await getDocs(collection(db, "shops"));
    if (snap.empty) {
      tbody.innerHTML = "<tr><td colspan='4'>لا توجد محلات مسجلة بعد.</td></tr>";
      return;
    }
    tbody.innerHTML = snap.docs.map(d => {
      const s = d.data();
      return `
        <tr>
          <td><strong>${s.shopName}</strong></td>
          <td>${s.ownerName}</td>
          <td>${s.phone}</td>
          <td>${s.address}</td>
        </tr>
      `;
    }).join("");
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan='4'>خطأ: ${err.message}</td></tr>`;
  }
}
