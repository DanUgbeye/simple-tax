// A small DirectComposition: visual trees with surface/swapchain content, drawn into the target window with GDI.
#include "fake.h"
#include <d3d11_1.h>
#include <dxgi1_3.h>
#include <d2d1_1.h>
#include <mutex>
#include <algorithm>
#include <math.h>
#include <functional>
void patchall(); static std::recursive_mutex mx;
#define LK std::lock_guard<std::recursive_mutex> lk(mx)
static GUID G(const char *s){ GUID g; unsigned a,b,c,d[8]; sscanf(s,"%8x-%4x-%4x-%2x%2x-%2x%2x%2x%2x%2x%2x",&a,&b,&c,d,d+1,d+2,d+3,d+4,d+5,d+6,d+7); g.Data1=a;g.Data2=b;g.Data3=c;for(int i=0;i<8;i++)g.Data4[i]=d[i]; return g; }
static const GUID I_Dev1=G("c37ea93a-e7aa-450d-b16f-9746cb0407f3"),I_Dev2=G("75f6468d-1b8e-447c-9bc6-75fea80b5b25"),I_Dev3=G("0987cb06-f916-48bf-8d35-ce7641781bd9"),I_Desk=G("5f4633fe-1e08-4cb8-8c75-ce24333f5602"),
 I_Vis=G("4d93059d-097b-4651-9a60-f0f25116e2f3"),I_Vis2=G("e8de1639-4331-4b26-bc5f-6a321d347a85"),I_Tgt=G("eacdd04c-117e-4e17-88f4-d1b12b0e3d89"),
 I_Surf=G("bb8a4953-2c99-4f5a-96f5-4819027fa3ac"),I_Vis3=G("2775f462-b6c1-4015-b0be-b3e7d6a4976d"),I_VisP=G("2c4eef28-1bc0-4736-b7dd-b62692f9bd67"),I_VSurf=G("ae471c51-5f53-4a24-8d3e-d0c39c30b3f0"),I_Fact=G("e334bc12-3937-4e02-85eb-fcf4eb30d2c8"),I_Mine=G("aaaa0001-0000-0000-0000-000000000001"),I_MineV=G("aaaa0002-0000-0000-0000-000000000001"),I_MineT=G("aaaa0003-0000-0000-0000-000000000001");
// objects that accept everything (transforms, effects, clips, animations)
template<int N> HRESULT WINAPI okslot(Obj *o,void*a,void*b,void*c){ static std::map<std::string,int> n; if(n[o->name]++<2) logf("ok %s slot %d (%p %p %p)",o->name.c_str(),N,a,b,c); return S_OK; }
static HRESULT WINAPI okQI(Obj*o,REFIID i,void**p){ o->ref++; *p=o; return S_OK; }
template<int... I> void **okvt(std::integer_sequence<int,I...>){ static void *t[]={(void*)okslot<I>...}; t[0]=(void*)okQI;t[1]=(void*)oAdd;t[2]=(void*)oRel; return t; }
static HRESULT okobj(const char *n, void **out){ *out=new Obj{okvt(std::make_integer_sequence<int,100>()),1,n,GUID()}; return S_OK; }

#define UNK(...) LONG rc=1; virtual HRESULT WINAPI QueryInterface(REFIID i,void **o){ const GUID ok[]={IID_IUnknown,__VA_ARGS__}; for(auto &g:ok) if(g==i){ InterlockedIncrement(&rc); *o=this; return S_OK; } logf("%s: no {%s}",__PRETTY_FUNCTION__+20,gs(i).c_str()); *o=0; return E_NOINTERFACE; } \
 virtual ULONG WINAPI AddRef(){ return InterlockedIncrement(&rc);} virtual ULONG WINAPI Release(){ return InterlockedDecrement(&rc);} // leak on purpose


