#include <windows.h>
__declspec(dllexport) HRESULT WINAPI MappingFreePropertyBag(void*b){return S_OK;}
__declspec(dllexport) HRESULT WINAPI MappingFreeServices(void*b){return S_OK;}
__declspec(dllexport) HRESULT WINAPI MappingGetServices(void*o,void**s,DWORD*n){*s=0;*n=0;return S_OK;}
__declspec(dllexport) HRESULT WINAPI MappingRecognizeText(void*s,void*t,DWORD l,DWORD i,void*o,void*b){return E_NOTIMPL;}
