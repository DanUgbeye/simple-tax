#include <windows.h>
__declspec(dllexport) HRESULT WINAPI IsDeveloperModeEnabled(BOOL *b){ if(b)*b=FALSE; return S_OK; }
