#include <windows.h>
__declspec(dllexport) HRESULT WINAPI Windowing_DllGetActivationFactory(void*n,void**f){ if(f)*f=0; return 0x80040111; }
