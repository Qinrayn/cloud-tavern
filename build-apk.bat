@echo off
chcp 65001 >nul
echo ================================================
echo   云酒馆 - 工业化构建脚本
echo ================================================
echo.

set SRC=%~dp0
set DST=%SRC%android\app\src\main\assets\www

echo [1/3] 复制 Web 文件到 Android assets...
if not exist "%DST%" mkdir "%DST%"
copy /Y "%SRC%index.html" "%DST%\" >nul
copy /Y "%SRC%style.css" "%DST%\" >nul
copy /Y "%SRC%app.js" "%DST%\" >nul
copy /Y "%SRC%manifest.json" "%DST%\" >nul
copy /Y "%SRC%sw.js" "%DST%\" >nul
echo       ✓ Web 文件已复制

echo.
echo [2/3] 项目文件清单:
echo       android/
echo       ├── build.gradle
echo       ├── settings.gradle
echo       ├── gradle.properties
echo       ├── gradle/wrapper/gradle-wrapper.properties
echo       └── app/
echo           ├── build.gradle (compileSdk 34, minSdk 26)
echo           ├── proguard-rules.pro
echo           └── src/main/
echo               ├── AndroidManifest.xml
echo               ├── java/.../SplashActivity.java (闪屏)
echo               ├── java/.../MainActivity.java (WebView)
echo               ├── res/ (图标/颜色/样式)
echo               └── assets/www/ (Web文件已就绪)

echo.
echo [3/3] 下一步操作:
echo.
echo   方法A - 用 Android Studio:
echo     1. 打开 Android Studio
echo     2. File ^> Open ^> 选择 android 文件夹
echo     3. Build ^> Build Bundle(s)/APK(s) ^> Build APK(s)
echo     4. APK 输出: android/app/build/outputs/apk/
echo.
echo   方法B - 命令行 (需已安装 Gradle):
echo     cd android
echo     gradlew assembleDebug
echo     APK: app/build/outputs/apk/debug/app-debug.apk
echo.
echo ================================================
echo   ✓ 准备完成！用 Android Studio 打开 android 文件夹即可打包
echo ================================================
pause