struct M { float a=1,b=0,c=0,d=1,x=0,y=0; };
static M mul(const M&p,const M&q){ return M{p.a*q.a+p.b*q.c,p.a*q.b+p.b*q.d,p.c*q.a+p.d*q.c,p.c*q.b+p.d*q.d,p.x*q.a+p.y*q.c+q.x,p.x*q.b+p.y*q.d+q.y}; } // p then q
struct Xf { LONG rc=1; virtual HRESULT WINAPI QueryInterface(REFIID,void**o){rc++;*o=this;return S_OK;} virtual ULONG WINAPI AddRef(){return ++rc;} virtual ULONG WINAPI Release(){return --rc;}
#define FL(n,v) virtual HRESULT WINAPI n##_a(void*){return S_OK;} virtual HRESULT WINAPI n(float f){ v=f; return S_OK; }
};
// host-side view of an object made here: found by pointer
struct Info { std::function<M()> m; std::function<float()> op; std::function<bool(D2D_RECT_F&,float&)> clip; }; static std::map<void*,Info> infos;
struct XTranslate:Xf{ float x=0,y=0,z=0; FL(X,x) FL(Y,y) FL(Z,z) };
struct XScale:Xf{ float sx=1,sy=1,cx=0,cy=0; FL(A,sx) FL(B,sy) FL(C,cx) FL(D,cy) };
struct XMatrix:Xf{ D2D_MATRIX_3X2_F m={{{1,0,0,1,0,0}}}; virtual HRESULT WINAPI Set(const D2D_MATRIX_3X2_F&v){m=v;return S_OK;} virtual HRESULT WINAPI Ea(int r,int c,void*){return S_OK;} virtual HRESULT WINAPI E(int r,int c,float f){m.m[r][c]=f;return S_OK;} };
struct XEffect:Xf{ float o=1; FL(O,o) virtual HRESULT WINAPI T3(void*t){ if(t) logf("effect 3d transform %p",t); return S_OK;} };
struct XClip:Xf{ float l=-1e9,t=-1e9,r=1e9,b=1e9,q[8]={}; FL(L,l) FL(T,t) FL(R,r) FL(B,b) FL(Q0,q[0]) FL(Q1,q[1]) FL(Q2,q[2]) FL(Q3,q[3]) FL(Q4,q[4]) FL(Q5,q[5]) FL(Q6,q[6]) FL(Q7,q[7]) };
static HRESULT mkTranslate(void**o){ auto x=new XTranslate; infos[x].m=[x]{return M{1,0,0,1,x->x,x->y};}; *o=x; return S_OK; }
static HRESULT mkScale(void**o){ auto x=new XScale; infos[x].m=[x]{return M{x->sx,0,0,x->sy,x->cx-x->cx*x->sx,x->cy-x->cy*x->sy};}; *o=x; return S_OK; }
static HRESULT mkMatrix(void**o){ auto x=new XMatrix; infos[x].m=[x]{auto&m=x->m;return M{m._11,m._12,m._21,m._22,m._31,m._32};}; *o=x; return S_OK; }
static HRESULT mkGroup(void**t,UINT n,void**o){ auto x=new Xf; std::vector<void*> v(t,t+n); infos[x].m=[v]{ M r; for(void*p:v){auto i=infos.find(p); if(i!=infos.end()&&i->second.m) r=mul(r,i->second.m());} return r;}; *o=x; return S_OK; }
static HRESULT mkEffect(void**o){ auto x=new XEffect; infos[x].op=[x]{return x->o;}; *o=x; return S_OK; }
static HRESULT mkClip(void**o){ auto x=new XClip; infos[x].clip=[x](D2D_RECT_F&r,float&q){r={x->l,x->t,x->r,x->b};q=x->q[0];return true;}; *o=x; return S_OK; }
struct Pix { int w=0,h=0; bool opaque=false; std::vector<UINT> p; };
static ID3D11Device *devOf(IUnknown *u){ if(!u) return 0; ID3D11Device *d=0; if(SUCCEEDED(u->QueryInterface(__uuidof(ID3D11Device),(void**)&d))) return d;
    ID2D1Device *d2=0; if(SUCCEEDED(u->QueryInterface(__uuidof(ID2D1Device),(void**)&d2))){ logf("rendering device is d2d"); } return 0; }
static void readback(ID3D11Texture2D *t, Pix &px){
    D3D11_TEXTURE2D_DESC d; t->GetDesc(&d); ID3D11Device *dev; t->GetDevice(&dev); ID3D11DeviceContext *c; dev->GetImmediateContext(&c);
    D3D11_TEXTURE2D_DESC s=d; s.Usage=D3D11_USAGE_STAGING; s.BindFlags=0; s.MiscFlags=0; s.CPUAccessFlags=D3D11_CPU_ACCESS_READ; s.MipLevels=1; s.ArraySize=1;
    ID3D11Texture2D *st=0; if(SUCCEEDED(dev->CreateTexture2D(&s,0,&st))){ c->CopySubresourceRegion(st,0,0,0,0,t,0,0); D3D11_MAPPED_SUBRESOURCE m;
        if(SUCCEEDED(c->Map(st,0,D3D11_MAP_READ,0,&m))){ LK; px.w=d.Width; px.h=d.Height; px.p.resize(d.Width*d.Height); bool rg=d.Format==DXGI_FORMAT_R8G8B8A8_UNORM||d.Format==DXGI_FORMAT_R8G8B8A8_TYPELESS||d.Format==DXGI_FORMAT_R8G8B8A8_UNORM_SRGB;
            for(UINT y=0;y<d.Height;y++){ UINT *a=(UINT*)((char*)m.pData+y*m.RowPitch),*b=&px.p[y*d.Width]; if(rg) for(UINT x=0;x<d.Width;x++){ UINT v=a[x]; b[x]=(v&0xff00ff00)|((v&0xff)<<16)|((v>>16)&0xff);} else memcpy(b,a,d.Width*4); }
            c->Unmap(st,0);} st->Release(); }
    c->Release(); dev->Release(); }
