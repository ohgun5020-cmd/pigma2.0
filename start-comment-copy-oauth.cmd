@echo off
powershell.exe -NoProfile -File "%~dp0start-comment-copy-oauth.ps1"
if errorlevel 1 pause
