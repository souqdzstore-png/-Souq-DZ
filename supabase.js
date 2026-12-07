/* Souq DZ Supabase connection. The publishable key is designed for browser use; RLS protects the database. */
(() => {
  const SUPABASE_URL = "https://qtvwuwaokxworheifmro.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_ZTO0CQldli6EryE2cEQ6-w_ldBfoz-V";
  if (!window.supabase || !window.supabase.createClient) {
    console.error("Supabase SDK did not load.");
    return;
  }
  const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
  window.souqSupabase = db;

  const status = (message) => {
    const el = document.getElementById("authStatus");
    if (el) el.textContent = message;
  };
  window.openAuthModal = () => {
    const modal = document.getElementById("authModal");
    if (modal) { modal.classList.add("open"); modal.setAttribute("aria-hidden","false"); document.body.classList.add("modal-open"); }
  };
  window.closeAuthModal = () => {
    const modal = document.getElementById("authModal");
    if (modal) { modal.classList.remove("open"); modal.setAttribute("aria-hidden","true"); document.body.classList.remove("modal-open"); }
  };
  window.signInSouq = async () => {
    const email = document.getElementById("authEmail").value.trim();
    const password = document.getElementById("authPassword").value;
    if (!email || !password) return status("أدخل البريد الإلكتروني وكلمة المرور.");
    status("جارٍ تسجيل الدخول...");
    const { error } = await db.auth.signInWithPassword({ email, password });
    status(error ? "تعذر الدخول: " + error.message : "تم تسجيل الدخول بنجاح.");
  };
  window.signUpSouq = async () => {
    const email = document.getElementById("authEmail").value.trim();
    const password = document.getElementById("authPassword").value;
    if (!email || password.length < 8) return status("أدخل بريداً صحيحاً وكلمة مرور من 8 أحرف على الأقل.");
    status("جارٍ إنشاء الحساب...");
    const { error } = await db.auth.signUp({ email, password });
    status(error ? "تعذر إنشاء الحساب: " + error.message : "تم إنشاء الحساب. افحص بريدك لتأكيده إذا طلب Supabase ذلك.");
  };
  window.signOutSouq = async () => {
    const { error } = await db.auth.signOut();
    status(error ? error.message : "تم تسجيل الخروج.");
  };

  async function refreshProducts() {
    const { data, error } = await db.from("products").select("*").eq("status","published").order("created_at",{ascending:false});
    if (error) { console.error("Products load:", error.message); return; }
    window.products = (data || []).map(p => ({
      id: p.id, name: p.name, price: Number(p.price), cat: p.category,
      city: p.city, img: p.image_url || "", seller: "بائع مسجل"
    }));
    if (typeof window.renderAll === "function") window.renderAll();
  }

  window.addProduct = async () => {
    const { data: sessionData } = await db.auth.getSession();
    const user = sessionData.session && sessionData.session.user;
    if (!user) {
      status("يجب تسجيل الدخول قبل نشر منتج.");
      window.openAuthModal();
      return;
    }
    const name = document.getElementById("pname").value.trim();
    const price = Number(document.getElementById("pprice").value);
    const category = document.getElementById("pcat").value;
    const city = document.getElementById("pcity").value.trim();
    const file = document.getElementById("pimage").files[0];
    if (!name || !Number.isFinite(price) || price <= 0 || !city) {
      alert("أدخل اسم المنتج والسعر والولاية.");
      return;
    }
    let image_url = null;
    if (file) {
      if (!["image/jpeg","image/png","image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) {
        alert("اختر صورة JPG أو PNG أو WEBP لا تتجاوز 5 ميغابايت.");
        return;
      }
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g,"_");
      const path = user.id + "/" + Date.now() + "-" + safeName;
      const { error: uploadError } = await db.storage.from("product-images").upload(path,file,{upsert:false,contentType:file.type});
      if (uploadError) { alert("تعذر رفع الصورة: " + uploadError.message); return; }
      image_url = db.storage.from("product-images").getPublicUrl(path).data.publicUrl;
    }
    const { error } = await db.from("products").insert({
      user_id:user.id, name, price, category, city, image_url, status:"published"
    });
    if (error) { alert("تعذر نشر المنتج: " + error.message); return; }
    ["pname","pprice","pcity","powner","psaleprice","pdealend"].forEach(id => { const el=document.getElementById(id); if(el) el.value=""; });
    document.getElementById("pimage").value="";
    window.closeSellModal();
    await refreshProducts();
    alert("تم نشر المنتج في سوق DZ بنجاح.");
  };

  function updateAuthUI(user) {
    const button = document.getElementById("accountButton");
    if (button) button.textContent = user ? "حسابي ✓" : "دخول / حساب";
    if (user) status("متصل: " + user.email);
  }
  db.auth.onAuthStateChange((_event, session) => updateAuthUI(session && session.user));
  db.auth.getSession().then(({data}) => updateAuthUI(data.session && data.session.user));
  refreshProducts();
})();
