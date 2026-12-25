// The private Direct2D factory interface {6f72c0a2-...} used by the Windows App SDK renderer, on top of public D2D.
#include "fake.h"
#include <d2d1_1.h>
#include <d3d11_1.h>
static ID2D1Factory1 *g_factory;
static const char *whence(void *r){ static thread_local char b[128]; HMODULE m=0; char f[MAX_PATH]="?"; GetModuleHandleExA(6,(LPCSTR)r,&m); if(m) GetModuleFileNameA(m,f,MAX_PATH); char *q=strrchr(f,'\\'); sprintf(b,"%s+%llx",q?q+1:f,(unsigned long long)((char*)r-(char*)m)); return b; }
#define RA whence(__builtin_return_address(0))
struct FactoryPriv {
    ID2D1Factory1 *f; LONG ref=1;
    virtual HRESULT WINAPI QueryInterface(REFIID i, void **o){ if(gs(i)=="6f72c0a2-6db7-46e9-9b62-b58a23f4928b"||i==IID_IUnknown){ref++;*o=this;return S_OK;} return f->QueryInterface(i,o); }
    virtual ULONG WINAPI AddRef(){ return ++ref; }
    virtual ULONG WINAPI Release(){ return --ref; }
    // 3: path geometry from serialised data
    virtual HRESULT WINAPI PathFromData(const BYTE *data, UINT size, ID2D1Geometry **out){
        logf("PathFromData size %u",size); for(UINT i=0;i<size&&i<160;i+=16) logf("  %08x %08x %08x %08x",*(UINT*)(data+i),*(UINT*)(data+i+4),*(UINT*)(data+i+8),*(UINT*)(data+i+12));
        ID2D1PathGeometry *p; HRESULT hr=f->CreatePathGeometry(&p); if(FAILED(hr)) return hr;
        ID2D1GeometrySink *s; p->Open(&s); s->Close(); s->Release(); *out=p; return S_OK; }
    // 4: combine two geometries
    virtual HRESULT WINAPI Combine(UINT mode, ID2D1Geometry *a, const D2D1_MATRIX_3X2_F *ma, ID2D1Geometry *b, const D2D1_MATRIX_3X2_F *mb, FLOAT tol, ID2D1Geometry **out){
        ID2D1PathGeometry *p; HRESULT hr=f->CreatePathGeometry(&p); if(FAILED(hr)) return hr;
        ID2D1Geometry *ta=a; if(ma) f->CreateTransformedGeometry(a,ma,(ID2D1TransformedGeometry**)&ta); else a->AddRef();
        ID2D1GeometrySink *s; p->Open(&s); hr=ta->CombineWithGeometry(b,(D2D1_COMBINE_MODE)mode,mb,tol,s); s->Close(); s->Release();
        static int n; if(n++<20) logf("Combine mode %u hr %x",mode,hr);
        if(FAILED(hr)){ p->Release(); *out=ta; return S_OK; }
        ta->Release(); *out=p; return S_OK; }
    // 5: paint a gradient ramp into a row of BGRA pixels
    virtual HRESULT WINAPI GradientRamp(const D2D1_GRADIENT_STOP *st, UINT n, UINT, UINT, UINT, UINT interp, UINT, UINT, UINT fmt, BYTE *buf, UINT size){
        UINT w=size/4; for(UINT x=0;x<w;x++){ float t=(x+.5f)/w; D2D1_COLOR_F c=st[0].color; if(t>=st[n-1].position) c=st[n-1].color; else for(UINT k=1;k<n;k++) if(t<st[k].position){ const D2D1_GRADIENT_STOP &p=st[k-1],&q=st[k]; if(t<p.position) break; float f=(t-p.position)/(q.position-p.position), pa=interp?p.color.a:1, qa=interp?q.color.a:1;
                float a=p.color.a+(q.color.a-p.color.a)*f, d=interp?(a>0?a:1):1; c.a=a; c.r=(p.color.r*pa+(q.color.r*qa-p.color.r*pa)*f)/d; c.g=(p.color.g*pa+(q.color.g*qa-p.color.g*pa)*f)/d; c.b=(p.color.b*pa+(q.color.b*qa-p.color.b*pa)*f)/d; break; }
            auto u=[](float f){ return (BYTE)(f<=0?0:f>=1?255:f*255+.5f); }; buf[4*x]=u(c.b*c.a); buf[4*x+1]=u(c.g*c.a); buf[4*x+2]=u(c.r*c.a); buf[4*x+3]=u(c.a); }
        static int k; if(k++<4) logf("gradient %u stops fmt %u size %u",n,fmt,size); return S_OK; }
    virtual void WINAPI s6(UINT v){ logf("d2dfactory slot6(%u)",v); }
#define SL(n) virtual HRESULT WINAPI s##n(void*a,void*b,void*c,void*d){ logf("d2dfactory slot" #n " %p %p %p %p from %s",a,b,c,d,RA); return E_NOTIMPL; }
    SL(7) SL(8) SL(9) SL(10) SL(11) SL(12) SL(13) SL(14)
    virtual HRESULT WINAPI CreateDevicePriv(UINT flags, void *dev, ID2D1Device **out){
        IUnknown *u=(IUnknown*)dev; IDXGIDevice *dx=0; HRESULT hr=u->QueryInterface(__uuidof(IDXGIDevice),(void**)&dx); if(FAILED(hr)){ logf("CreateDevice: not a dxgi device %x",hr); return hr; }
        hr=f->CreateDevice(dx,out); dx->Release(); logf("d2d CreateDevice flags %u -> %x",flags,hr); return hr; }
    SL(16) SL(17) SL(18) SL(19) SL(20) SL(21) SL(22) SL(23)
};
struct ContextPriv {
    ID2D1DeviceContext *c; LONG ref=1;
    virtual HRESULT WINAPI QueryInterface(REFIID i, void **o){ if(gs(i)=="2ea67ed7-d42e-4c07-9dd5-a91ea23e01d2"){ref++;*o=this;return S_OK;} return c->QueryInterface(i,o); }
    virtual ULONG WINAPI AddRef(){ return ++ref; }
    virtual ULONG WINAPI Release(){ return --ref; }
#define CL(n) virtual HRESULT WINAPI s##n(void*a,void*b,void*d,void*e){ logf("d2dcontext slot" #n " %p %p %p %p from %s",a,b,d,e,RA); return E_NOTIMPL; }
    CL(3) CL(4) CL(5) CL(6)
    // 7: begin drawing on a target; 8: end; 10: replace the clip rectangle (none when null)
    bool begun=false, clipped=false; D2D1_RECT_F clip={}; ID3D11RenderTargetView *rtv=0; ID3D11DeviceContext *im=0; UINT tw=0,th=0;
    void bindTarget(IUnknown *t){ if(rtv){ rtv->Release(); rtv=0; } ID2D1Bitmap1 *b=0; if(!t||FAILED(t->QueryInterface(__uuidof(ID2D1Bitmap1),(void**)&b))) return; IDXGISurface *sf=0; b->GetSurface(&sf); b->Release(); if(!sf) return;
        ID3D11Texture2D *tx=0; sf->QueryInterface(__uuidof(ID3D11Texture2D),(void**)&tx); sf->Release(); if(!tx){ logf("target has no texture"); return; }
        D3D11_TEXTURE2D_DESC d; tx->GetDesc(&d); tw=d.Width; th=d.Height; ID3D11Device *dev; tx->GetDevice(&dev); if(!im) dev->GetImmediateContext(&im); HRESULT hr=dev->CreateRenderTargetView(tx,0,&rtv); static int n; if(n++<6||FAILED(hr)) logf("engine target %ux%u fmt %u -> %x",tw,th,d.Format,hr); dev->Release(); tx->Release(); }
    void apply(){ if(!rtv) return; im->OMSetRenderTargets(1,&rtv,0); D3D11_VIEWPORT vp={0,0,(float)tw,(float)th,0,1}; im->RSSetViewports(1,&vp);
        D3D11_RECT r={0,0,(LONG)tw,(LONG)th}; if(clipped){ r.left=(LONG)(clip.left+.5f); r.top=(LONG)(clip.top+.5f); r.right=(LONG)(clip.right+.5f); r.bottom=(LONG)(clip.bottom+.5f); } im->RSSetScissorRects(1,&r); }
    void setClip(const D2D1_RECT_F *r, UINT aa){ if(clipped) c->PopAxisAlignedClip(); clipped=r!=0; if(r){ clip=*r; D2D1_MATRIX_3X2_F m,id={{{1,0,0,1,0,0}}}; c->GetTransform(&m); c->SetTransform(id); c->PushAxisAlignedClip(r,(D2D1_ANTIALIAS_MODE)aa); c->SetTransform(m); } }
    virtual HRESULT WINAPI Begin(IUnknown *t, void *x){ static void (WINAPI *syn)(); if(!syn) syn=(decltype(syn))(void*)GetProcAddress(GetModuleHandleA("d3d11"),"wine_share_sync_all"); if(syn) syn(); ID2D1Image *im=0; if(t) t->QueryInterface(__uuidof(ID2D1Image),(void**)&im); static int n; if(n++<8) logf("d2d begin target %p image %p extra %p",t,im,x); c->SetTarget(im); bindTarget(im); if(im) im->Release(); if(!begun){ c->BeginDraw(); begun=true; } return S_OK; }
    virtual HRESULT WINAPI End(void*a,void*b,void*d,void*e){ logf("d2d end from %s",RA); setClip(0,0); begun=false; return c->EndDraw(0,0); }
    // 9: restrict drawing on a bitmap to a rectangle
    virtual void WINAPI SetBitmapClip(ID2D1Bitmap *b, const RECT *r){
        static void (WINAPI *p)(ID2D1Bitmap*,const RECT*); if(!p) p=(decltype(p))(void*)GetProcAddress(GetModuleHandleA("d2d1"),"wine_d2d_set_bitmap_clip");
        static int n; if(n++<30&&r) logf("clip bitmap %p to %ld,%ld-%ld,%ld",b,r->left,r->top,r->right,r->bottom); p(b,r); }
    virtual void WINAPI Clip(const D2D1_RECT_F *r, UINT aa){ static int n; if(r&&n++<12) logf("d2d clip %g,%g-%g,%g aa %u",r->left,r->top,r->right,r->bottom,aa); setClip(r,aa); }
    CL(11)
    // 12: second view of a bitmap with different properties
    virtual HRESULT WINAPI ShareBitmap(ID2D1Bitmap *src, const D2D1_BITMAP_PROPERTIES1 *p, ID2D1Bitmap1 **out){
        ID2D1Bitmap1 *b1; IDXGISurface *s; HRESULT hr=src->QueryInterface(__uuidof(ID2D1Bitmap1),(void**)&b1); if(FAILED(hr)) return hr;
        hr=b1->GetSurface(&s); b1->Release(); if(SUCCEEDED(hr)){ hr=c->CreateBitmapFromDxgiSurface(s,p,out); s->Release(); }
        logf("ShareBitmap fmt %u alpha %u opt %x -> %x",p->pixelFormat.format,p->pixelFormat.alphaMode,p->bitmapOptions,hr); return hr; }
    CL(13) CL(14)
    // 15: run a batch of the engine's own Direct3D drawing, in order with Direct2D's
    virtual HRESULT WINAPI Batch(void *b){ apply(); HRESULT hr=((HRESULT (WINAPI*)(void*))(*(void***)b)[3])(b); static int n; if(n++<6||FAILED(hr)) logf("batch %p -> %x",b,hr); return S_OK; }
    CL(16) CL(17) CL(18) CL(19) CL(20) CL(21) CL(22) CL(23) CL(24) CL(25) CL(26) CL(27) CL(28) CL(29) CL(30)
};
extern "C" __declspec(dllexport) HRESULT WINAPI F_D2DPrivate(IUnknown *inner, REFIID iid, void **out){
    std::string g=gs(iid);
    if(g=="6f72c0a2-6db7-46e9-9b62-b58a23f4928b"){ auto *p=new FactoryPriv; p->f=(ID2D1Factory1*)inner; inner->AddRef(); *out=p; return S_OK; }
    if(g=="46fdbfea-53f8-440c-b9e2-81dfec612a72"){ *out=make("d2d.device.priv",iid); return S_OK; }
    if(g=="2ea67ed7-d42e-4c07-9dd5-a91ea23e01d2"){ auto *p=new ContextPriv; inner->QueryInterface(__uuidof(ID2D1DeviceContext),(void**)&p->c); *out=p; return S_OK; }
    static std::map<std::string,int> seen; if(!seen[g]++) logf("d2d unknown interface {%s}",g.c_str());
    return E_NOINTERFACE;
}
