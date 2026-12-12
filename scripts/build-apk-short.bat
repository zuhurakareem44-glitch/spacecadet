@echo off
set EXPO_PUBLIC_API_BASE_URL=https://spacecadet-api.onrender.com/api/v1
cd /d C:\sc\r\apps\mobile\android
call gradlew.bat assembleRelease --console=plain
exit /b %ERRORLEVEL%
