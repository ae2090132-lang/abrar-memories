# مشروع ذكريات عيد ميلاد Abrar (Backend + PostgreSQL / SQLite)

مشروع متكامل يربط **الصفحة الرئيسية** بـ **صفحة الذكريات** عبر سيرفر **Node.js (Express)**:
- **أونلاين (Render + Neon PostgreSQL):** يستخدم قاعدة بيانات PostgreSQL سحابية دائمة عبر `DATABASE_URL` لتظل الذكريات محفوظة حتى مع إعادة تشغيل السيرفر المجاني.
- **محلياً (بدون `DATABASE_URL`):** يستخدم تلقائياً قاعدة بيانات SQLite محفوظة في `data/memories.db`.

## خطوات النشر أونلاين مجاناً (Render + Neon)

### 1. إنشاء قاعدة البيانات المجانية على Neon
1. افتح https://neon.tech وأنشئ حساباً مجانياً (يمكن الدخول بحساب GitHub).
2. أنشئ مشروعاً جديداً (New Project) بأي اسم مثل `abrar-memories`.
3. انسخ رابط الاتصال (**Connection string**) الذي يبدأ بـ `postgresql://...` واحفظه جانباً.

### 2. رفع المشروع على GitHub
1. أنشئ Repository جديد على https://github.com (مثلاً `abrar-birthday-memories`).
2. ارفع محتويات هذا المجلد إلى الـ Repository (عبر GitHub Desktop أو Git أو رفع الملفات من المتصفح).

### 3. نشر السيرفر على Render
1. افتح https://render.com وسجّل الدخول بحساب GitHub.
2. اضغط **New +** ← **Web Service** (أو **Blueprint** لاكتشاف `render.yaml` تلقائياً).
3. اختر الـ Repository الخاص بالمشروع.
4. تأكد من الإعدادات:
   - **Runtime:** `Node`
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Instance Type:** `Free`
5. في قسم **Environment Variables** أضف متغيراً جديداً:
   - **Key:** `DATABASE_URL`
   - **Value:** رابط Neon الذي نسخته في الخطوة 1
6. اضغط **Deploy Web Service** وانتظر دقيقة حتى يظهر حالة **Live**.

### 4. مشاركة الروابط
بعد انتهاء النشر سيعطيك Render رابطاً مثل `https://abrar-birthday-memories.onrender.com`:
- **رابط ترسله لأصدقائك:** `https://your-app.onrender.com/`
- **صفحة الذكريات (لك):** `https://your-app.onrender.com/memories`
- **فحص قاعدة البيانات:** `https://your-app.onrender.com/api/health` (يجب أن يُظهر `"db": "postgres"`).

> ملاحظة: الخطة المجانية في Render تدخل في وضع السكون بعد 15 دقيقة بدون زيارات، وأول شخص يفتح الرابط بعدها قد ينتظر ~30 ثانية حتى يستيقظ السيرفر، لكن الذكريات تظل محفوظة دائماً في Neon PostgreSQL.
