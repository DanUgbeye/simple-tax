// Gregorian Windows.Globalization.Calendar and DateTimeFormatter (en-US, UTC)
#include "fake.h"
#include <inspectable.h>
typedef INT32 I; typedef long long T;
#define H HRESULT WINAPI
#define V virtual H
#define U(a,b,c,...) static const GUID a={b,c,__VA_ARGS__};
U(I_Cal,0xca30221d,0x86d9,0x40fb,{0xa2,0x6b,0xd4,0x4e,0xb7,0xcf,0x08,0xea}) U(I_CalF,0x83f58412,0xe56b,0x4c75,{0xa6,0x6e,0x0f,0x63,0xd5,0x77,0x58,0xa6}) U(I_CalF2,0xb44b378c,0xca7e,0x4590,{0x9e,0x72,0xea,0x2b,0xec,0x1a,0x51,0x15}) U(I_TZ,0xbb3c25e5,0x46cf,0x4317,{0xa3,0xf5,0x02,0x62,0x1a,0xd5,0x44,0x78})
U(I_Fmt,0x95eeca10,0x73e0,0x4e4b,{0xa1,0x83,0x3d,0x6a,0xd0,0xba,0x35,0xec}) U(I_Fmt2,0x27c91a86,0xbdaa,0x4fd0,{0x9e,0x36,0x67,0x1d,0x5a,0xa5,0xee,0x03}) U(I_FmtF,0xec8d8a53,0x1a2e,0x412d,{0x88,0x15,0x3b,0x74,0x5f,0xb1,0xa2,0xa0}) U(I_FmtS,0xbfcde7c0,0xdf4c,0x4a2e,{0x90,0x12,0xf4,0x7d,0xaf,0x3f,0x12,0x12})
U(I_AF,0x35,0,0,{0xc0,0,0,0,0,0,0,0x46}) U(I_Insp,0xaf86e2e0,0xb12d,0x4c6a,{0x9c,0x5a,0xd7,0xaa,0x65,0x10,0x1e,0x90}) U(I_Agile,0x94ea2b94,0xe9cc,0x49e0,{0xc0,0xff,0xee,0x64,0xca,0x8f,0x5b,0x90})
U(I_VV,0x2f13c006,0xa03a,0x5f69,{0xb0,0x90,0x75,0xa4,0x3e,0x33,0x42,0x3e}) U(I_Able,0xe2fcc7c1,0x3bfc,0x5a0b,{0xb2,0xb0,0x72,0xe7,0x69,0xd1,0xcb,0x7e}) U(I_Ator,0x8c304ebb,0x6615,0x50a4,{0x88,0x29,0x87,0x9e,0xcd,0x44,0x32,0x36})
typedef std::wstring S;
template<class F> F cb(const char *n){ return (F)(void*)GetProcAddress(GetModuleHandleW(L"combase.dll"),n); }
static HRESULT hs(const S&s,void **o){ static auto f=cb<HRESULT(WINAPI*)(const WCHAR*,UINT32,void**)>("WindowsCreateString"); return f(s.c_str(),s.size(),o); }
static S rd(void *h){ static auto f=cb<const WCHAR*(WINAPI*)(void*,UINT32*)>("WindowsGetStringRawBuffer"); return h?S(f(h,0)):S(); }
#define INSP(cls) LONG ref=1; V QueryInterface(REFIID i,void **o)override; virtual ULONG WINAPI AddRef()override{ return InterlockedIncrement(&ref);} virtual ULONG WINAPI Release()override{ ULONG r=InterlockedDecrement(&ref); if(!r) delete this; return r;} \
 V GetIids(ULONG*n,IID**i)override{*n=0;*i=0;return S_OK;} V GetRuntimeClassName(HSTRING*o)override{return hs(cls,(void**)o);} V GetTrustLevel(TrustLevel*t)override{*t=BaseTrust;return S_OK;}