struct Surface {
    ID3D11Device *dev; UINT w,h; DXGI_FORMAT f; int alpha; ID3D11Texture2D *tex=0; Pix px;
    UNK(I_Surf,I_VSurf,I_Mine)
    void mk(){ if(tex){tex->Release();tex=0;} D3D11_TEXTURE2D_DESC d={}; d.Width=std::max(1u,w); d.Height=std::max(1u,h); d.MipLevels=d.ArraySize=1; d.Format=f; d.SampleDesc.Count=1; d.BindFlags=D3D11_BIND_RENDER_TARGET|D3D11_BIND_SHADER_RESOURCE; if(f==DXGI_FORMAT_B8G8R8A8_UNORM) d.MiscFlags=D3D11_RESOURCE_MISC_GDI_COMPATIBLE;
        HRESULT hr=dev?dev->CreateTexture2D(&d,0,&tex):E_FAIL; logf("surface %p %ux%u fmt %d alpha %d -> %x",this,w,h,f,alpha,hr); px.opaque=alpha==3; }
    virtual HRESULT WINAPI BeginDraw(const RECT *r,REFIID i,void **o,POINT *off){ if(!tex) mk(); if(!tex) return E_FAIL; off->x=r?r->left:0; off->y=r?r->top:0; HRESULT hr=tex->QueryInterface(i,o); static int n; if(n++<12||FAILED(hr)) logf("BeginDraw %p rect %d,%d {%s} %x",this,off->x,off->y,gs(i).c_str(),hr); return hr; }
    virtual HRESULT WINAPI EndDraw(){ if(tex) readback(tex,px); return S_OK; }
    virtual HRESULT WINAPI SuspendDraw(){ return S_OK; } virtual HRESULT WINAPI ResumeDraw(){ return S_OK; }
    virtual HRESULT WINAPI Scroll(const RECT*,const RECT*,int,int){ return S_OK; }
    virtual HRESULT WINAPI Resize(UINT a,UINT b){ LK; w=a;h=b; mk(); return S_OK; }
    virtual HRESULT WINAPI Trim(const RECT*,UINT){ return S_OK; }
};
struct Color { UNK(I_Mine) UINT c; };
struct Target;
struct Visual { 
    float ox=0,oy=0; D2D_MATRIX_3X2_F m={{{1,0,0,1,0,0}}}; bool hasClip=false; D2D_RECT_F clip; IUnknown *content=0; std::vector<Visual*> kids; void *xt=0,*xe=0,*xc=0; Target *shared=0; float sw=0,sh=0; const char *kind="visual";
    UNK(I_Vis,I_Vis2,I_Vis3,I_VisP,I_MineV)
    virtual HRESULT WINAPI OXa(void*){return S_OK;} virtual HRESULT WINAPI OX(float v){LK;ox=v;return S_OK;} virtual HRESULT WINAPI OYa(void*){return S_OK;} virtual HRESULT WINAPI OY(float v){LK;oy=v;return S_OK;}
    virtual HRESULT WINAPI Ta(void*t){LK;xt=t;if(t)((IUnknown*)t)->AddRef();else m={{{1,0,0,1,0,0}}};return S_OK;} virtual HRESULT WINAPI T(const D2D_MATRIX_3X2_F &x){LK;m=x;xt=0;return S_OK;} virtual HRESULT WINAPI TP(void*){return S_OK;} virtual HRESULT WINAPI Eff(void*e){LK;xe=e;return S_OK;}
    virtual HRESULT WINAPI IM(int){return S_OK;} virtual HRESULT WINAPI BM(int){return S_OK;} virtual HRESULT WINAPI Ca(void*c){LK; hasClip=false; xc=c; return S_OK;} virtual HRESULT WINAPI C(const D2D_RECT_F &r){LK;clip=r;hasClip=true;xc=0;return S_OK;}
    virtual HRESULT WINAPI Content(IUnknown*c){ LK; logf("visual %p content %p",this,c); if(c)c->AddRef(); content=c; return S_OK;}
    static Visual *of(IUnknown*u){ Visual*v=0; if(u&&FAILED(u->QueryInterface(I_MineV,(void**)&v))) logf("foreign visual %p",u); return v; }
    virtual HRESULT WINAPI Add(IUnknown*u,BOOL above,IUnknown*ref){ LK; Visual*v=of(u),*r=of(ref); if(!v) return E_INVALIDARG; logf("visual %p add %p above %d ref %p",this,v,above,r);
        auto it=std::find(kids.begin(),kids.end(),r); if(r&&it!=kids.end()) kids.insert(above?it+1:it,v); else if(above) kids.push_back(v); else kids.insert(kids.begin(),v); return S_OK; }
    virtual HRESULT WINAPI Rem(IUnknown*u){ LK; Visual*v=of(u); kids.erase(std::remove(kids.begin(),kids.end(),v),kids.end()); return S_OK; }
    virtual HRESULT WINAPI RemAll(){ LK; kids.clear(); return S_OK; }
    virtual HRESULT WINAPI CM(int){return S_OK;} virtual HRESULT WINAPI OM(int){return S_OK;} virtual HRESULT WINAPI BF(int){return S_OK;}
    float op3=1; BOOL vis=TRUE;
    virtual HRESULT WINAPI x22(){return S_OK;} virtual HRESULT WINAPI x23(){return S_OK;} virtual HRESULT WINAPI x24(){return S_OK;} virtual HRESULT WINAPI x25(){return S_OK;} virtual HRESULT WINAPI x26(){return S_OK;} virtual HRESULT WINAPI x27(){return S_OK;} virtual HRESULT WINAPI x28(){return S_OK;} virtual HRESULT WINAPI x29(){return S_OK;} virtual HRESULT WINAPI O3(float f){LK;op3=f;return S_OK;} virtual HRESULT WINAPI T3o(void*t){ if(t) logf("visual 3d obj"); return S_OK;} virtual HRESULT WINAPI T3m(const float*f){LK; m._11=f[0];m._12=f[1];m._21=f[4];m._22=f[5];m._31=f[12];m._32=f[13];xt=0;return S_OK;} virtual HRESULT WINAPI Vis(BOOL b){LK;vis=b;return S_OK;} virtual HRESULT WINAPI x34(){return S_OK;} virtual HRESULT WINAPI x35(){return S_OK;} virtual HRESULT WINAPI W(float f){LK;sw=f;return S_OK;} virtual HRESULT WINAPI H(float f){LK;sh=f;return S_OK;}
    virtual HRESULT WINAPI x38(void*a,void*b){static int n;if(n++<2)logf("visual slot38 %p %p",a,b);return S_OK;} virtual HRESULT WINAPI x39(void*a,void*b){static int n;if(n++<2)logf("visual slot39 %p %p",a,b);return S_OK;} virtual HRESULT WINAPI x40(void*a,void*b){static int n;if(n++<2)logf("visual slot40 %p %p",a,b);return S_OK;} virtual HRESULT WINAPI x41(void*a,void*b){static int n;if(n++<2)logf("visual slot41 %p %p",a,b);return S_OK;} virtual HRESULT WINAPI x42(void*a,void*b){static int n;if(n++<2)logf("visual slot42 %p %p",a,b);return S_OK;} virtual HRESULT WINAPI x43(void*a,void*b){static int n;if(n++<2)logf("visual slot43 %p %p",a,b);return S_OK;} virtual HRESULT WINAPI x44(void*a,void*b){static int n;if(n++<2)logf("visual slot44 %p %p",a,b);return S_OK;} virtual HRESULT WINAPI x45(void*a,void*b){static int n;if(n++<2)logf("visual slot45 %p %p",a,b);return S_OK;} virtual HRESULT WINAPI x46(void*a,void*b){static int n;if(n++<2)logf("visual slot46 %p %p",a,b);return S_OK;} virtual HRESULT WINAPI x47(void*a,void*b){static int n;if(n++<2)logf("visual slot47 %p %p",a,b);return S_OK;} virtual HRESULT WINAPI x48(void*a,void*b){static int n;if(n++<2)logf("visual slot48 %p %p",a,b);return S_OK;} virtual HRESULT WINAPI x49(void*a,void*b){static int n;if(n++<2)logf("visual slot49 %p %p",a,b);return S_OK;} virtual HRESULT WINAPI x50(void*a,void*b){static int n;if(n++<2)logf("visual slot50 %p %p",a,b);return S_OK;} virtual HRESULT WINAPI x51(void*a,void*b){static int n;if(n++<2)logf("visual slot51 %p %p",a,b);return S_OK;} virtual HRESULT WINAPI x52(void*a,void*b){static int n;if(n++<2)logf("visual slot52 %p %p",a,b);return S_OK;} virtual HRESULT WINAPI x53(void*a,void*b){static int n;if(n++<2)logf("visual slot53 %p %p",a,b);return S_OK;} virtual HRESULT WINAPI x54(void*a,void*b){static int n;if(n++<2)logf("visual slot54 %p %p",a,b);return S_OK;} virtual HRESULT WINAPI x55(void*a,void*b){static int n;if(n++<2)logf("visual slot55 %p %p",a,b);return S_OK;} virtual HRESULT WINAPI x56(void*a,void*b){static int n;if(n++<2)logf("visual slot56 %p %p",a,b);return S_OK;} virtual HRESULT WINAPI x57(void*a,void*b){static int n;if(n++<2)logf("visual slot57 %p %p",a,b);return S_OK;} virtual HRESULT WINAPI x58(void*a,void*b){static int n;if(n++<2)logf("visual slot58 %p %p",a,b);return S_OK;} virtual HRESULT WINAPI x59(void*a,void*b){static int n;if(n++<2)logf("visual slot59 %p %p",a,b);return S_OK;} virtual HRESULT WINAPI x60(void*a,void*b){static int n;if(n++<2)logf("visual slot60 %p %p",a,b);return S_OK;} virtual HRESULT WINAPI x61(void*a,void*b){static int n;if(n++<2)logf("visual slot61 %p %p",a,b);return S_OK;} virtual HRESULT WINAPI x62(void*a,void*b){static int n;if(n++<2)logf("visual slot62 %p %p",a,b);return S_OK;} virtual HRESULT WINAPI x63(void*a,void*b){static int n;if(n++<2)logf("visual slot63 %p %p",a,b);return S_OK;} virtual HRESULT WINAPI x64(void*a,void*b){static int n;if(n++<2)logf("visual slot64 %p %p",a,b);return S_OK;} virtual HRESULT WINAPI x65(void*a,void*b){static int n;if(n++<2)logf("visual slot65 %p %p",a,b);return S_OK;} virtual HRESULT WINAPI x66(void*a,void*b){static int n;if(n++<2)logf("visual slot66 %p %p",a,b);return S_OK;} virtual HRESULT WINAPI x67(void*a,void*b){static int n;if(n++<2)logf("visual slot67 %p %p",a,b);return S_OK;} virtual HRESULT WINAPI x68(void*a,void*b){static int n;if(n++<2)logf("visual slot68 %p %p",a,b);return S_OK;} virtual HRESULT WINAPI x69(void*a,void*b){static int n;if(n++<2)logf("visual slot69 %p %p",a,b);return S_OK;}
};
static std::vector<Target*> targets; static std::map<HANDLE,Target*> shared;
struct Target { HWND hwnd=0; Visual *root=0; BOOL top=0; UNK(I_Tgt,I_MineT)
    virtual HRESULT WINAPI SetRoot(IUnknown*v){ LK; root=v?Visual::of(v):0; logf("target %p hwnd %p root %p",this,hwnd,root); return S_OK; } };
