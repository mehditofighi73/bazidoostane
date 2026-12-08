# لقب‌گذار | Laqabgozar

بازی گروهی فارسی با اپ میزبان Native اندروید و صفحهٔ مهمان بدون نصب. میزبان اتاق می‌سازد، QR نشان می‌دهد، مهمان‌ها با مرورگر وارد می‌شوند، رأی‌ها مخفی می‌مانند و پایان بازی برای هر نفر کارت لقب ساخته می‌شود.

## معماری
- Android host: Kotlin + Jetpack Compose، Firebase Anonymous Auth، QR با ZXing و کارت PNG قابل اشتراک.
- Guest web: HTML/CSS/JavaScript و Firebase Web SDK؛ بدون نصب و ثبت‌نام دستی.
- Backend: Firebase Realtime Database با Security Rules.
- محتوا: پک‌های دوستانه، خانوادگی و سفر، هرکدام ۲۰ سؤال از فایل‌های اصلی پروژه.
- امنیت: سقف ۱۵ نفر، حداقل ۳ نفر برای شروع، یک slot برای هر UID، رأی یک‌باره و غیرخودی، رأی‌های دیگران تا پایان بازی مخفی.
- Cleanup: پاک‌سازی روزانهٔ اتاق‌های منقضی‌شده پس از ۲۴ ساعت.

## وضعیت اتصال
کد Native، وب مهمان، مدل داده، قوانین امنیتی و گردش‌کارهای ساخت/انتشار در مخزن هستند. پروژهٔ Firebase واقعی هنوز به مخزن متصل نشده است؛ بدون پیکربندی Firebase، APK فقط صفحهٔ راه‌اندازی را نمایش می‌دهد و بازی آنلاین فعال نمی‌شود.

## راه‌اندازی Firebase
1. یک Firebase project بساز و Authentication → Sign-in method → Anonymous را فعال کن.
2. یک Realtime Database بساز و URL آن را یادداشت کن.
3. یک Web App ثبت کن و مقادیر عمومی apiKey, appId, projectId, databaseURL, messagingSenderId را بردار.
4. یک Android App با شناسهٔ `com.mehdi.bazidoostane` ثبت کن. پروژه با FirebaseOptions مقداردهی می‌شود؛ `google-services.json` لازم نیست.
5. در GitHub → Settings → Secrets and variables → Actions این Repository Variables را اضافه کن: `FIREBASE_API_KEY`, `FIREBASE_APP_ID`, `FIREBASE_PROJECT_ID`, `FIREBASE_DATABASE_URL`, `FIREBASE_SENDER_ID`. `GUEST_WEB_URL` اختیاری است.
6. یک Service Account با دسترسی Firebase Admin/Realtime Database و Firebase Hosting بساز و JSON آن را فقط در Repository Secret با نام `FIREBASE_SERVICE_ACCOUNT` قرار بده. این کلید خصوصی را هرگز در سورس یا `firebase-config.js` نگذار.
7. در Actions گردش‌کار **Deploy Guest Web and Firebase Rules** را اجرا کن. مهمان‌ها روی `https://PROJECT_ID.web.app/` میزبانی می‌شوند و قوانین دیتابیس اعمال می‌شود.
8. پس از ثبت متغیرها، **Build Android APK** را اجرا کن. APK در Artifacts همان اجراست.

## گردش‌کارها
- **Build Android APK:** تست JVM و APK قابل نصب Debug.
- **Deploy Guest Web and Firebase Rules:** انتشار وب مهمان و اعمال Security Rules؛ اجرای دستی و نیازمند Service Account.
- **Clean Expired Game Rooms:** اجرای روزانه با Service Account.
- **Publish Android Release:** با تگ `v*` اجرا می‌شود و APK Release را به GitHub Release پیوست می‌کند.

**امضا:** فعلاً APK Release با کلید Debug امضا می‌شود و برای نصب مستقیم/آزمایش است. برای Google Play یا به‌روزرسانی پایدار نسخه‌های بعدی باید Upload Keystore خصوصی و رمزهایش به GitHub Secrets افزوده شود؛ فایل کلید نباید وارد مخزن شود.

## مسیرهای دیتابیس
`rooms/{code}`, `players/{code}/{slot}`, `members/{code}/{uid}`, `votes/{code}/{roundKey}/{voterUid}`, `voteProgress/{code}/{roundKey}/{uid}`, `results/{code}`.
