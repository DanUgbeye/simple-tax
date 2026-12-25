#pragma once
#include <windows.h>
#include <stdio.h>
#include <stdarg.h>
#include <string.h>
#include <utility>
#include <map>
#include <vector>
#include <string>
static void logf(const char *f, ...) {
    char b[1024]; va_list a; va_start(a,f); int n=snprintf(b,64,"FAKE %04x ",(unsigned)GetCurrentThreadId()); n+=vsnprintf(b+n,sizeof(b)-n-2,f,a); va_end(a);
    if(n>(int)sizeof(b)-2) n=sizeof(b)-2; b[n++]='\n'; DWORD w; WriteFile(GetStdHandle(STD_ERROR_HANDLE),b,n,&w,0);
}
static std::string gs(REFGUID g){ char b[64]; sprintf(b,"%08lx-%04x-%04x-%02x%02x-%02x%02x%02x%02x%02x%02x",g.Data1,g.Data2,g.Data3,g.Data4[0],g.Data4[1],g.Data4[2],g.Data4[3],g.Data4[4],g.Data4[5],g.Data4[6],g.Data4[7]); return b; }
struct Obj;
typedef HRESULT (*Fn)(Obj*,void*,void*,void*,void*,void*,void*,void*);
struct Obj { void **vt; LONG ref; std::string name; GUID iid; };
Obj *make(const char *name, REFGUID iid);
template<int N> HRESULT WINAPI slot(Obj *o,void*a,void*b,void*c,void*d,void*e) {
    logf("CALL %s {%s} slot %d (%p %p %p %p %p)",o->name.c_str(),gs(o->iid).c_str(),N,a,b,c,d,e); return E_NOTIMPL; }
static HRESULT WINAPI oQI(Obj *o,REFIID i,void **out){
    if(i==IID_IUnknown){ InterlockedIncrement(&o->ref); *out=o; return S_OK; }
    logf("QI %s -> {%s}",o->name.c_str(),gs(i).c_str()); *out=make(o->name.c_str(),i); return S_OK; }
static ULONG WINAPI oAdd(Obj *o){ return InterlockedIncrement(&o->ref); }
static ULONG WINAPI oRel(Obj *o){ return InterlockedDecrement(&o->ref); }
template<int... I> void **mkvt(std::integer_sequence<int,I...>){ static void *t[]={(void*)slot<I>...}; t[0]=(void*)oQI;t[1]=(void*)oAdd;t[2]=(void*)oRel; return t; }
inline Obj *make(const char *name, REFGUID iid){ return new Obj{mkvt(std::make_integer_sequence<int,160>()),1,name,iid}; }
