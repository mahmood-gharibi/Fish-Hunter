# راهنمای ساخت APK برای اندروید

این فایل توضیح می‌دهد که برای پروژه Fish-Hunter باید چه کارهایی انجام دهید تا APK اندروید بسازید.

## 1) پیش‌نیازها

قبل از شروع، این چیزها باید روی سیستم نصب باشند:

### 1.1 Node.js و npm

اگر Node نصب نیست، آن را نصب کنید.

- بررسی:

```bash
node -v
npm -v
```

### 1.2 Java JDK

برای ساخت پروژه Android با Gradle، معمولاً JDK 17 نیاز است.

- بررسی:

```bash
java -version
```

اگر نصب نبود، JDK 17 را نصب کنید.

### 1.3 Android Studio

Android Studio را نصب کنید و SDK Android را هم نصب کنید.

در Android Studio:

- SDK Manager را باز کنید
- SDK Platform برای Android نسخه مناسب را نصب کنید
- Android SDK Build-Tools را هم نصب کنید

### 1.4 متغیرهای محیطی

برای Android SDK معمولاً لازم است این متغیرها در سیستم شما تنظیم شوند.

Windows PowerShell:

```powershell
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:PATH += ";$env:ANDROID_HOME\platform-tools;$env:ANDROID_HOME\emulator;$env:ANDROID_HOME\platform-tools"
```

همچنین می‌توانید در Environment Variables این موارد را اضافه کنید:

- ANDROID_HOME = C:\Users\YOUR_USER\AppData\Local\Android\Sdk
- Path اضافه کنید:
  - C:\Users\YOUR_USER\AppData\Local\Android\Sdk\platform-tools
  - C:\Users\YOUR_USER\AppData\Local\Android\Sdk\emulator

---

## 2) نصب وابستگی‌های پروژه

در مسیر پروژه، اجرا کنید:

```bash
npm install
```

اگر بسته‌ها قبلاً نصب شده‌اند اما مشکل دارد، دوباره نصب کنید:

```bash
rm -rf node_modules
npm install
```

در Windows PowerShell:

```powershell
Remove-Item -Recurse -Force node_modules
npm install
```

---

## 3) ساخت نسخه تولید پروژه

این دستور فایل‌های فرانت‌اند را برای production می‌سازد:

```bash
npm run build
```

اگر این دستور با موفقیت اجرا شد، یعنی پروژه به درستی کامپایل می‌شود.

---

## 4) همگام‌سازی با Android Capacitor

این پروژه از Capacitor برای اندروید استفاده می‌کند. بعد از build باید Android پروژه هم آپدیت شود:

```bash
npx cap sync android
```

اگر Android پروژه قبلاً وجود دارد، این دستور فایل‌های اندروید را با نسخه جدید همگام‌سازی می‌کند.

---

## 5) باز کردن پروژه در Android Studio

برای شروع ساخت APK:

```bash
npx cap open android
```

این دستور Android Studio را باز می‌کند.

---

## 6) ساخت APK از داخل Android Studio

پس از باز شدن پروژه در Android Studio:

1. روی پروژه راست کلیک کنید یا از منوی بالا بروید
2. به مسیر زیر بروید:
   - Build
   - Build Bundle(s) / APK(s)
   - Build APK(s)
3. منتظر بمانید تا پروژه کامپایل شود
4. بعد از اتمام، مسیر خروجی به صورت زیر نمایش داده می‌شود:

```text
android/app/build/outputs/apk/debug/app-debug.apk
```

این فایل APK نسخه دیباگ است.

---

## 7) ساخت APK از طریق ترمینال

اگر می‌خواهید مستقیم از ترمینال APK بسازید، این کار را انجام دهید.

### 7.1 نسخه دیباگ

در مسیر پروژه:

```bash
cd android
./gradlew assembleDebug
```

در Windows PowerShell:

```powershell
cd android
.
./gradlew.bat assembleDebug
```

نکته: در PowerShell برای اجرای فایل gradlew باید این فرم درست باشد:

```powershell
cd android
.
```

اگر ورودی به صورت خطا رفت، این دستور را اجرا کنید:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
./gradlew.bat assembleDebug
```

مسیر خروجی:

```text
android/app/build/outputs/apk/debug/app-debug.apk
```

### 7.2 نسخه ریلیز

برای ساخت نسخه Release:

```bash
cd android
./gradlew assembleRelease
```

یا در Windows:

```powershell
cd android
.
./gradlew.bat assembleRelease
```

مسیر خروجی:

```text
android/app/build/outputs/apk/release/app-release-unsigned.apk
```

> این APK امضا نشده است؛ برای نصب واقعی یا آپلود به فروشگاه باید آن را امضا کنید.

---

## 8) ساخت APK برای نصب واقعی (Release Signed)

برای تولید APK کاربردی و آماده نصب واقعی، باید یک keystore بسازید یا یکی داشته باشید.

### مثال ساخت keystore:

```bash
keytool -genkeypair -v -keystore my-release-key.keystore -alias fishhunter -keyalg RSA -keysize 2048 -validity 10000
```

سپس در فایل Gradle پروژه، تنظیمات امضا را اضافه کنید.

---

## 9) اگر با خطا روبه‌رو شدید

### 9.1 خطای SDK not found

بررسی کنید که Android SDK نصب شده است و path درست است.

```powershell
$env:ANDROID_HOME
```

اگر خالی بود، مسیر SDK را اضافه کنید.

### 9.2 خطای Java version

اگر JDK 17 نصب نیست، نصب کنید و دوباره بررسی کنید:

```bash
java -version
```

### 9.3 خطای Gradle

در مسیر اندروید، اجرا کنید:

```bash
cd android
./gradlew clean
./gradlew assembleDebug
```

### 9.4 تغییرات کد بعد از build

هر بار بعد از تغییر کد، این سه مرحله را اجرا کنید:

```bash
npm run build
npx cap sync android
```

سپس Android Studio یا Gradle را دوباره اجرا کنید.

---

## 10) خلاصه دستورهای اصلی

### نسخه سریع برای شروع:

```bash
npm install
npm run build
npx cap sync android
npx cap open android
```

### ساخت دیباگ APK:

```bash
cd android
./gradlew assembleDebug
```

یا در ویندوز:

```powershell
cd android
.
./gradlew.bat assembleDebug
```

### خروجی نهایی:

```text
android/app/build/outputs/apk/debug/app-debug.apk
```

---

## 11) توصیه نهایی

برای شروع توسعه، بهتر است ابتدا نسخه دیباگ بسازید. بعد از آنکه اپ به درستی اجرا شد و مشکلی نداشت، نسخه Release هم بسازید.

اگر می‌خواهید، در مرحله بعدی می‌توانم برای همین پروژه فایل مخصوص `build-release.md` هم آماده کنم که فقط دستورهای ریلیز و امضا روی Android را دقیق‌تر توضیح دهد.
