#include "fake.h"
void stackscan(void **sp, int n, const char *what){
    std::string line; int k=0; char b[160];
    MEMORY_BASIC_INFORMATION si; VirtualQuery(sp,&si,sizeof si); void **end=(void**)((char*)si.BaseAddress+si.RegionSize);
    for(int i=0;i<n && sp+i<end && k<110;i++){ BYTE*p=(BYTE*)sp[i]; MEMORY_BASIC_INFORMATION mi; HMODULE m=0;
        if((ULONG_PTR)p<0x10000||!VirtualQuery(p,&mi,sizeof mi)||mi.State!=MEM_COMMIT||!(mi.Protect&0xf0)||mi.Type!=MEM_IMAGE) continue;
        m=(HMODULE)mi.AllocationBase; BYTE q[8]; memcpy(q,p-8,8);
        if(!(q[3]==0xe8||(q[2]==0xff&&q[3]==0x15)||(q[6]==0xff&&(q[7]&0xf8)==0xd0)||q[5]==0xff||(q[5]==0x41&&q[6]==0xff))) continue;
        char f[MAX_PATH]="?"; GetModuleFileNameA(m,f,MAX_PATH); char *s=strrchr(f,'\\'); sprintf(b,"%s+%llx",s?s+1:f,(unsigned long long)(p-(BYTE*)m)); logf("  %s #%d %s",what,i,b); k++; }
}
static LONG WINAPI veh(EXCEPTION_POINTERS *e){
    DWORD c=e->ExceptionRecord->ExceptionCode; static LONG n;
    if(c==0xe0434352||c==0x406d1388||c==0x40010006||c==0x4001000a) return 0;
    if(InterlockedIncrement(&n)>40) return 0;
    HMODULE m=0; GetModuleHandleExA(6,(char*)e->ExceptionRecord->ExceptionAddress,&m); char f[MAX_PATH]="?"; GetModuleFileNameA(m,f,MAX_PATH);
    logf("EXC %08x at %s+%llx info %llx %llx %llx %llx",c,strrchr(f,'\\'),(unsigned long long)((char*)e->ExceptionRecord->ExceptionAddress-(char*)m),e->ExceptionRecord->ExceptionInformation[0],e->ExceptionRecord->ExceptionInformation[1],e->ExceptionRecord->ExceptionInformation[2],e->ExceptionRecord->ExceptionInformation[3]);
    if(c==0x80000100){ auto x=e->ExceptionRecord->ExceptionInformation; if(x[1]>>16) logf("UNIMPLEMENTED %s.%s",(char*)x[0],(char*)x[1]); else logf("UNIMPLEMENTED %s.#%d",(char*)x[0],(int)x[1]); }
    stackscan((void**)e->ContextRecord->Rsp,700,"at"); return 0; }
BOOL WINAPI DllMain(HINSTANCE h,DWORD r,void*){ if(r==1){ static bool once; char f[MAX_PATH]; GetModuleFileNameA(h,f,MAX_PATH); if(strstr(f,"wuicomp")){ AddVectoredExceptionHandler(1,veh); } } return TRUE; }

extern "C" __declspec(dllexport) void WINAPI F_Stack(void **sp){ stackscan(sp,2500,"ff"); }
