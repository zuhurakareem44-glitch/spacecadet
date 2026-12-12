@echo off
set EXPO_PUBLIC_API_BASE_URL=https://spacecadet-api-kn54.onrender.com/api/v1
set CMAKE_OBJECT_PATH_MAX=1024
rem Expo CLI otherwise resolves Metro's root to the monorepo root, breaking
rem Gradle's relative --entry-file on Windows. Pin it to apps/mobile.
set EXPO_NO_METRO_WORKSPACE_ROOT=1
cd /d C:\sc\r\apps\mobile\android
call gradlew.bat assembleRelease --console=plain
exit /b %ERRORLEVEL%