static HRESULT qi(const char *who,IUnknown *self,bool ok,REFIID i,void **o){ if(ok||i==IID_IUnknown||i==I_Insp||i==I_Agile){ self->AddRef(); *o=self; return S_OK; } logf("%s: no {%s}",who,gs(i).c_str()); *o=0; return E_NOINTERFACE; }
struct Ator:IInspectable{ std::vector<S> v; UINT k=0; INSP(L"Iterator") V get_Current(void**o){ return k<v.size()?hs(v[k],o):0x8000000b; } V get_HasCurrent(BYTE*b){*b=k<v.size();return S_OK;} V MoveNext(BYTE*b){ if(k<v.size())k++; *b=k<v.size(); return S_OK;} V GetMany(UINT n,void**o,UINT*c){ UINT i=0; for(;i<n&&k<v.size();i++) hs(v[k++],o+i); *c=i; return S_OK;} };
H Ator::QueryInterface(REFIID i,void**o){ return qi("iterator",this,i==I_Ator,i,o); }
struct Vec; struct Able:IInspectable{ std::vector<S> v; INSP(L"Iterable") V First(void**o){ auto a=new Ator; a->v=v; *o=a; return S_OK; } }; H Able::QueryInterface(REFIID i,void**o){ return qi("iterable",this,i==I_Able,i,o); }
struct Vec:IInspectable{ std::vector<S> v; INSP(L"VectorView") V GetAt(UINT i,void**o){ return i<v.size()?hs(v[i],o):0x8000000b; } V get_Size(UINT*n){*n=v.size();return S_OK;} V IndexOf(void*h,UINT*i,BYTE*f){ S s=rd(h); *f=0;*i=0; for(UINT k=0;k<v.size();k++) if(v[k]==s){*i=k;*f=1;break;} return S_OK;} V GetMany(UINT s,UINT n,void**o,UINT*c){ UINT i=0; for(;i<n&&s+i<v.size();i++) hs(v[s+i],o+i); *c=i; return S_OK;} };
H Vec::QueryInterface(REFIID i,void**o){ if(i==I_Able){ auto a=new Able; a->v=v; *o=a; return S_OK; } return qi("vectorview",this,i==I_VV,i,o); }
static HRESULT vec(std::vector<S> v,void**o){ auto x=new Vec; x->v=v; *o=x; return S_OK; }
// dates
static const T SEC=10000000LL, DAY=86400*SEC;
static T civil(T y,int m,int d){ y-=m<=2; T e=(y>=0?y:y-399)/400; unsigned yo=y-e*400,doy=(153*(m+(m>2?-3:9))+2)/5+d-1,doe=yo*365+yo/4-yo/100+doy; return e*146097+doe-584694+0LL; } // days since 1601-01-01
static void fromDays(T z,int&y,int&m,int&d){ z+=584694; T e=(z>=0?z:z-146096)/146097; unsigned doe=z-e*146097,yo=(doe-doe/1460+doe/36524-doe/146096)/365,doy=doe-(365*yo+yo/4-yo/100),mp=(5*doy+2)/153; d=doy-(153*mp+2)/5+1; m=mp<10?mp+3:mp-9; y=yo+e*400+(m<=2); }
static T now(){ FILETIME f; GetSystemTimeAsFileTime(&f); return ((T)f.dwHighDateTime<<32)|f.dwLowDateTime; }
static int dim(int y,int m){ return m==2?28+(y%4==0&&(y%100||y%400==0)):30+((m+(m>7))&1); }
static const WCHAR *MO[]={L"January",L"February",L"March",L"April",L"May",L"June",L"July",L"August",L"September",L"October",L"November",L"December"},*WD[]={L"Sunday",L"Monday",L"Tuesday",L"Wednesday",L"Thursday",L"Friday",L"Saturday"};
struct D{ int y,m,d,w; T tod; void set(T t){ T z=t/DAY; tod=t%DAY; if(tod<0){tod+=DAY;z--;} fromDays(z,y,m,d); w=((z+1)%7+7)%7; } T get(){ return civil(y,m,d)*DAY+tod; } };
static S num(int v,int pad=1){ WCHAR b[16]; swprintf(b,16,L"%0*d",pad,v); return b; }
static S cut(const WCHAR*s,int n){ return n>0?S(s).substr(0,n):S(s); }
struct Cal:IInspectable{ D x; S sys=L"GregorianCalendar",clk=L"12HourClock"; std::vector<S> langs{L"en-US"}; Cal(){x.set(now());}
 void setm(int y,int m){ x.y=y;x.m=m; if(x.d>dim(y,m)) x.d=dim(y,m); x.set(x.get()); } int h(){return x.tod/(3600*SEC);} void add(T t){ x.set(x.get()+t); } bool h12(){return clk[0]=='1';}
 struct Tz:IInspectable{ Cal*c; INSP(L"Windows.Globalization.Calendar") V GetTimeZone(void**o){return hs(L"Etc/UTC",o);} V ChangeTimeZone(void*){return S_OK;} V TzFull(void**o){return hs(L"UTC",o);} V TzStr(I,void**o){return hs(L"UTC",o);} };
 INSP(L"Windows.Globalization.Calendar")
 V Clone(Cal**o){ auto c=new Cal; c->x=x;c->sys=sys;c->clk=clk;c->langs=langs; *o=c; return S_OK; } V SetToMin(){ x.set(0); return S_OK; } V SetToMax(){ x.set(civil(9999,12,31)*DAY+DAY-1); return S_OK; }
 V Languages(void**o){return vec(langs,o);} V gNum(void**o){return hs(L"Latn",o);} V pNum(void*){return S_OK;} V GetSys(void**o){return hs(sys,o);} V ChSys(void*s){sys=rd(s);return S_OK;} V GetClock(void**o){return hs(clk,o);} V ChClock(void*s){clk=rd(s);return S_OK;}
 V GetDT(T*o){*o=x.get();return S_OK;} V SetDT(T t){x.set(t);return S_OK;} V SetNow(){x.set(now());return S_OK;}
#define G(n,e) V n(I*o){ *o=(e); return S_OK; }
#define ST(n,e) V n(void**o){ return hs(e,o); }
#define SN(n,e) V n(I k,void**o){ return hs(e,o); }
 G(FirstEra,1) G(LastEra,1) G(NumEras,1) G(gEra,1) V pEra(I){return S_OK;} V AddEras(I){return S_OK;} ST(EraS,L"A.D.") SN(EraN,L"A.D.") G(FirstYear,1601) G(LastYear,9999) G(NumYears,8399) G(gYear,x.y) V pYear(I v){setm(v,x.m);return S_OK;} V AddYears(I n){setm(x.y+n,x.m);return S_OK;} ST(YearS,num(x.y)) SN(YearT,num(x.y%(k==2?100:10000),k)) SN(YearP,num(x.y,k))
 G(FirstMonth,1) G(LastMonth,12) G(NumMonths,12) G(gMonth,x.m) V pMonth(I v){ if(v<1||v>12) return E_INVALIDARG; setm(x.y,v);return S_OK;} V AddMonths(I n){ int t=x.y*12+x.m-1+n; setm(t/12,t%12+1); return S_OK; } ST(MonS,MO[x.m-1]) SN(MonN,cut(MO[x.m-1],k)) ST(MonSolo,MO[x.m-1]) SN(MonSoloN,cut(MO[x.m-1],k)) ST(MonNum,num(x.m)) SN(MonPad,num(x.m,k)) V AddWeeks(I n){add(n*7*DAY);return S_OK;}
 G(FirstDay,1) G(LastDay,dim(x.y,x.m)) G(NumDays,dim(x.y,x.m)) G(gDay,x.d) V pDay(I v){ if(v<1||v>dim(x.y,x.m)) return E_INVALIDARG; x.d=v; x.set(x.get()); return S_OK;} V AddDays(I n){add(n*DAY);return S_OK;} ST(DayS,num(x.d)) SN(DayP,num(x.d,k)) G(gDow,x.w) ST(DowS,WD[x.w]) SN(DowN,cut(WD[x.w],k)) ST(DowSolo,WD[x.w]) SN(DowSoloN,cut(WD[x.w],k))
 G(FirstPer,1) G(LastPer,h12()?2:1) G(NumPer,h12()?2:1) G(gPer,h12()&&h()>=12?2:1) V pPer(I v){ if(h12()){ if(v==2&&h()<12) x.tod+=DAY/2; if(v==1&&h()>=12) x.tod-=DAY/2; } return S_OK;} V AddPer(I n){add(n*(h12()?DAY/2:DAY));return S_OK;} ST(PerS,h()<12?L"AM":L"PM") SN(PerN,h()<12?L"AM":L"PM")
 int hr(){ return h12()?(h()%12?h()%12:12):h(); } G(FirstHour,h12()?12:0) G(LastHour,h12()?11:23) G(NumHours,h12()?12:24) G(gHour,hr()) V pHour(I v){ int t=h12()?(v%12+(h()>=12?12:0)):v; x.tod+=(t-h())*3600*SEC; return S_OK;} V AddHours(I n){add(n*3600*SEC);return S_OK;} ST(HourS,num(hr())) SN(HourP,num(hr(),k))
 int mi(){return x.tod/(60*SEC)%60;} int se(){return x.tod/SEC%60;} int ns(){return x.tod%SEC*100;}
 G(gMin,mi()) V pMin(I v){x.tod+=(v-mi())*60*SEC;return S_OK;} V AddMin(I n){add(n*60*SEC);return S_OK;} ST(MinS,num(mi())) SN(MinP,num(mi(),k)) G(gSec,se()) V pSec(I v){x.tod+=(v-se())*SEC;return S_OK;} V AddSec(I n){add(n*SEC);return S_OK;} ST(SecS,num(se())) SN(SecP,num(se(),k)) G(gNs,ns()) V pNs(I v){x.tod+=(v-ns())/100;return S_OK;} V AddNs(I n){add(n/100);return S_OK;} ST(NsS,num(ns())) SN(NsP,num(ns(),k))
 V Compare(Cal*c,I*o){ T a=x.get(),b; c->GetDT(&b); *o=a<b?-1:a>b; return S_OK; } V CompareDT(T b,I*o){ T a=x.get(); *o=a<b?-1:a>b; return S_OK; } V CopyTo(Cal*c){ return c->SetDT(x.get()); }
 G(FirstMin,0) G(LastMin,59) G(NumMin,60) G(FirstSec,0) G(LastSec,59) G(NumSec,60) ST(ResLang,L"en-US") V Dst(BYTE*b){*b=0;return S_OK;} };