struct Canvas { int w,h; std::vector<UINT> p; };
static inline UINT samp(const Pix&s,int x,int y){ x=std::max(0,std::min(s.w-1,x)); y=std::max(0,std::min(s.h-1,y)); UINT v=s.p[y*s.w+x]; return s.opaque?v|0xff000000:v; }
static void blend(Canvas &c,const Pix &s,const M &m,RECT cl,float op){ if(!s.w||op<=0) return; float det=m.a*m.d-m.b*m.c; if(fabsf(det)<1e-9f) return;
    float xs[4],ys[4]; for(int i=0;i<4;i++){ float px=i&1?s.w:0,py=i&2?s.h:0; xs[i]=px*m.a+py*m.c+m.x; ys[i]=px*m.b+py*m.d+m.y; }
    int x0=std::max<int>(cl.left,floorf(*std::min_element(xs,xs+4)+.5f)),x1=std::min<int>(cl.right,floorf(*std::max_element(xs,xs+4)+.5f)),y0=std::max<int>(cl.top,floorf(*std::min_element(ys,ys+4)+.5f)),y1=std::min<int>(cl.bottom,floorf(*std::max_element(ys,ys+4)+.5f));
    bool smooth=s.w>1&&(fabsf(m.a-1)>1e-4||fabsf(m.d-1)>1e-4||m.b||m.c); int o8=(int)(op*256+.5f);
    for(int y=y0;y<y1;y++) for(int x=x0;x<x1;x++){ float dx=x+.5f-m.x,dy=y+.5f-m.y,u=(dx*m.d-dy*m.c)/det,v=(dy*m.a-dx*m.b)/det; if(u<0||v<0||u>=s.w||v>=s.h) continue; UINT a;
        if(!smooth) a=samp(s,(int)u,(int)v); else { u-=.5f;v-=.5f; int iu=floorf(u),iv=floorf(v); float fu=u-iu,fv=v-iv; UINT p=samp(s,iu,iv),q=samp(s,iu+1,iv),r=samp(s,iu,iv+1),t=samp(s,iu+1,iv+1); a=0; for(int k=0;k<32;k+=8) a|=(UINT)(((p>>k&255)*(1-fu)+(q>>k&255)*fu)*(1-fv)+((r>>k&255)*(1-fu)+(t>>k&255)*fu)*fv+.5f)<<k; }
        if(o8<256){ UINT o=0; for(int k=0;k<32;k+=8) o|=((a>>k&255)*o8>>8)<<k; a=o; } if(!a) continue; UINT al=a>>24,&d=c.p[y*c.w+x]; if(al==255){d=a;continue;} UINT ia=255-al,o=0; for(int k=0;k<32;k+=8){ UINT w=(a>>k&255)+((d>>k&255)*ia+127)/255; o|=std::min(w,255u)<<k; } d=o; } }
