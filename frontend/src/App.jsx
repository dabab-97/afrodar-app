import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Globe2, Moon, Sun, Store, Play, ShoppingBag, Users, ShieldCheck, Sparkles, Mail, Phone, CheckCircle2, LoaderCircle } from 'lucide-react';
import { isSupabaseConfigured, supabase } from './lib/supabase';

const copy = {
  ar: {
    eyebrow: 'مساحتك الرقمية تبدأ هنا', headline: 'كل عالمك،', highlight: 'في مكان واحد.',
    intro: 'تواصل، اكتشف، وتسوّق من مجتمع يجمع الناس والأفكار والفرص.',
    login: 'ابدأ رحلتك', loginHint: 'ادخل ببريدك الإلكتروني أو رقم هاتفك وسنرسل ليك رمز تحقق.',
    identifier: 'البريد الإلكتروني أو رقم الهاتف', send: 'إرسال رمز التحقق', otp: 'رمز التحقق',
    verify: 'تأكيد الدخول', resend: 'إرسال الرمز مرة تانية', change: 'تغيير البيانات',
    email: 'البريد الإلكتروني', phone: 'رقم الهاتف', secure: 'حسابك وبياناتك محمية',
    feature1: 'الدردشات', feature1d: 'تواصل ومحادثاتك',
    feature2: 'المتجر', feature2d: 'اكتشف المنتجات والمتاجر',
    feature3: 'الريلز', feature3d: 'فيديوهات ومحتوى قصير',
    feature4: 'الفواتير', feature4d: 'تابع معاملاتك وفواتيرك',
    feature5: 'الضبط', feature5d: 'إعدادات الحساب والخصوصية',
    footer: 'منصة واحدة. فرص بلا حدود.', setup: 'الربط بقاعدة البيانات لم يكتمل بعد.',
    setupHint: 'أضف بيانات Supabase في ملف .env لتفعيل تسجيل الدخول.',
    phoneSetup: 'تسجيل الهاتف يحتاج تفعيل مزود SMS في إعدادات Supabase.',
    sent: 'تم إرسال رمز التحقق. راجع بريدك أو رسائلك.',
    ready: 'تم التحقق بنجاح. الأساس جاهز، وملف الحساب سيُستكمل في المرحلة التالية.',
    error: 'حصلت مشكلة. راجع البيانات وحاول مرة تانية.',
    theme: 'المظهر', language: 'English'
  },
  en: {
    eyebrow: 'Your digital space starts here', headline: 'Your whole world,', highlight: 'in one place.',
    intro: 'Connect, discover, and shop in a community built around people, ideas, and opportunity.',
    login: 'Start your journey', loginHint: 'Enter your email or phone number and we’ll send you a verification code.',
    identifier: 'Email address or phone number', send: 'Send verification code', otp: 'Verification code',
    verify: 'Verify and sign in', resend: 'Send code again', change: 'Change details',
    email: 'Email address', phone: 'Phone number', secure: 'Your account and data stay protected',
    feature1: 'Chats', feature1d: 'Your conversations in one place',
    feature2: 'Store', feature2d: 'Explore products and shops',
    feature3: 'Reels', feature3d: 'Short videos and discovery',
    feature4: 'Invoices', feature4d: 'Keep track of your transactions',
    feature5: 'Settings', feature5d: 'Account, privacy and preferences',
    footer: 'One platform. Limitless possibilities.', setup: 'Database connection is not configured yet.',
    setupHint: 'Add your Supabase values to .env to enable sign-in.',
    phoneSetup: 'Phone sign-in requires an SMS provider enabled in Supabase.',
    sent: 'Verification code sent. Check your inbox or messages.',
    ready: 'Verification successful. The foundation is ready; profile setup comes next.',
    error: 'Something went wrong. Check your details and try again.',
    theme: 'Appearance', language: 'العربية'
  }
};