H Cal::Tz::QueryInterface(REFIID i,void**o){ if(i==I_TZ||i==I_Agile) return qi("tz",this,true,i,o); return c->QueryInterface(i,o); }
H Cal::QueryInterface(REFIID i,void**o){ if(i==I_TZ){ auto t=new Tz; t->c=this; AddRef(); *o=t; return S_OK; } return qi("calendar",this,i==I_Cal,i,o); }
static std::vector<S> langs(void *it){ return {L"en-US"}; }
struct CalF2:IInspectable{ INSP(L"Windows.Globalization.Calendar") V Create(void*l,void*s,void*c,void*tz,Cal**o){ auto x=new Cal; if(s) x->sys=rd(s); if(c) x->clk=rd(c); *o=x; return S_OK; } }; H CalF2::QueryInterface(REFIID i,void**o){ return qi("calfactory2",this,i==I_CalF2,i,o); }
struct CalF1:IInspectable{ INSP(L"Windows.Globalization.Calendar") V CreateDef(void*l,Cal**o){ *o=new Cal; return S_OK; } V Create(void*l,void*s,void*c,Cal**o){ auto x=new Cal; if(s) x->sys=rd(s); if(c) x->clk=rd(c); *o=x; return S_OK; } }; H CalF1::QueryInterface(REFIID i,void**o){ return qi("calfactory1",this,i==I_CalF,i,o); }
struct CalF:IInspectable{ INSP(L"Windows.Globalization.Calendar") V ActivateInstance(void**o){ *o=new Cal; return S_OK; } }; H CalF::QueryInterface(REFIID i,void**o){ if(i==I_CalF){*o=new CalF1;return S_OK;} if(i==I_CalF2){*o=new CalF2;return S_OK;} return qi("calfactory",this,i==I_AF,i,o); }
// formatter
static S pattern(const S&t){ if(t.find(L'{')!=S::npos) return t; auto has=[&](const WCHAR*w){return t.find(w)!=S::npos;};
 if(has(L"shortdate")) return L"{month.integer}/{day.integer}/{year.full}"; if(has(L"longdate")) return L"{dayofweek.full}, {month.full} {day.integer}, {year.full}"; if(has(L"time")||has(L"hour")) return L"{hour.integer}:{minute.integer(2)} {period.abbreviated}";
 bool dw=has(L"dayofweek"); size_t p=t.find(L"day"); bool d=false; while(p!=S::npos){ if(t.compare(p,9,L"dayofweek")) d=true; p=t.find(L"day",p+3); } bool mab=has(L"month.abbreviated"),mnum=has(L"month.numeric"); S r;
 if(dw) r=has(L"dayofweek.abbreviated")?L"{dayofweek.abbreviated}":L"{dayofweek.full}"; if(has(L"month")){ if(r.size()) r+=L", "; r+=mnum?L"{month.integer}":mab?L"{month.abbreviated}":L"{month.full}"; } if(d){ if(r.size()) r+=L" "; r+=L"{day.integer}"; } if(has(L"year")){ if(r.size()) r+=d?L", ":L" "; r+=L"{year.full}"; } return r; }