static std::map<IUnknown*,Pix> scpix;
extern "C" __declspec(dllexport) void WINAPI F_Presented(IUnknown *sc, ID3D11Texture2D *bb, int alpha);
static void walk(Canvas &c,Visual *v,M w,RECT cl,float op,int depth){ if(!v||depth>40||!v->vis) return; op*=v->op3; M l{v->m._11,v->m._12,v->m._21,v->m._22,v->m._31,v->m._32}; if(v->xt){auto i=infos.find(v->xt); if(i!=infos.end()&&i->second.m) l=i->second.m();} l.x+=v->ox; l.y+=v->oy; w=mul(l,w);
    D2D_RECT_F r; float q=0; bool hc=v->hasClip; if(hc) r=v->clip; else if(v->xc){auto i=infos.find(v->xc); if(i!=infos.end()&&i->second.clip) hc=i->second.clip(r,q);}
    if(v->xe){auto i=infos.find(v->xe); if(i!=infos.end()&&i->second.op) op*=i->second.op();}
    if(hc){ float x0=r.left*w.a+w.x,x1=r.right*w.a+w.x,y0=r.top*w.d+w.y,y1=r.bottom*w.d+w.y; auto k=[](float f){return (LONG)floorf(std::max(-1e6f,std::min(1e6f,f))+.5f);}; cl.left=std::max(cl.left,k(std::min(x0,x1)));cl.right=std::min(cl.right,k(std::max(x0,x1)));cl.top=std::max(cl.top,k(std::min(y0,y1)));cl.bottom=std::min(cl.bottom,k(std::max(y0,y1))); }
    if(v->content){ Surface *s=0; if(SUCCEEDED(v->content->QueryInterface(I_Mine,(void**)&s))) { if(s->px.p.size()) { M k=w; if(s->px.w==1&&s->px.h==1&&v->sw>0&&v->sh>0) k=mul(M{v->sw,0,0,v->sh,0,0},w); blend(c,s->px,k,cl,op); } } else { auto i=scpix.find(v->content); if(i!=scpix.end()) blend(c,i->second,w,cl,op); } }
    if(v->shared) walk(c,v->shared->root,w,cl,op,depth+1);
    for(auto k:v->kids) walk(c,k,w,cl,op,depth+1); }
static void present(){ LK; for(auto t:targets){ if(!t->hwnd||!t->root) continue; RECT r; if(!GetClientRect(t->hwnd,&r)||r.right<=0||r.bottom<=0) continue;
    Canvas c{(int)r.right,(int)r.bottom}; c.p.assign(c.w*c.h,0); static std::map<HWND,Canvas> shown; HWND pa=GetAncestor(t->hwnd,GA_PARENT); auto P=shown.end(); while(pa&&(P=shown.find(pa))==shown.end()) pa=GetAncestor(pa,GA_PARENT);
    if(P==shown.end()&&GetWindowLongPtrW(t->hwnd,GWL_STYLE)&WS_CHILD){ HWND top=GetAncestor(t->hwnd,GA_ROOT); for(auto it=shown.begin();it!=shown.end();++it) if(it->first!=t->hwnd&&GetAncestor(it->first,GA_ROOT)==top&&it->second.w>c.w){ P=it; break; } }
    if(P==shown.end()||P->first==t->hwnd){ for(auto it=shown.begin();it!=shown.end();++it) if(it->first!=t->hwnd&&IsWindow(it->first)&&it->second.w>c.w&&(P==shown.end()||it->second.w>P->second.w)) P=it; }
    if(P!=shown.end()&&P->first!=t->hwnd&&P->second.w>c.w){ POINT o={0,0}; MapWindowPoints(t->hwnd,P->first,&o,1); auto&q=P->second; for(int y=0;y<c.h;y++) for(int x=0;x<c.w;x++){ int X=x+o.x,Y=y+o.y; if(X>=0&&Y>=0&&X<q.w&&Y<q.h) c.p[y*c.w+x]=q.p[Y*q.w+X]; } }
    walk(c,t->root,M(),r,1,0); shown[t->hwnd]=c;
    size_t nz=0; for(UINT v:c.p) nz+=v!=0; static std::map<HWND,size_t> was; if(!was.count(t->hwnd)||was[t->hwnd]!=nz) was[t->hwnd]=nz, logf("present hwnd %p %dx%d nonzero %zu",t->hwnd,c.w,c.h,nz); if(!nz) continue;
    BITMAPINFO bi={}; bi.bmiHeader={sizeof(BITMAPINFOHEADER),c.w,-c.h,1,32,BI_RGB}; HDC dc=GetDCEx(t->hwnd,0,DCX_CACHE|DCX_CLIPSIBLINGS|DCX_CLIPCHILDREN); SetDIBitsToDevice(dc,0,0,c.w,c.h,0,0,0,c.h,c.p.data(),&bi,DIB_RGB_COLORS); ReleaseDC(t->hwnd,dc); GdiFlush(); } }
