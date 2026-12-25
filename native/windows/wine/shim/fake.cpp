#include "fake.h"
typedef const WCHAR *(WINAPI *PGS)(void*,UINT32*);
IUnknown *calFactory(const char *n);
extern "C" __declspec(dllexport) HRESULT WINAPI DllGetActivationFactory(void *cls, void **out){
    PGS g=(PGS)GetProcAddress(GetModuleHandleW(L"combase.dll"),"WindowsGetStringRawBuffer"); char n[200]; WideCharToMultiByte(CP_UTF8,0,g(cls,0),-1,n,200,0,0);
    logf("FACTORY %s",n); if(IUnknown*f=calFactory(n)){ *out=f; return S_OK; } static const GUID af={0x35,0,0,{0xc0,0,0,0,0,0,0,0x46}}; *out=make((std::string(n)+".factory").c_str(),af); return S_OK; }
extern "C" __declspec(dllexport) HRESULT WINAPI F_1038(void *a, void **b){ logf("dcomp#1038 %p %p",a,b); return E_NOTIMPL; }
extern "C" __declspec(dllexport) HRESULT WINAPI F_1040(void *a, void *b,void*c,void*d){ logf("dcomp#1040 %p %p %p %p",a,b,c,d); return E_NOTIMPL; }