static S fmt(const S&pt,T t){ D x; x.set(t); int h=x.tod/(3600*SEC),m=x.tod/(60*SEC)%60,s=x.tod/SEC%60; S r; for(size_t i=0;i<pt.size();i++){ if(pt[i]!=L'{'){ r+=pt[i]; continue; } size_t e=pt.find(L'}',i); if(e==S::npos) break; S k=pt.substr(i+1,e-i-1); i=e; int n=0; size_t q=k.find(L'('); if(q!=S::npos){ n=_wtoi(k.c_str()+q+1); k=k.substr(0,q); } int pad=n?n:1; bool ab=k.find(L"abbrev")!=S::npos;
  if(k.find(L"dayofweek")==0) r+=ab?cut(WD[x.w],n?n:3):S(WD[x.w]); else if(k.find(L"day")==0) r+=num(x.d,pad); else if(k.find(L"month")==0) r+=k.find(L"integer")!=S::npos?num(x.m,pad):ab?cut(MO[x.m-1],n?n:3):S(MO[x.m-1]); else if(k.find(L"year")==0) r+=ab?num(x.y%100,2):num(x.y); else if(k.find(L"hour")==0) r+=num(h%12?h%12:12,pad); else if(k.find(L"minute")==0) r+=num(m,pad); else if(k.find(L"second")==0) r+=num(s,pad); else if(k.find(L"period")==0) r+=h<12?L"AM":L"PM"; } return r; }