extern "C" __declspec(dllexport) void WINAPI F_Presented(IUnknown *sc, ID3D11Texture2D *bb, int alpha){ { Pix p; readback(bb,p); p.opaque=alpha==3; LK; scpix[sc]=std::move(p);} present(); }
static DWORD WINAPI refresh(void*){ for(;;){ Sleep(300); present(); } }
struct Device; struct Query { Device *d; UNK(I_Mine) virtual HRESULT WINAPI Cur(UINT*o); virtual HRESULT WINAPI Done(UINT*o); };
struct Factory { ID3D11Device*dev; UNK(I_Fact) virtual HRESULT WINAPI CreateSurface(UINT w,UINT h,DXGI_FORMAT f,int a,void**o){ auto s=new Surface; s->dev=dev;s->w=w;s->h=h;s->f=f;s->alpha=a; *o=s; s->mk(); return S_OK; } virtual HRESULT WINAPI CreateVirtualSurface(UINT w,UINT h,DXGI_FORMAT f,int a,void**o){ return CreateSurface(w,h,f,a,o);} };
#define MKOBJ(n) virtual HRESULT WINAPI n(void**o){ return okobj(#n,o); }
struct Device1 { Device *d; virtual HRESULT WINAPI QueryInterface(REFIID,void**); virtual ULONG WINAPI AddRef(){return 2;} virtual ULONG WINAPI Release(){return 1;}
    virtual HRESULT WINAPI Commit(); virtual HRESULT WINAPI Wait(){return S_OK;} virtual HRESULT WINAPI Stats(void*); virtual HRESULT WINAPI TargetForHwnd(HWND,BOOL,void**); virtual HRESULT WINAPI CreateVisual(void**); virtual HRESULT WINAPI CreateSurface(UINT,UINT,DXGI_FORMAT,int,void**); virtual HRESULT WINAPI CreateVirtualSurface(UINT,UINT,DXGI_FORMAT,int,void**);
    virtual HRESULT WINAPI SFromHandle(HANDLE h,void**o){ logf("dev1 surface from handle"); return E_NOTIMPL;} virtual HRESULT WINAPI SFromHwnd(HWND,void**){return E_NOTIMPL;}
    virtual HRESULT WINAPI Translate(void**o){return mkTranslate(o);} virtual HRESULT WINAPI Scale(void**o){return mkScale(o);} MKOBJ(Rotate) MKOBJ(Skew) virtual HRESULT WINAPI Matrix(void**o){return mkMatrix(o);} virtual HRESULT WINAPI Group(void**t,UINT n,void**o){return mkGroup(t,n,o);} MKOBJ(T3) MKOBJ(S3) MKOBJ(R3) MKOBJ(M3) virtual HRESULT WINAPI Group3(void*,UINT,void**o){return okobj("group3",o);} virtual HRESULT WINAPI EffectGroup(void**o){return mkEffect(o);} virtual HRESULT WINAPI RectClip(void**o){return mkClip(o);} MKOBJ(Anim) virtual HRESULT WINAPI Check(BOOL*b){*b=TRUE;return S_OK;} };
struct Device3 { Device *d; virtual HRESULT WINAPI QueryInterface(REFIID,void**); virtual ULONG WINAPI AddRef(){return 2;} virtual ULONG WINAPI Release(){return 1;}
    virtual HRESULT WINAPI Commit(); virtual HRESULT WINAPI Wait(){return S_OK;} virtual HRESULT WINAPI Stats(void*); virtual HRESULT WINAPI CreateVisual(void**); virtual HRESULT WINAPI CreateFactory(IUnknown*,void**); virtual HRESULT WINAPI CreateSurface(UINT,UINT,DXGI_FORMAT,int,void**); virtual HRESULT WINAPI CreateVirtualSurface(UINT,UINT,DXGI_FORMAT,int,void**);
    virtual HRESULT WINAPI Translate(void**o){return mkTranslate(o);} virtual HRESULT WINAPI Scale(void**o){return mkScale(o);} MKOBJ(Rotate) MKOBJ(Skew) virtual HRESULT WINAPI Matrix(void**o){return mkMatrix(o);} virtual HRESULT WINAPI Group(void**t,UINT n,void**o){return mkGroup(t,n,o);} MKOBJ(T3) MKOBJ(S3) MKOBJ(R3) MKOBJ(M3) virtual HRESULT WINAPI Group3(void*,UINT,void**o){return okobj("group3",o);} virtual HRESULT WINAPI EffectGroup(void**o){return mkEffect(o);} virtual HRESULT WINAPI RectClip(void**o){return mkClip(o);} MKOBJ(Anim)
    MKOBJ(Blur) MKOBJ(Brightness) MKOBJ(ColorMatrix) MKOBJ(Shadow) MKOBJ(Hue) MKOBJ(Saturation) MKOBJ(Turbulence) MKOBJ(Linear) MKOBJ(Table) MKOBJ(Composite) MKOBJ(Blend) MKOBJ(Arith) MKOBJ(Affine) };
