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
  const friendlyAuthError = (message) => {
    const m = String(message || "");
    if (/Invalid login credentials/i.test(m)) return "البريد أو كلمة المرور غير صحيحة. إذا أنشأت الحساب للتو، افتح رسالة التأكيد في بريدك أولاً.";
    if (/Email not confirmed/i.test(m)) return "لم يتم تأكيد البريد بعد. افتح رسالة Supabase واضغط رابط التأكيد، ثم حاول الدخول.";
    if (/already registered|already been registered|User already registered/i.test(m)) return "هذا البريد مسجل مسبقاً. انتقل إلى تسجيل الدخول، ولا تنشئ حساباً جديداً.";
    if (/Password should be at least/i.test(m)) return "كلمة المرور قصيرة؛ استخدم 8 أحرف على الأقل.";
    if (/rate limit|too many requests/i.test(m)) return "محاولات كثيرة. انتظر قليلاً ثم أعد المحاولة.";
    return m || "حدث خطأ غير معروف. أعد المحاولة.";
  };
  window.signInSouq = async () => {
    const email = document.getElementById("authEmail").value.trim().toLowerCase();
    const password = document.getElementById("authPassword").value;
    if (!email || !password) return status("أدخل البريد الإلكتروني وكلمة المرور.");
    status("جارٍ تسجيل الدخول...");
    try {
      const { data, error } = await db.auth.signInWithPassword({ email, password });
      if (error) return status("تعذر الدخول: " + friendlyAuthError(error.message));
      status("تم تسجيل الدخول بنجاح.");
      updateAuthUI(data.user);
      window.closeAuthModal();
    } catch (e) { status("تعذر الاتصال: " + friendlyAuthError(e.message)); }
  };
  window.signUpSouq = async () => {
    const email = document.getElementById("authEmail").value.trim().toLowerCase();
    const password = document.getElementById("authPassword").value;
    if (!email || !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email) || password.length < 8)
      return status("أدخل بريداً إلكترونياً صحيحاً وكلمة مرور من 8 أحرف على الأقل.");
    status("جارٍ إنشاء الحساب...");
    try {
      const { data, error } = await db.auth.signUp({ email, password });
      if (error) return status("تعذر إنشاء الحساب: " + friendlyAuthError(error.message));
      if (data.session) {
        status("تم إنشاء الحساب وتسجيل الدخول بنجاح.");
        updateAuthUI(data.user);
        window.closeAuthModal();
      } else {
        status("تم إنشاء الحساب. افتح رسالة التأكيد في بريدك الإلكتروني، واضغط رابط التأكيد، ثم ارجع لتسجيل الدخول.");
      }
    } catch (e) { status("تعذر الاتصال: " + friendlyAuthError(e.message)); }
  };
  window.resetSouqPassword = async () => {
    const email = document.getElementById("authEmail").value.trim().toLowerCase();
    if (!email) return status("اكتب بريدك الإلكتروني أولاً، ثم اضغط نسيت كلمة المرور.");
    status("جارٍ إرسال رابط استعادة كلمة المرور...");
    try {
      const { error } = await db.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin + window.location.pathname
      });
      status(error ? "تعذر إرسال الرابط: " + friendlyAuthError(error.message) : "إذا كان البريد مسجلاً، ستصلك رسالة لاستعادة كلمة المرور. افحص الوارد والرسائل غير المرغوب فيها.");
    } catch (e) { status("تعذر الاتصال: " + friendlyAuthError(e.message)); }
  };
  window.signOutSouq = async () => {
    const { error } = await db.auth.signOut();
    status(error ? error.message : "تم تسجيل الخروج.");
  };

  async function refreshProducts() {
    const { data, error } = await db.from("products").select("*").eq("status","published").order("created_at",{ascending:false});
    if (error) { console.error("Products load:", error.message); return; }
    products = (data || []).map(p => ({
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