struct Fmt:IInspectable{ S t=L"shortdate"; struct F2:IInspectable{ Fmt*f; INSP(L"Windows.Globalization.DateTimeFormatting.DateTimeFormatter") V Format(T d,void*,void**o){return hs(fmt(pattern(f->t),d),o);} };
 INSP(L"Windows.Globalization.DateTimeFormatting.DateTimeFormatter") V Languages(void**o){return vec({L"en-US"},o);} ST(Geo,L"US") ST(CalS,L"GregorianCalendar") ST(Clock,L"12HourClock") ST(gNum,L"Latn") V pNum(void*){return S_OK;} V Patterns(void**o){return vec({pattern(t)},o);} ST(Template,t) V Format(T d,void**o){return hs(fmt(pattern(t),d),o);} G(iY,0) G(iM,0) G(iW,0) G(iD,0) G(iH,0) G(iN,0) G(iS,0) ST(RL,L"en-US") ST(RG,L"US") };
H Fmt::F2::QueryInterface(REFIID i,void**o){ if(i==I_Fmt2) return qi("fmt2",this,true,i,o); return f->QueryInterface(i,o); }
H Fmt::QueryInterface(REFIID i,void**o){ if(i==I_Fmt2){ auto f=new F2; f->f=this; AddRef(); *o=f; return S_OK; } return qi("formatter",this,i==I_Fmt,i,o); }
static HRESULT mkf(void*t,void**o){ auto f=new Fmt; f->t=rd(t); logf("formatter '%ls'",f->t.c_str()); *o=f; return S_OK; }
static HRESULT mkt(const WCHAR*t,void**o){ auto f=new Fmt; f->t=t; *o=f; return S_OK; }
struct FmtF1:IInspectable{ INSP(L"F") V C1(void*t,void**o){return mkf(t,o);} V C2(void*t,void*,void**o){return mkf(t,o);} V C3(void*t,void*,void*,void*,void*,void**o){return mkf(t,o);} V C4(I,I,I,I,void**o){return mkt(L"shortdate",o);} V C5(I,I,I,void**o){return mkt(L"shorttime",o);} V C6(I,I,I,I,I,I,I,void*,void**o){return mkt(L"shortdate",o);} V C7(I,I,I,I,I,I,I,void*,void*,void*,void*,void**o){return mkt(L"shortdate",o);} }; H FmtF1::QueryInterface(REFIID i,void**o){ return qi("fmtfactory",this,i==I_FmtF,i,o); }
struct FmtS:IInspectable{ INSP(L"F") V LD(void**o){return mkt(L"longdate",o);} V LT(void**o){return mkt(L"longtime",o);} V SD(void**o){return mkt(L"shortdate",o);} V ST_(void**o){return mkt(L"shorttime",o);} }; H FmtS::QueryInterface(REFIID i,void**o){ return qi("fmtstatics",this,i==I_FmtS,i,o); }
struct FmtF:IInspectable{ INSP(L"F") V ActivateInstance(void**o){*o=0;return E_NOTIMPL;} }; H FmtF::QueryInterface(REFIID i,void**o){ if(i==I_FmtF){*o=new FmtF1;return S_OK;} if(i==I_FmtS){*o=new FmtS;return S_OK;} return qi("fmtF",this,i==I_AF,i,o); }
IUnknown *calFactory(const char *n){ if(strstr(n,"Globalization.Calendar")) return new CalF; if(strstr(n,"DateTimeFormatter")) return new FmtF; return 0; }