struct Device { ID3D11Device *rd=0; UINT commits=0; HANDLE ev=0; Device1 v1; Device3 v3; LONG rc=1;
    virtual HRESULT WINAPI QueryInterface(REFIID i,void**o){ if(i==IID_IUnknown||i==I_Dev2||i==I_Desk||i==I_Mine){rc++;*o=this;return S_OK;} if(i==I_Dev1){*o=&v1;return S_OK;} if(i==I_Dev3){*o=&v3;return S_OK;} if(gs(i)=="6b556968-2d25-11e2-99f6-8bc36088709b"||gs(i)=="ca67b562-1c32-4017-9dd9-3d4b7e2510aa"||gs(i)=="{6b556968-2d25-11e2-99f6-8bc36088709b}"||gs(i)=="{ca67b562-1c32-4017-9dd9-3d4b7e2510aa}") return okobj("devextra",o); logf("device: no {%s}",gs(i).c_str()); *o=0; return E_NOINTERFACE; }
    virtual ULONG WINAPI AddRef(){return ++rc;} virtual ULONG WINAPI Release(){return --rc;}
    virtual HRESULT WINAPI Commit(){ { LK; commits++; } present(); if(ev) SetEvent(ev); return S_OK; }
    virtual HRESULT WINAPI Wait(){return S_OK;}
    virtual HRESULT WINAPI Stats(void*p){ LARGE_INTEGER*l=(LARGE_INTEGER*)p,f; QueryPerformanceFrequency(&f); QueryPerformanceCounter(&l[0]); *(DXGI_RATIONAL*)&l[1]={60,1}; l[2]=l[0]; l[3]=f; l[4].QuadPart=l[0].QuadPart+f.QuadPart/60; return S_OK; }
    virtual HRESULT WINAPI CreateVisual(void**o){ auto v=new Visual; *o=v; return S_OK; }
    virtual HRESULT WINAPI CreateFactory(IUnknown*u,void**o){ auto f=new Factory; f->dev=devOf(u); logf("surface factory dev %p",f->dev); *o=f; return S_OK; }
    virtual HRESULT WINAPI CreateSurface(UINT w,UINT h,DXGI_FORMAT f,int a,void**o){ Factory k; k.dev=rd; return k.CreateSurface(w,h,f,a,o); }
    virtual HRESULT WINAPI CreateVirtualSurface(UINT w,UINT h,DXGI_FORMAT f,int a,void**o){ return CreateSurface(w,h,f,a,o); }
    virtual HRESULT WINAPI Translate(void**o){return mkTranslate(o);} virtual HRESULT WINAPI Scale(void**o){return mkScale(o);} MKOBJ(Rotate) MKOBJ(Skew) virtual HRESULT WINAPI Matrix(void**o){return mkMatrix(o);} virtual HRESULT WINAPI Group(void**t,UINT n,void**o){return mkGroup(t,n,o);} MKOBJ(T3) MKOBJ(S3) MKOBJ(R3) MKOBJ(M3) virtual HRESULT WINAPI Group3(void*,UINT,void**o){return okobj("group3",o);} virtual HRESULT WINAPI EffectGroup(void**o){return mkEffect(o);} virtual HRESULT WINAPI RectClip(void**o){return mkClip(o);} MKOBJ(Anim)
    virtual HRESULT WINAPI TargetForHwnd(HWND h,BOOL top,void**o){ LK; auto t=new Target; t->hwnd=h; t->top=top; targets.push_back(t); *o=t; char c[80]=""; GetClassNameA(h,c,80); logf("target for hwnd %p '%s' top %d -> %p",h,c,top,t); static bool r; if(!r){r=true;CreateThread(0,0,refresh,0,0,0);} return S_OK; }
    virtual HRESULT WINAPI SFromHandle(HANDLE h,void**o){ logf("surface from handle %p",h); return E_NOTIMPL; } virtual HRESULT WINAPI SFromHwnd(HWND,void**){return E_NOTIMPL;}
};
HRESULT Device1::QueryInterface(REFIID i,void**o){ if(i==I_Dev1){*o=this;return S_OK;} return d->QueryInterface(i,o);} HRESULT Device1::Commit(){return d->Commit();} HRESULT Device1::Stats(void*p){return d->Stats(p);} HRESULT Device1::TargetForHwnd(HWND h,BOOL t,void**o){return d->TargetForHwnd(h,t,o);} HRESULT Device1::CreateVisual(void**o){return d->CreateVisual(o);} HRESULT Device1::CreateSurface(UINT w,UINT h,DXGI_FORMAT f,int a,void**o){return d->CreateSurface(w,h,f,a,o);} HRESULT Device1::CreateVirtualSurface(UINT w,UINT h,DXGI_FORMAT f,int a,void**o){return d->CreateSurface(w,h,f,a,o);}
HRESULT Device3::QueryInterface(REFIID i,void**o){ if(i==I_Dev3){*o=this;return S_OK;} return d->QueryInterface(i,o);} HRESULT Device3::Commit(){return d->Commit();} HRESULT Device3::Stats(void*p){return d->Stats(p);} HRESULT Device3::CreateVisual(void**o){return d->CreateVisual(o);} HRESULT Device3::CreateFactory(IUnknown*u,void**o){return d->CreateFactory(u,o);} HRESULT Device3::CreateSurface(UINT w,UINT h,DXGI_FORMAT f,int a,void**o){return d->CreateSurface(w,h,f,a,o);} HRESULT Device3::CreateVirtualSurface(UINT w,UINT h,DXGI_FORMAT f,int a,void**o){return d->CreateSurface(w,h,f,a,o);}
HRESULT Query::Cur(UINT*o){*o=d->commits+1;return S_OK;} HRESULT Query::Done(UINT*o){*o=d->commits;return S_OK;}
#define EX extern "C" __declspec(dllexport) HRESULT WINAPI
static Device *D(IUnknown*u){ Device*d=0; if(u) u->QueryInterface(I_Mine,(void**)&d); return d; }

