import { useState } from 'react';
import { Search, Bell, ShoppingCart, Home, Store, Plus, MessageCircle, UserRound, Heart, MessageSquare, Share2, Gift, ArrowRight, ArrowLeft, ChevronLeft, ChevronRight, Settings, ShieldCheck, Globe2, Moon, Sun, Wallet, Package, FileText, Users, Phone, Video, Send, MoreHorizontal, Star, ShoppingBag, Camera, Mic, Check, X } from 'lucide-react';
import './styles.css';

const logo = '/afrodar-logo.webp';
const products = [
 {name:'حذاء رياضي',price:'$45.00',rating:'4.7',emoji:'👟'},
 {name:'سماعات بلوتوث',price:'$79.00',rating:'4.8',emoji:'🎧'},
 {name:'ساعة ذكية',price:'$55.00',rating:'4.6',emoji:'⌚'},
 {name:'حقيبة أنيقة',price:'$38.00',rating:'4.9',emoji:'👜'}
];
const chats = [
 {name:'أحمد محمد',msg:'تمام، شكراً ليك ❤️',time:'10:24',unread:'2',avatar:'أ'},
 {name:'متجر النخبة',msg:'متوفر الآن',time:'09:50',avatar:'✦'},
 {name:'سارة علي',msg:'ممكن السعر؟',time:'08:36',avatar:'س'},
 {name:'محمد ود الحلة',msg:'👍 شكراً',time:'أمس',avatar:'م'},
 {name:'فاطمة عثمان',msg:'إن شاء الله',time:'أمس',avatar:'ف'}
];
const nav=[['home','الرئيسية',Home],['store','المتجر',Store],['create','نشر',Plus],['messages','الرسائل',MessageCircle],['profile','حسابي',UserRound]];
function Logo({small=false}){return <div className={'brand-lockup '+(small?'small':'')}><img src={logo} alt="Afrodar"/><b>Afrodar</b></div>}
function Top({title,back=false,right}){return <header className="screen-top">{back?<button className="plain" onClick={()=>history.back()}><ArrowRight/></button>:<button className="plain"><Search/></button>}<b>{title}</b>{right||<button className="plain"><Bell/></button>}</header>}
function ProductGrid(){return <div className="product-grid">{products.map((p,i)=><article className="product-card" key={p.name}><div className={'product-art art-'+i}>{p.emoji}</div><b>{p.name}</b><div className="price">{p.price}</div><small>⭐ {p.rating}</small></article>)}</div>}
export default function App(){
 const [tab,setTab]=useState('home'),[lang,setLang]=useState('ar'),[theme,setTheme]=useState('light'),[filter,setFilter]=useState('الكل'),[liked,setLiked]=useState(false),[query,setQuery]=useState(''),[notice,setNotice]=useState('');
 const rtl=lang==='ar';
 const title={home:'الرئيسية',store:'المتجر',messages:'الدردشات',profile:'حسابي',contacts:'جهات الاتصال',wallet:'المحفظة',orders:'طلباتي',settings:'الإعدادات',merchant:'لوحة المتجر',call:'مكالمة صوتية',video:'مكالمة فيديو',create:'نشر محتوى'}[tab]||'Afrodar';
 return <main className={theme==='dark'?'phone-app dark':'phone-app'} dir={rtl?'rtl':'ltr'}>
  <div className="status"><span>9:41</span><span>●●●  ▰</span></div>
  {tab==='home'&&<>
   <header className="feed-header"><button className="plain"><Search/></button><Logo/><button className="plain" onClick={()=>setNotice('لا توجد إشعارات جديدة')}><Bell/><i className="red-dot"/></button></header>
   <div className="feed-tabs"><button>الأصدقاء</button><button>المتابعون</button><button className="active">لك</button></div>
   <section className="reel">
    <div className="reel-photo"><div className="live-tag">● LIVE</div><div className="creator-tag"><span className="avatar">ن</span><b>أناقـة سودانية</b><small>#Afrodar</small></div>
     <div className="reel-actions"><button onClick={()=>setLiked(!liked)}><Heart fill={liked?'#e11d48':'none'} color={liked?'#e11d48':'white'}/><small>{liked?'12.6K':'12.5K'}</small></button><button><MessageCircle/><small>842</small></button><button><Share2/><small>1.2K</small></button><button><Gift/><small>هدية</small></button></div>
    </div>
    <div className="linked-product"><div className="mini-product">👗</div><div><b>فستان سهرة عصري</b><strong>$29.99</strong></div><button onClick={()=>setTab('store')}>شراء الآن</button></div>
   </section>
  </>}
  {tab==='store'&&<><Top title="المتجر" right={<button className="plain"><ShoppingCart/></button>}/><div className="searchbox"><Search/><input placeholder="ابحث عن منتج..." value={query} onChange={e=>setQuery(e.target.value)}/></div><div className="promo"><div>عروض مميزة<br/><b>خصومات حتى 60%</b></div><span>🛒🎁</span></div><div className="categories">{['👕|ملابس','📱|إلكترونيات','👜|منزل ومطبخ','👗|جمال وعناية'].map(x=><button key={x}>{x.split('|')[0]}<small>{x.split('|')[1]}</small></button>)}</div><h3 className="section-title">🔥 الأكثر مبيعاً</h3><ProductGrid/></>}
  {tab==='messages'&&<><Top title="الدردشات" right={<button className="plain"><Plus/></button>}/><div className="searchbox"><Search/><input placeholder="ابحث في المحادثات..." value={query} onChange={e=>setQuery(e.target.value)}/></div><div className="chips">{['الكل','أصدقاء','متاجر'].map(x=><button className={filter===x?'selected':''} onClick={()=>setFilter(x)} key={x}>{x}</button>)}</div><div className="chat-list">{chats.filter(c=>c.name.includes(query)).map(c=><button className="chat-row" key={c.name}><span className="avatar">{c.avatar}</span><span className="chat-copy"><b>{c.name}</b><small>{c.msg}</small></span><span className="chat-time">{c.time}{c.unread&&<i>{c.unread}</i>}</span></button>)}</div></>}
  {tab==='profile'&&<><Top title="حسابي" right={<button className="plain" onClick={()=>setTab('settings')}><Settings/></button>}/><section className="profile-head"><div className="profile-avatar">م</div><b>محمد أحمد <ShieldCheck size={16} fill="#1675d1" color="white"/></b><small>@mohammed.omer</small><div className="stats"><span><b>567</b><small>منشور</small></span><span><b>2.5M</b><small>إعجاب</small></span><span><b>125K</b><small>متابعين</small></span></div><button className="edit-btn">تعديل الملف الشخصي <FileText size={15}/></button></section><div className="chips profile-chips"><button className="selected">المنشورات</button><button>المنتجات</button><button onClick={()=>setTab('orders')}>الطلبات</button></div><ProductGrid/><div className="quick-links"><button onClick={()=>setTab('contacts')}><Users/>جهات الاتصال</button><button onClick={()=>setTab('wallet')}><Wallet/>المحفظة</button><button onClick={()=>setTab('merchant')}><Store/>إدارة المتجر</button></div></>}
  {tab==='contacts'&&<><Top title="جهات الاتصال"/><div className="searchbox"><Search/><input placeholder="ابحث عن جهة اتصال..."/></div><div className="sync-card"><Users/><b>زامن جهات اتصال هاتفك</b><small>للعثور على أصدقائك في أفرو دار</small><button onClick={()=>setNotice('ميزة مزامنة جهات الاتصال ستتوفر بعد ربط صلاحيات الهاتف')}>مزامنة الآن</button></div><h3 className="section-title">أصدقاؤك (24)</h3><div className="friend-row">{['س','أ','م','ف'].map((x,i)=><div key={i}><span className="avatar">{x}</span><small>{['سارة علي','أحمد محمد','مودة أحمد','فاطمة'][i]}</small></div>)}</div><h3 className="section-title">طلبات الصداقة (3)</h3><div className="request-row"><span className="avatar">ع</span><b>علي إبراهيم</b><button className="accept">قبول</button><button className="reject">رفض</button></div></>}
  {tab==='merchant'&&<><Top title="لوحة المتجر"/><div className="merchant-card"><Logo/><b>متجر أفرو دار</b><small>متجر موثق</small><div className="stats"><span><b>245</b><small>المنتجات</small></span><span><b>1.2K</b><small>المتابعون</small></span><span><b>$2,450</b><small>المبيعات</small></span></div></div><div className="quick-links"><button><Package/>المنتجات</button><button onClick={()=>setTab('orders')}><FileText/>الطلبات</button><button><Star/>التقييمات</button><button><Wallet/>الأرباح</button></div><h3 className="section-title">الطلبات الأخيرة</h3><div className="order-line">طلب #AF12345 <span>قيد الشحن</span></div><div className="order-line">طلب #AF12344 <span>تم التسليم</span></div></>}
  {tab==='wallet'&&<><Top title="المحفظة"/><div className="wallet-card"><small>الرصيد الحالي</small><b>$245.75</b><span>+</span></div><div className="quick-links"><button>⊕<small>سحب</small></button><button>⇄<small>تحويل</small></button><button>↗<small>المعاملات</small></button></div><h3 className="section-title">آخر العمليات</h3><div className="order-line">مبيعات متجري <span>+$89.99</span></div></>}
  {tab==='orders'&&<><Top title="طلباتي"/><div className="chips">{['الكل','قيد التنفيذ','تم التسليم'].map(x=><button className={filter===x?'selected':''} onClick={()=>setFilter(x)} key={x}>{x}</button>)}</div>{['#AF12345','#AF12344'].map((x,i)=><div className="order-card" key={x}><div className="mini-product">{i?'🎧':'👟'}</div><div><b>{x}</b><small>{i?'تم التسليم':'قيد الشحن'} · 2026/12/05</small></div><button>التفاصيل</button></div>)}</>}
  {tab==='settings'&&<><Top title="الإعدادات"/><div className="settings-list"><button onClick={()=>setLang(rtl?'en':'ar')}><Globe2/>اللغة Language <span>{rtl?'العربية':'English'}</span><ChevronLeft/></button><button onClick={()=>setTheme(theme==='dark'?'light':'dark')}>{theme==='dark'?<Sun/>:<Moon/>}الوضع الليلي <span>{theme==='dark'?'مفعل':'متوقف'}</span><ChevronLeft/></button><button><ShieldCheck/>الخصوصية والأمان<ChevronLeft/></button><button><Bell/>الإشعارات<ChevronLeft/></button><button><Users/>جهات الاتصال<ChevronLeft/></button><button><MessageCircle/>مساعدة ودعم<ChevronLeft/></button><button><FileText/>حول التطبيق<ChevronLeft/></button></div></>}
  {tab==='create'&&<><Top title="نشر محتوى"/><div className="create-box"><Camera size={38}/><b>شارك لحظتك مع مجتمع أفرو دار</b><button onClick={()=>setNotice('رفع الوسائط يحتاج ربط خدمة التخزين')}>اختيار صورة أو فيديو</button></div></>}
  <nav className="bottom-nav">{nav.map(([id,label,Icon])=><button className={tab===id?'on':''} onClick={()=>setTab(id)} key={id}><Icon/><small>{label}</small>{id==='messages'&&<i>12</i>}</button>)}</nav>
  {notice&&<div className="toast" onClick={()=>setNotice('')}>{notice}<button><X size={15}/></button></div>}
 </main>
}