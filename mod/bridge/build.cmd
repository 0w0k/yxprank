@echo off
setlocal
call "%ProgramFiles(x86)%\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvars64.bat" >nul
if errorlevel 1 exit /b 1
cl /nologo /O2 /MT /W3 /LD /utf-8 bridge\RankBridge.cpp /Fo:obj\RankBridge.obj /link /OUT:out\native\RankBridge.dll /IMPLIB:obj\RankBridge.lib