EX F_Create(IUnknown *dev,REFIID i,void**o){ patchall(); auto d=new Device; d->v1.d=d; d->v3.d=d; d->rd=devOf(dev); logf("dcomp device %p rd %p {%s}",d,d->rd,gs(i).c_str()); return d->QueryInterface(i,o); }
EX DCompPrivates_CreateColorContent(IUnknown*d,const float*c,void**o){ logf("color content"); auto x=new Color; *o=x; return S_OK; }
EX DCompPrivates_CreateCompositionBatchQuery(IUnknown*u,void**o){ auto q=new Query; q->d=D(u); logf("batch query dev %p",q->d); *o=q; return S_OK; }
EX DCompPrivates_CreateSharedVisualHandle(HANDLE*h){ LK; *h=CreateEventW(0,1,0,0); shared[*h]=new Target; logf("shared handle %p target %p",*h,shared[*h]); return S_OK; }
static Target *byHandle(HANDLE h){ LK; auto i=shared.find(h); if(i!=shared.end()) return i->second;
    static BOOL (WINAPI *cmp)(HANDLE,HANDLE); if(!cmp) cmp=(decltype(cmp))(void*)GetProcAddress(GetModuleHandleA("kernelbase"),"CompareObjectHandles");
    if(cmp) for(auto &e:shared) if(cmp(e.first,h)){ logf("handle %p is a copy of %p",h,e.first); return e.second; }
    logf("unknown shared handle %p",h); return 0; }
EX DCompPrivates_OpenSharedDCompositionObject(IUnknown*d,HANDLE h,REFIID i,void**o){ Target*t=byHandle(h); logf("open shared object %p -> %p {%s}",h,t,gs(i).c_str()); if(!t) return E_INVALIDARG; if(i==I_Vis||i==I_Vis2){ auto v=new Visual; v->shared=t; *o=v; return S_OK; } return t->QueryInterface(i,o); }
EX DCompPrivates_CreateSharedVisual(IUnknown*d,void**o){ auto v=new Visual; v->kind="shared"; v->shared=new Target; logf("create shared visual %p target %p",v,v->shared); *o=v; return S_OK; }
EX DCompPrivates_OpenAndAttachSharedTarget(void*a,void*b,void*c,void*e){ logf("open+attach shared target %p %p %p %p",a,b,c,e); return E_NOTIMPL; }
EX DCompPrivates_OpenSharedResourceHandle(void*a,void*b,void*c){ logf("open shared resource handle %p %p %p",a,b,c); Visual*v=Visual::of((IUnknown*)a); if(!v||!v->shared) return E_NOTIMPL; LK; HANDLE h=CreateEventW(0,1,0,0); shared[h]=v->shared; if(c)*(HANDLE*)c=h; else *(HANDLE*)b=h; return S_OK; }
EX DCompPrivates_ResizeDCompositionSurface(IUnknown*s,UINT w,UINT h){ Surface*x=0; if(FAILED(s->QueryInterface(I_Mine,(void**)&x))) return E_INVALIDARG; return x->Resize(w,h); }
EX DCompPrivates_SetCommitCompletionEvent(IUnknown*u,HANDLE h){ Device*d=D(u); HANDLE k; DuplicateHandle(GetCurrentProcess(),h,GetCurrentProcess(),&k,0,0,DUPLICATE_SAME_ACCESS); d->ev=k; return S_OK; }
EX DCompPrivates_SetVisualSize(IUnknown*u,float w,float h){ Visual*v=Visual::of(u); if(v){v->sw=w;v->sh=h;} return S_OK; }
EX DCompPrivates_SetVisualRelativeSize(IUnknown*u,float w,float h){ return S_OK; }
EX DCompPrivates_SetTransparentForInput(void*,BOOL){ return S_OK; }
EX DCompPrivates_SetInputSinkHandle(void*a,void*h){ logf("input sink %p %p",a,h); return S_OK; }
EX DCompPrivates_SetVisualInput(void*a,void*h){ logf("visual input %p %p",a,h); return S_OK; }
EX DCompPrivates_MarkBoundary(void*,BOOL){ return S_OK; }
EX DxPrivates_PartnerDeviceFromDevice(IUnknown*dev,void**o){ logf("partner device from %p",dev); return okobj("partnerdev",o); }
EX TextAnalysis_GetContentReadingDirection(void*,void*,UINT,UINT,int*dir,int*amb){ *dir=0; *amb=0; return S_OK; }
EX TextAnalysis_SetLocaleNameList(void*,const WCHAR*){ return S_OK; }
EX InputPrivates_InputSite_GetForInputSink(void*sink,void**o){ static void*site; if(!site) okobj("inputsite",&site); logf("inputsite for sink %p",sink); ((IUnknown*)site)->AddRef(); *o=site; return S_OK; }
EX InputPrivates_GetActivationConfiguration(void*,void**o){ return okobj("activationcfg",o); }
EX InputPrivates_IsShellManagedZBand(void*,BYTE*o){ *o=0; return S_OK; }
EX InputPrivates_IsShellManagedHwnd(HWND,BYTE*o){ *o=0; return S_OK; }
EX InputPrivates_EnableMouseInPointerForWindow(HWND,void*){ { static bool once; if(!once){ once=true; typedef BOOL(WINAPI*F)(BOOL); F f=(F)(void*)GetProcAddress(GetModuleHandleA("user32"),"EnableMouseInPointer"); logf("mouse in pointer %d",f?f(TRUE):-1); } } return S_OK; }