export default function App() {
  const [lang, setLang] = useState(() => localStorage.getItem('afrodar-language') || 'ar');
  const [theme, setTheme] = useState(() => localStorage.getItem('afrodar-theme') || 'system');
  const [identifier, setIdentifier] = useState('');
  const [token, setToken] = useState('');
  const [step, setStep] = useState('start');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [sessionEmail, setSessionEmail] = useState('');
  const t = copy[lang];
  const rtl = lang === 'ar';
  const isPhone = useMemo(() => /^\+?[\d\s()-]{7,}$/.test(identifier.trim()), [identifier]);

  useEffect(() => {
    localStorage.setItem('afrodar-language', lang);
    document.documentElement.lang = lang;
    document.documentElement.dir = rtl ? 'rtl' : 'ltr';
  }, [lang, rtl]);

  useEffect(() => {
    localStorage.setItem('afrodar-theme', theme);
    const systemDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
    document.documentElement.dataset.theme = theme === 'system' ? (systemDark ? 'dark' : 'light') : theme;
  }, [theme]);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSessionEmail(data.session?.user?.email || data.session?.user?.phone || ''));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => setSessionEmail(session?.user?.email || session?.user?.phone || ''));
    return () => listener.subscription.unsubscribe();
  }, []);

  async function sendCode(event) {
    event.preventDefault();
    setNotice('');
    if (!isSupabaseConfigured) { setNotice(t.setup); return; }
    if (isPhone && !/^\+[1-9]\d{7,14}$/.test(identifier.replace(/[\s()-]/g, ''))) {
      setNotice(lang === 'ar' ? 'اكتب رقم الهاتف بالصيغة الدولية، مثال +249xxxxxxxxx.' : 'Enter the phone in international format, e.g. +249xxxxxxxxx.');
      return;
    }
    setBusy(true);
    try {
      const payload = isPhone
        ? { phone: identifier.replace(/[\s()-]/g, ''), options: { shouldCreateUser: true } }
        : { email: identifier.trim(), options: { shouldCreateUser: true } };
      const { error } = await supabase.auth.signInWithOtp(payload);
      if (error) throw error;
      setStep('verify');
      setNotice(t.sent);
    } catch (error) {
      setNotice(isPhone ? t.phoneSetup + ' ' + error.message : error.message || t.error);
    } finally { setBusy(false); }
  }

  async function verifyCode(event) {
    event.preventDefault();
    setBusy(true); setNotice('');
    try {
      const payload = isPhone
        ? { phone: identifier.replace(/[\s()-]/g, ''), token: token.trim(), type: 'sms' }
        : { email: identifier.trim(), token: token.trim(), type: 'email' };
      const { error } = await supabase.auth.verifyOtp(payload);
      if (error) throw error;
      setNotice(t.ready);
    } catch (error) { setNotice(error.message || t.error); }
    finally { setBusy(false); }
  }

  async function signOut() {
    await supabase?.auth.signOut();
    setSessionEmail('');
    setStep('start');
    setNotice('');
  }

  return <main className="app-shell">
    <header className="topbar">
      <a className="brand" href="#home" aria-label="Afrodar home"><span className="brand-mark">A</span><span>afrodar<span className="brand-dot">.</span></span></a>
      <div className="top-actions">
        <button className="icon-btn" onClick={() => setTheme(theme === 'dark' ? 'light' : theme === 'light' ? 'system' : 'dark')} aria-label={t.theme}>{theme === 'dark' ? <Sun size={18}/> : <Moon size={18}/>}</button>
        <button className="language-btn" onClick={() => setLang(rtl ? 'en' : 'ar')}><Globe2 size={16}/>{t.language}</button>
      </div>
    </header>

    <section className="hero-grid" id="home">
      <div className="hero-copy">
        <div className="eyebrow"><span className="eyebrow-line"/>{t.eyebrow}</div>
        <h1>{t.headline}<br/><em>{t.highlight}</em></h1>
        <p className="hero-intro">{t.intro}</p>
        <div className="feature-stack">
          <div className="feature"><span className="feature-icon"><Users size={19}/></span><span><b>{t.feature1}</b><small>{t.feature1d}</small></span></div>
          <div className="feature"><span className="feature-icon"><ShoppingBag size={19}/></span><span><b>{t.feature2}</b><small>{t.feature2d}</small></span></div>
          <div className="feature"><span className="feature-icon"><Play size={19}/></span><span><b>{t.feature3}</b><small>{t.feature3d}</small></span></div>
          <div className="feature"><span className="feature-icon"><ShoppingBag size={19}/></span><span><b>{t.feature4}</b><small>{t.feature4d}</small></span></div>
          <div className="feature"><span className="feature-icon"><ShieldCheck size={19}/></span><span><b>{t.feature5}</b><small>{t.feature5d}</small></span></div>
        </div>
        <div className="hero-foot"><span className="foot-spark"><Sparkles size={15}/></span>{t.footer}</div>
      </div>

      <div className="visual-panel">
        <div className="visual-orbit orbit-one"/><div className="visual-orbit orbit-two"/>
        <div className="visual-label"><span className="live-dot"/> THE WORLD IN YOUR HANDS</div>
        <div className="visual-center"><span className="center-a">A</span><span className="center-word">AFRODAR</span><span className="center-caption">CONNECT · DISCOVER · GROW</span></div>
        <div className="float-card card-community"><span className="float-icon"><Users size={17}/></span><span><b>Chats</b><small>Messages & people</small></span></div>
        <div className="float-card card-market"><span className="float-icon"><ShoppingBag size={17}/></span><span><b>Store</b><small>Shops & products</small></span></div>
        <div className="float-card card-video"><span className="float-icon"><Play size={16}/></span><span><b>Reels</b><small>Short videos</small></span></div>
        <div className="visual-bottom"><span>01 / 03</span><span className="visual-progress"><i/></span><span>BUILT FOR EVERYONE</span></div>
      </div>
    </section>

    <section className="auth-section">
      <div className="auth-intro"><span className="section-kicker">AFRODAR ACCOUNT</span><h2>{sessionEmail ? (lang === 'ar' ? 'أهلاً بيك من جديد' : 'Welcome back') : t.login}</h2><p>{sessionEmail || t.loginHint}</p></div>
      <div className="auth-card">
        {sessionEmail ? <div className="signed-in"><CheckCircle2 size={26}/><b>{sessionEmail}</b><p>{t.ready}</p><button className="secondary-btn" onClick={signOut}>{lang === 'ar' ? 'تسجيل الخروج' : 'Sign out'}</button></div> :
          step === 'start' ? <form onSubmit={sendCode}>
            <label htmlFor="identifier">{t.identifier}</label>
            <div className="input-wrap"><span>{isPhone ? <Phone size={18}/> : <Mail size={18}/>}</span><input id="identifier" autoComplete="username" value={identifier} onChange={e=>setIdentifier(e.target.value)} placeholder="name@example.com / +249..." required/></div>
            <button className="primary-btn" disabled={busy || !identifier.trim()}>{busy ? <LoaderCircle className="spin" size={18}/> : null}{t.send}{rtl ? <ArrowLeft size={17}/> : <ArrowRight size={17}/>}</button>
          </form> : <form onSubmit={verifyCode}>
            <label htmlFor="token">{t.otp}</label>
            <div className="input-wrap"><span><ShieldCheck size={18}/></span><input id="token" inputMode="numeric" autoComplete="one-time-code" value={token} onChange={e=>setToken(e.target.value)} placeholder="000000" required/></div>
            <button className="primary-btn" disabled={busy || !token.trim()}>{busy ? <LoaderCircle className="spin" size={18}/> : null}{t.verify}</button>
            <button type="button" className="text-btn" onClick={()=>{setStep('start');setToken('');setNotice('')}}>{t.change}</button>
          </form>}
        {notice && <p className={notice === t.ready || notice === t.sent ? 'notice success' : 'notice'}>{notice}</p>}
        {!isSupabaseConfigured && <div className="setup-note"><span>i</span><div><b>{t.setup}</b><small>{t.setupHint}</small></div></div>}
        {isPhone && <p className="micro-note">{t.phoneSetup}</p>}
        <div className="auth-secure"><ShieldCheck size={15}/>{t.secure}</div>
      </div>
    </section>

    <footer className="page-footer"><span>© 2026 AFRODAR</span><span>MADE TO CONNECT THE WORLD</span><span>VERSION 0.1</span></footer>
  </main>;
}
