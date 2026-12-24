#include <windows.h>
__declspec(dllexport) BOOL WINAPI IsWellFormedTag(const WCHAR *t){ return t && *t; }
