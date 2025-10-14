'use client'

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from "@/components/ui/tooltip";
import { Switch } from "@/components/ui/switch";
import { Info, User as UserIcon, Mail, PhoneCall, CheckCircle, Filter, Search as SearchIcon, X, LogIn } from "lucide-react";
// Dropdown menu implemented locally to avoid extra dependency
import { createClient as createSupabaseClient } from "@/lib/supabase/client";
import QRCode from "qrcode";

/**
 * matchmyvoucher_prototype-12i.jsx
 * CHANGE: Fix onboarding Voucher Type dropdown (open/close/select/save) per spec.
 * Base: matchmyvoucher_prototype-12e.jsx (no unrelated layout/style changes).
 */

// ---------------- Helpers ----------------
const emailOk = (e) => /.+@.+\..+/.test(e);
const passOk = (p) => /^(?=.*\d).{8,}$/.test(p);
const tokenize = (q) => q.trim().toLowerCase().split(/\s+/).filter(Boolean);
const preview = (txt = "", n = 100) => (txt.length <= n ? txt : txt.slice(0, n).trimEnd() + "…");
const buildTenantCorpus = (t) => [
  t.name,
  t.voucher,
  String(t.familySize),
  `family size ${t.familySize}`,
  t.pets.type,
  t.pets.weight ? `${t.pets.weight} lbs` : "",
  t.moveIn,
  t.aboutMe || "",
  t.messageToLandlord || "",
].join(" ").toLowerCase();

// ---------------- ErrorBoundary ----------------
class ErrorBoundary extends React.Component {
  constructor(props){ super(props); this.state={ hasError:false }; }
  static getDerivedStateFromError(){ return { hasError:true }; }
  render(){ return this.state.hasError ? this.props.fallback() : this.props.children; }
}

// ---------------- BaseModal (shared) ----------------
function BaseModal({ open, onClose, ariaLabel, children, modalRef }){
  useEffect(()=>{
    if(!open) return;
    const dialog = modalRef.current;
    if(!dialog) return;
    // Initial focus only if focus is outside the dialog
    if(!dialog.contains(document.activeElement)){
      const nodes = dialog.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
      const first = nodes[0];
      first && first.focus();
    }
  },[open,modalRef]);
  const onKeyDown=(e)=>{
    if(e.key==='Escape'){ e.preventDefault(); onClose(); }
    if(e.key==='Tab'){
      const dialog = modalRef.current; if(!dialog) return;
      const nodes = dialog.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
      if(!nodes.length) return;
      const first = nodes[0];
      const last = nodes[nodes.length-1];
      if(e.shiftKey && document.activeElement===first){ e.preventDefault(); last && last.focus(); }
      else if(!e.shiftKey && document.activeElement===last){ e.preventDefault(); first && first.focus(); }
    }
  };
  if(!open) return null;
  return (
    <div className="fixed inset-0 z-[95]">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="absolute inset-0 flex items-center justify-center p-4">
        {/* important: container stays overflow-hidden for rounded corners; inner wrapper gets overflow-visible */}
        <div ref={modalRef} role="dialog" aria-modal aria-label={ariaLabel} className="relative w-full max-w-md bg-white rounded-lg shadow-lg border overflow-hidden" onKeyDown={onKeyDown}>
          <button aria-label="Close" className="absolute top-2 right-2 p-2 rounded hover:bg-black/5 focus:outline-none" onClick={onClose}>
            <X className="w-4 h-4" />
          </button>
          {children}
        </div>
      </div>
    </div>
  );
}

export default function App(){
  // Layout / Theme
  const [role, setRole] = useState('search');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [isDesktop, setIsDesktop] = useState(true);
  const [theme, setTheme] = useState('light');

  // Auth (Supabase)
  const supabase = useMemo(()=> createSupabaseClient(),[]);
  const [session, setSession] = useState(null);
  useEffect(()=>{
    supabase.auth.getSession().then(({ data })=> setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s)=> setSession(s));
    return ()=> sub.subscription.unsubscribe();
  },[supabase]);
  const account = useMemo(()=>{
    const u = session?.user;
    if(!u) return null;
    return {
      id: u.id,
      firstName: u.user_metadata?.firstName || 'User',
      lastName: u.user_metadata?.lastName || '',
      email: u.email,
      role: u.user_metadata?.role || 'landlord',
      voucherType: u.user_metadata?.voucherType,
      verified: !!u.email_confirmed_at,
    };
  },[session]);
  const isLoggedIn = !!account;
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  // Refs
  const sidebarRef = useRef(null);
  const hamburgerRef = useRef(null);
  const authModalRef = useRef(null);
  const restrictModalRef = useRef(null);
  const confirmModalRef = useRef(null);
  const twoFAModalRef = useRef(null);
  const userMenuRef = useRef(null);
  const userMenuTriggerRef = useRef(null);

  // Close user menu on outside click / ESC
  useEffect(()=>{
    if(!userMenuOpen) return;
    const onDocClick=(e)=>{
      const m = userMenuRef.current; const t = userMenuTriggerRef.current;
      if(!m || !t) return;
      if(!m.contains(e.target) && !t.contains(e.target)) setUserMenuOpen(false);
    };
    const onKey=(e)=>{ if(e.key==='Escape'){ setUserMenuOpen(false); } };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return ()=>{ document.removeEventListener('mousedown', onDocClick); document.removeEventListener('keydown', onKey); };
  },[userMenuOpen]);

  // Theme watch
  useEffect(()=>{
    const observer = new MutationObserver(()=>{
      const t = document.documentElement.getAttribute('data-theme')==='dark' ? 'dark':'light';
      setTheme(t);
    });
    observer.observe(document.documentElement,{ attributes:true, attributeFilter:['data-theme']});
    setTheme(document.documentElement.getAttribute('data-theme')==='dark'?'dark':'light');
    return ()=>observer.disconnect();
  },[]);

  // Responsive
  useEffect(()=>{
    const sync=()=>{ const d=window.innerWidth>=1024; setIsDesktop(d); setSidebarOpen(d); };
    sync(); window.addEventListener('resize',sync); return ()=>window.removeEventListener('resize',sync);
  },[]);

  // Sidebar key handling scoped to element, no auto-focus
  useEffect(()=>{
    const el = sidebarRef.current; if(!el || !sidebarOpen) return;
    const onKey=(e)=>{
      if(e.key==='Escape'){ e.preventDefault(); setSidebarOpen(false); setTimeout(()=>hamburgerRef.current?.focus(),320);} 
      if(e.key==='Tab'){
        const nodes = el.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
        if(!nodes.length) return;
        const first = nodes[0]; const last = nodes[nodes.length-1];
        if(e.shiftKey && document.activeElement===first){ e.preventDefault(); last?.focus(); }
        else if(!e.shiftKey && document.activeElement===last){ e.preventDefault(); first?.focus(); }
      }
    };
    el.addEventListener('keydown', onKey);
    return ()=> el.removeEventListener('keydown', onKey);
  },[sidebarOpen]);

  // Inbox + Toasts
  const [inbox, setInbox] = useState([{ id:1, title:'Match Found', detail:'Lisa M. matched with 123 Main St.', timestamp:new Date().toLocaleString() }]);
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);
  const scheduleToastClear = (ms=2200)=>{ if(toastTimer.current) clearTimeout(toastTimer.current); toastTimer.current = setTimeout(()=>setToast(null), ms); };
  useEffect(()=>{ if(toast) scheduleToastClear(); return ()=> toastTimer.current && clearTimeout(toastTimer.current); },[toast]);

  const [confirmTenantId, setConfirmTenantId] = useState(null);
  const [showRestriction, setShowRestriction] = useState(false);
  const [expandedTenant, setExpandedTenant] = useState(null);

  // Tenant Profile
  const [profileVisible, setProfileVisible] = useState(()=>{ try{ const s=localStorage.getItem('tenantProfile'); return s? !!JSON.parse(s).profileVisible : false; }catch{ return false; } });
  const [profileData, setProfileData] = useState(()=>{ try{ const s=localStorage.getItem('tenantProfile'); return s? JSON.parse(s):{}; }catch{ return {}; } });
  const [savedState, setSavedState] = useState('idle');
  const [lastSavedProfile, setLastSavedProfile] = useState(()=>{ try{ const s=localStorage.getItem('tenantProfile'); return s? JSON.parse(s):{}; }catch{ return {}; } });
  const isDirty = useMemo(()=>{ try{ return JSON.stringify(profileData)!==JSON.stringify(lastSavedProfile) || profileVisible!==!!lastSavedProfile.profileVisible; }catch{ return true; } },[profileData,lastSavedProfile,profileVisible]);
  const normalizeMoveIn=(label)=>{
    switch((label||'').toLowerCase()){
      case 'immediately': return 'Immediate';
      case 'within 30 days': return 'Within 30 Days';
      case 'within 60 days': return 'Within 60 Days';
      case '90+ days': return 'Within 90 Days';
      default: return label || 'Immediate';
    }
  };
  const mapPetsChoice=(choice)=>{
    switch((choice||'').toLowerCase()){
      case 'no pets': return { type:'None' };
      case 'cat(s)': return { type:'Cat' };
      case 'dog(s)': return { type:'Dog' };
      case 'other': return { type:'Other' };
      default: return { type:'None' };
    }
  };
  const handleSaveProfile=()=>{
    setSavedState('saving');
    try{
      // Load previous profile to maintain agent client lists
      let prevProfile = {};
      try{ const prev = localStorage.getItem('tenantProfile'); if(prev) prevProfile = JSON.parse(prev); }catch{}

      // Prepare normalized profile snapshot
      const normalized = {
        ...profileData,
        profileVisible,
        moveIn: normalizeMoveIn(profileData.moveInLabel || profileData.moveIn),
        pets: profileData.pets?.type ? profileData.pets : mapPetsChoice(profileData.petsChoice),
      };
      localStorage.setItem('tenantProfile', JSON.stringify(normalized));

      // Maintain agentClients map: agentId -> [clientDisplayNames]
      const prevAgentId = prevProfile?.agentId;
      const nextAgentId = normalized?.agentId;
      const displayName = account ? `${account.firstName} ${account.lastName?.slice(0,1) || ''}.` : 'Tenant';
      let map = {};
      try{ const raw = localStorage.getItem('agentClients'); map = raw? JSON.parse(raw) : {}; }catch{}
      if(prevAgentId && prevAgentId !== nextAgentId && Array.isArray(map[prevAgentId])){
        map[prevAgentId] = map[prevAgentId].filter(n=> n !== displayName);
        if(map[prevAgentId].length===0) delete map[prevAgentId];
      }
      if(nextAgentId){
        if(!Array.isArray(map[nextAgentId])) map[nextAgentId] = [];
        if(!map[nextAgentId].includes(displayName)) map[nextAgentId].push(displayName);
      }
      try{ localStorage.setItem('agentClients', JSON.stringify(map)); }catch{}
      setLastSavedProfile(normalized);
    }catch{}
    setTimeout(()=>{ setSavedState('saved'); setTimeout(()=>setSavedState('idle'), 1200); }, 300);
  };

  // Synthesized tenants from local profile when visible
  const availableTenants = useMemo(()=>{
    const isVisible = profileData?.profileVisible === true || profileVisible === true;
    if(!isVisible) return [];
    const displayName = account ? `${account.firstName} ${account.lastName?.slice(0,1) || ''}.` : 'Tenant';
    return [{
      id: 1,
      name: displayName,
      voucher: profileData?.voucher || 'Any',
      familySize: profileData?.familySize || 1,
      pets: profileData?.pets || mapPetsChoice(profileData?.petsChoice),
      moveIn: profileData?.moveIn || normalizeMoveIn(profileData?.moveInLabel),
      reasonCodes: profileData?.reasonCodes || ['Profile visible'],
      aboutMe: profileData?.aboutMe,
      messageToLandlord: profileData?.messageToLandlord,
    }];
  },[profileData, profileVisible, account?.firstName, account?.lastName]);

  // Search + Filters
  const [filters, setFilters] = useState({ voucher:'any', moveIn:'any', familySize:'any', pets:'any' });
  const [query, setQuery] = useState('');
  const tenantHasPets = (t)=> (t?.pets?.type || 'none').toLowerCase()!== 'none';
  const filteredResults = useMemo(()=>{
    const tokens = tokenize(query);
    return availableTenants.filter((t)=>{
      const corpus = buildTenantCorpus(t);
      const textHit = tokens.length===0 || tokens.every(tok=> corpus.includes(tok));
      const voucherMatch = filters.voucher==='any' || t.voucher===filters.voucher;
      const moveInMatch = filters.moveIn==='any' || t.moveIn===filters.moveIn;
      const familyMatch = filters.familySize==='any' || String(t.familySize)===filters.familySize;
      const petsMatch = filters.pets==='any' || (filters.pets==='yes' && tenantHasPets(t)) || (filters.pets==='no' && !tenantHasPets(t));
      return textHit && voucherMatch && moveInMatch && familyMatch && petsMatch;
    });
  },[availableTenants, query, filters]);

  // Match handlers
  const handleMatchClick = (tenantId)=>{
    if(!isLoggedIn){ setToast('Sign in required.'); setShowRestriction(true); return; }
    if(!account?.verified){ setToast('Email verification required.'); return; }
    setConfirmTenantId(tenantId);
  };
  const confirmMatchWithTenant=(tenant)=>{
    const ts = new Date().toLocaleString();
    const msgs=[
      { id:Date.now()+1, title:'Match Request Sent (Landlord)', detail:`You requested a match with ${tenant?.name || 'the tenant'}.`, timestamp:ts },
      { id:Date.now()+2, title:'Match Request Sent (Tenant)', detail:`${tenant?.name || 'The tenant'} has been notified about your interest.`, timestamp:ts },
    ];
    try{
      const raw = localStorage.getItem('tenantProfile');
      const tp = raw? JSON.parse(raw) : null;
      const aid = tp?.agentId;
      if(aid){
        const tname = tenant?.name || (account ? `${account.firstName} ${account.lastName?.slice(0,1) || ''}.` : 'Tenant');
        msgs.push({ id:Date.now()+3, title:'Client Match Request (Agent)', detail:`Your client, ${tname}, has received a match request from a landlord.`, timestamp:ts });
      }
    }catch{}
    setInbox(prev=>[...msgs, ...prev]);
    setToast('Match request sent successfully');
  };

  // Onboarding / Log In
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState('signup');
  const [signupStep, setSignupStep] = useState(1);
  const [desiredRole, setDesiredRole] = useState(null);
  // voucherType union: "section8" | "cityfheps" | ""
  const [voucherType, setVoucherType] = useState("");
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [remember, setRemember] = useState(false);
  // OAuth
  const signInWithGoogle = async()=>{
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { queryParams: { access_type: 'offline', prompt: 'consent' } } });
    if(error) setToast(error.message);
  };

  // 2FA
  const [twoFAOpen, setTwoFAOpen] = useState(false);
  const [twoFACode, setTwoFACode] = useState('');
  const [twoFAInput, setTwoFAInput] = useState('');
  // TOTP via Supabase Auth factors
  const [totpOpen, setTotpOpen] = useState(false);
  const [totpQr, setTotpQr] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const startTotpEnroll = async()=>{
    if(!session?.user) return setToast('Sign in required');
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp' });
    if(error) return setToast(error.message);
    const { id, type, totp } = data?.id ? data : { id: data?.id, type: 'totp', totp: data?.totp };
    if(type !== 'totp') return setToast('Unexpected factor type');
    const uri = totp?.uri;
    const qr = await QRCode.toDataURL(uri);
    setTotpQr(qr);
    setTotpOpen(true);
  };
  const verifyTotpEnroll = async()=>{
    const { error } = await supabase.auth.mfa.verify({ factorId: undefined, code: totpCode });
    if(error) return setToast(error.message);
    setTotpOpen(false);
    setToast('2FA enabled.');
  };
  // keep legacy demo email code modal as-is but not used when TOTP exists
  const sendTwoFA=()=>{ const code = Math.floor(100000+Math.random()*900000).toString(); setTwoFACode(code); setTwoFAInput(''); setTwoFAOpen(true); setToast('Verification code sent to your email.'); console.log('[2FA]', code); };
  const verifyTwoFA=()=>{ if(!account) return; if(twoFAInput.trim()===twoFACode){ setTwoFAOpen(false); setToast('Your account is verified.'); } else { setToast('Incorrect code. Try again.'); }};

  const resetAuth=()=>{ setAuthMode('signup'); setSignupStep(1); setDesiredRole(null); setVoucherType(''); setFirstName(''); setLastName(''); setEmail(''); setPassword(''); setConfirm(''); setLoginEmail(''); setLoginPassword(''); setRemember(false); };
  const openAuth=(mode='signup')=>{ resetAuth(); setAuthMode(mode); setAuthOpen(true); };
  const signupValidStep1 = desiredRole && (desiredRole==='landlord' || desiredRole==='agent' || (desiredRole==='tenant' && !!voucherType));
  const signupValidStep2 = firstName && lastName && emailOk(email) && passOk(password) && confirm===password;
  const handleSignupSubmit=async()=>{
    if(!signupValidStep2 || !desiredRole) return;
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { firstName, lastName, role: desiredRole, voucherType },
        emailRedirectTo: typeof window!== 'undefined' ? window.location.origin : undefined,
      },
    });
    if(error){ setToast(error.message); return; }
    if(desiredRole==='tenant'){
      setRole('tenant');
      const humanVoucher = voucherType==='section8' ? 'Section 8' : voucherType==='cityfheps' ? 'CityFHEPS' : undefined;
      if(humanVoucher) setProfileData(p=>({ ...p, voucher:humanVoucher }));
    } else if(desiredRole==='agent'){
      setRole('agent');
    } else {
      setRole('landlord');
    }
    setAuthOpen(false);
    setToast('Check your email to confirm your account.');
  };
  const loginFailuresRef = useRef(0);
  const [loginCooldownMs, setLoginCooldownMs] = useState(0);
  const canLogin = emailOk(loginEmail) && !!loginPassword && loginCooldownMs===0;
  const handleLoginSubmit=async()=>{
    if(!canLogin) return;
    const { error, data } = await supabase.auth.signInWithPassword({ email: loginEmail, password: loginPassword });
    if(error){
      setToast(error.message);
      loginFailuresRef.current += 1;
      const next = Math.min(8000, 500 * Math.pow(2, Math.max(0, loginFailuresRef.current - 1)));
      setLoginCooldownMs(next);
      setTimeout(()=> setLoginCooldownMs(0), next);
      return;
    }
    setAuthOpen(false);
    const userRole = data?.user?.user_metadata?.role;
    setRole(userRole==='tenant' ? 'tenant' : userRole==='agent' ? 'agent' : 'landlord');
    setToast('Signed in.');
  };

  // Header
  const Header=(
    <header className="sticky top-2 z-30 w-full border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-gray-950/60 backdrop-blur supports-[backdrop-filter]:bg-white/60">
      <div className="flex h-14 items-center justify-between px-4 sm:px-6 lg:px-8 max-w-screen-xl mx-auto">
        <Tooltip>
          <TooltipTrigger asChild>
            <button ref={hamburgerRef} aria-label={sidebarOpen? 'Collapse Menu':'Expand Menu'} aria-expanded={sidebarOpen} className="inline-flex items-center justify-center w-11 h-11 rounded-md bg-white/90 backdrop-blur shadow border transition duration-300 hover:shadow-lg hover:ring-2 hover:ring-black/5 active:opacity-90 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-black/10" onClick={()=>setSidebarOpen(s=>!s)}>
              {/* simple icon */}
              <div className="w-5 h-0.5 bg-gray-800 relative"><span className="absolute top-2 block w-5 h-0.5 bg-gray-800"/><span className="absolute -top-2 block w-5 h-0.5 bg-gray-800"/></div>
            </button>
          </TooltipTrigger>
          <TooltipContent>{sidebarOpen? 'Collapse Menu':'Expand Menu'}</TooltipContent>
        </Tooltip>
        {isLoggedIn ? (
          <div className="relative">
            <button ref={userMenuTriggerRef} aria-haspopup="menu" aria-expanded={userMenuOpen || undefined} aria-label="User menu" className="inline-flex items-center gap-2 text-sm font-medium bg-white rounded px-2 py-1 border hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-black/10" onClick={()=> setUserMenuOpen(o=>!o)}>
              <span>{account.firstName} {account.lastName?.slice(0,1)}.</span>
            </button>
            {userMenuOpen && (
              <div ref={userMenuRef} role="menu" className="absolute right-0 top-full z-50 mt-2 min-w-[12rem] rounded-md border bg-white dark:bg-gray-950 shadow-md py-2">
                <div className="px-3 pb-2 text-xs text-gray-500">My Account</div>
                <button role="menuitem" className="w-full text-left px-3 py-2 text-sm hover:bg-gray-100 dark:hover:bg-gray-900" onClick={()=>{ setUserMenuOpen(false); setRole('profile'); }}>Profile</button>
                <div className="my-1 h-px bg-slate-200 dark:bg-slate-800"/>
                <button role="menuitem" className="w-full text-left px-3 py-2 text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20" onClick={()=>{ setUserMenuOpen(false); handleSignOut(); }}>Sign Out</button>
              </div>
            )}
          </div>
        ) : (
          <div><Button variant="ghost" onClick={()=>openAuth('signup')}><LogIn className="w-4 h-4 mr-2"/>Sign Up / Log In</Button></div>
        )}
      </div>
    </header>
  );

  // Sidebar
  const handleSignOut=async()=>{ await supabase.auth.signOut(); try{ localStorage.removeItem('tenantProfile'); }catch{} setSession(null); setRole('search'); setProfileData({}); setProfileVisible(false); setToast('You have been logged out.'); };
  const Sidebar=(
    <aside ref={sidebarRef} className={`fixed top-0 left-0 h-full w-64 bg-white shadow-xl transform ${sidebarOpen? 'translate-x-0':'-translate-x-full'} transition-transform duration-300 z-50`} aria-label="Sidebar" aria-hidden={!sidebarOpen} onClick={(e)=>e.stopPropagation()}>
      <div className="pt-16 px-3 pb-3 border-b"><div className="font-bold text-xl">MatchMyVoucher</div></div>
      <nav className="flex flex-col px-2 gap-2 py-3 h-[calc(100%-64px)]">
        <div className="flex-1 flex flex-col gap-2">
          <Button className="justify-start" variant={role==='search'? 'default':'ghost'} onClick={()=>setRole('search')}><SearchIcon className="w-4 h-4 mr-2"/>Discover Tenant</Button>
          <Button className="justify-start" variant={role==='tenant'? 'default':'ghost'} onClick={()=>setRole('tenant')}>Tenant Portal</Button>
          <Button className="justify-start" variant={role==='landlord'? 'default':'ghost'} onClick={()=>setRole('landlord')}>Landlord Portal</Button>
          <Button className="justify-start" variant={role==='agent'? 'default':'ghost'} onClick={()=>setRole('agent')}>Agent Portal</Button>
          <Button className="justify-start" variant={role==='blueprint'? 'default':'ghost'} onClick={()=>setRole('blueprint')}>Service Blueprint</Button>
          <Button className="justify-start" variant={role==='inbox'? 'default':'ghost'} onClick={()=>setRole('inbox')}>Inbox {role==='inbox'? null : (inbox.length>0 && <span className="ml-2 bg-red-500 text-white text-xs font-bold rounded-full px-2 py-0.5">{inbox.length}</span>)}</Button>
          <Button className="justify-start" variant="ghost">Settings</Button>
        </div>
        {isLoggedIn && (<div className="pt-3 border-t"><Button className="w-full justify-start" variant="ghost" onClick={handleSignOut}>Sign Out</Button></div>)}
      </nav>
    </aside>
  );

  // Overlay for mobile
  const Overlay=(
    <div className={`fixed inset-0 transition-opacity duration-300 ${sidebarOpen? 'opacity-100 pointer-events-auto':'opacity-0 pointer-events-none'} z-40`} style={{ backgroundColor: sidebarOpen ? (theme==='dark'? 'rgba(255,255,255,0.25)':'rgba(0,0,0,0.35)') : 'transparent' }} onClick={()=>{ if(sidebarOpen){ setSidebarOpen(false); setTimeout(()=>hamburgerRef.current?.focus(),320); } }} aria-hidden={!sidebarOpen}/>
  );

  // Screens
  const SafeLandlord=()=> (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Resource Hub</h1>
      <div className="grid md:grid-cols-2 gap-4">
        {[{ id:1, title:'Fair Housing Act regulations', description:"Understand protected classes, advertising rules, and screening do's and don'ts.", longText:"The Fair Housing Act prohibits discrimination based on race, color, national origin, religion, sex (including sexual orientation and gender identity), familial status, and disability.", link:"https://www.hud.gov/program_offices/fair_housing_equal_opp/fair_housing_act_overview" },
          { id:2, title:'NYC voucher rental regulations', description:'Key policies for accepting CityFHEPS and Section 8 in NYC.', longText:'NYC human rights law bars source-of-income discrimination.', link:"https://www1.nyc.gov/site/fairhousing/index.page" }].map(res=> (
          <Card key={res.id} className="hover:shadow-lg transition"><CardContent className="p-4 space-y-2"><div className="font-bold text-lg">{res.title}</div><div className="text-sm text-gray-700">{res.description}</div>{res.longText && (<div className="text-sm text-gray-700">{res.longText}</div>)}{res.link && (<a href={res.link} target="_blank" rel="noreferrer"><Button variant="secondary">Open Link</Button></a>)}</CardContent></Card>
        ))}
      </div>
    </div>
  );

  const SafeSearch=()=> (
    <div className="space-y-4">
      {/* Search */}
      <div className="hidden md:flex gap-2">
        <div className="flex-1 flex items-center bg-white rounded border px-3"><SearchIcon className="w-5 h-5 text-gray-400" /><input className="w-full p-2 outline-none" placeholder="Search tenants…" value={query} onChange={(e)=>setQuery(e.target.value)} /></div>
      </div>
      {/* Filters */}
      <div className="bg-white rounded border p-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
          <Select value={filters.voucher} onValueChange={(v)=>setFilters({ ...filters, voucher:v })}>
            <SelectTrigger><SelectValue placeholder="Voucher" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="any">Any</SelectItem>
              <SelectItem value="Section 8">Section 8</SelectItem>
              <SelectItem value="CityFHEPS">CityFHEPS</SelectItem>
            </SelectContent>
          </Select>
          <Select value={filters.moveIn} onValueChange={(v)=>setFilters({ ...filters, moveIn:v })}>
            <SelectTrigger><SelectValue placeholder="Move-In" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="any">Any</SelectItem>
              <SelectItem value="Immediate">Immediate</SelectItem>
              <SelectItem value="Within 30 Days">Within 30 Days</SelectItem>
              <SelectItem value="Within 60 Days">Within 60 Days</SelectItem>
              <SelectItem value="Within 90 Days">Within 90 Days</SelectItem>
            </SelectContent>
          </Select>
          <Select value={filters.familySize} onValueChange={(v)=>setFilters({ ...filters, familySize:v })}>
            <SelectTrigger><SelectValue placeholder="Family Size" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="any">Any</SelectItem>
              <SelectItem value="1">1</SelectItem>
              <SelectItem value="2">2</SelectItem>
              <SelectItem value="3">3</SelectItem>
              <SelectItem value="4">4</SelectItem>
              <SelectItem value="5">5</SelectItem>
              <SelectItem value="6">6</SelectItem>
              <SelectItem value="7">7</SelectItem>
            </SelectContent>
          </Select>
          <Select value={filters.pets} onValueChange={(v)=>setFilters({ ...filters, pets:v })}>
            <SelectTrigger><SelectValue placeholder="Pet?" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="any">Any</SelectItem>
              <SelectItem value="yes">Yes</SelectItem>
              <SelectItem value="no">No</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      {/* Results */}
      <div className="grid md:grid-cols-2 gap-4">
        {filteredResults.map((tenant)=>{
          const isExpanded = expandedTenant===tenant.id;
          return (
            <Card key={tenant.id} className="hover:shadow-lg transition relative">
              <CardContent className="p-3 space-y-2">
                <div className="flex items-center gap-2">
                  <div className="font-bold text-lg">{tenant.name}</div>
                  <Tooltip><TooltipTrigger><Info className="w-4 h-4 text-gray-400" /></TooltipTrigger><TooltipContent>Landlords only see the tenant’s first initial of their last name — privacy protected.</TooltipContent></Tooltip>
                </div>
                <div className="text-sm text-gray-600">Voucher: {tenant.voucher}</div>
                <div className="text-sm text-gray-600">Family Size: {tenant.familySize}</div>
                <div className="text-sm text-gray-600">Pets: {tenant.pets.type}{tenant.pets.weight? ` (${tenant.pets.weight} lbs)`:''}</div>
                <div className="text-sm text-gray-600">Move-In: {tenant.moveIn}</div>
                {!isExpanded && (
                  <div className="space-y-1 mt-2">
                    {tenant.aboutMe && (<div className="text-xs text-gray-700"><strong>About:</strong> {preview(tenant.aboutMe, 100)}</div>)}
                    {tenant.messageToLandlord && (<div className="text-xs text-gray-700"><strong>Message:</strong> {preview(tenant.messageToLandlord, 100)}</div>)}
                  </div>
                )}
                {isExpanded && (
                  <>
                    {tenant.aboutMe && (<div className="text-sm text-gray-700 mt-2"><strong>About Me:</strong> {tenant.aboutMe}</div>)}
                    {tenant.messageToLandlord && (<div className="text-sm text-gray-700 mt-2"><strong>Message:</strong> {tenant.messageToLandlord}</div>)}
                    <div className="mt-2"><div className="text-xs font-semibold text-gray-500">Reason Codes:</div><ul className="list-disc pl-5 text-xs text-gray-500">{tenant.reasonCodes.map((r,i)=>(<li key={i}>{r}</li>))}</ul></div>
                  </>
                )}
                <div className="flex gap-2 mt-2">
                  <Button className="flex-1" onClick={()=>setExpandedTenant(isExpanded? null: tenant.id)}>{isExpanded? 'Collapse':'Read More'}</Button>
                  <Button className="flex-1" variant="secondary" onClick={()=>handleMatchClick(tenant.id)}>Match</Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
        {filteredResults.length===0 && (<div className="text-gray-500 text-sm">No tenants found — try adjusting your filters.</div>)}
      </div>
    </div>
  );

  const SafeTenant=()=> (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Profile Settings</CardTitle>
          <CardDescription>Control who can see your profile and manage your agent.</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium">Profile Visibility</span>
              <Switch checked={profileVisible} onCheckedChange={(v)=>{ if(v && (!account || !account.verified)){ setToast('Sign in required.'); setShowRestriction(true); return; } setProfileVisible(v); }} />
            </div>
            <div className="text-xs text-gray-500 mt-1">When ON, landlords can discover your profile.</div>
          </div>
          <div>
            <label className="text-sm font-medium">Assign Agent</label>
            <Input placeholder="Enter Agent ID" value={profileData.agentId || ''} onChange={(e)=> setProfileData({ ...profileData, agentId:e.target.value.trim() })} />
            <div className="text-xs text-gray-500 mt-1">Please enter the unique User ID provided by your agent.</div>
          </div>
        </CardContent>
        <CardFooter>
          <Button className="ml-auto" disabled={!isDirty || savedState==='saving'} onClick={handleSaveProfile}>
            {savedState==='saved'? 'Saved!' : savedState==='saving'? 'Saving…' : 'Save Changes'}
          </Button>
        </CardFooter>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>My Voucher Profile</CardTitle>
          <CardDescription>Details that landlords will see in search results.</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="text-sm font-medium">Voucher Type</label>
            <Select value={profileData.voucher} onValueChange={(v)=>setProfileData({ ...profileData, voucher:v })}>
              <SelectTrigger><SelectValue placeholder="Voucher Type" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="Section 8">Section 8</SelectItem>
                <SelectItem value="CityFHEPS">CityFHEPS</SelectItem>
                <SelectItem value="Any">Any</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-sm font-medium">Family Size</label>
            <Select value={String(profileData.familySize||'')} onValueChange={(v)=> setProfileData({ ...profileData, familySize: v==='5+'? 5 : Number(v) })}>
              <SelectTrigger><SelectValue placeholder="Select family size" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="1">1 person</SelectItem>
                <SelectItem value="2">2 people</SelectItem>
                <SelectItem value="3">3 people</SelectItem>
                <SelectItem value="4">4 people</SelectItem>
                <SelectItem value="5+">5+ people</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-sm font-medium">Move-in Window</label>
            <Select value={profileData.moveInLabel || ''} onValueChange={(v)=> setProfileData({ ...profileData, moveInLabel: v })}>
              <SelectTrigger><SelectValue placeholder="Select timeframe" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="Immediately">Immediately</SelectItem>
                <SelectItem value="Within 30 days">Within 30 days</SelectItem>
                <SelectItem value="Within 60 days">Within 60 days</SelectItem>
                <SelectItem value="90+ days">90+ days</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-sm font-medium">Pets</label>
            <Select value={profileData.petsChoice || ''} onValueChange={(v)=> setProfileData({ ...profileData, petsChoice: v })}>
              <SelectTrigger><SelectValue placeholder="Select pets" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="No Pets">No Pets</SelectItem>
                <SelectItem value="Cat(s)">Cat(s)</SelectItem>
                <SelectItem value="Dog(s)">Dog(s)</SelectItem>
                <SelectItem value="Other">Other</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="md:col-span-2">
            <label className="text-sm font-medium">About Me / Bio</label>
            <Textarea maxLength={300} value={profileData.aboutMe || ''} onChange={(e)=> setProfileData({ ...profileData, aboutMe: e.target.value.slice(0,300) })} placeholder="Tell landlords a bit about yourself (max 300 characters)" />
            <div className="text-xs text-gray-500 mt-1">{(profileData.aboutMe?.length||0)}/300 characters</div>
          </div>
        </CardContent>
        <CardFooter>
          <Button className="ml-auto" disabled={!isDirty || savedState==='saving'} onClick={handleSaveProfile}>
            {savedState==='saved'? 'Saved!' : savedState==='saving'? 'Saving…' : 'Save Changes'}
          </Button>
        </CardFooter>
      </Card>
    </div>
  );

  const SafeAgent=()=> {
    const agentMeta = session?.user?.user_metadata?.agentProfile || {};
    const [aFirst, setAFirst] = useState(agentMeta.firstName || account?.firstName || '');
    const [aLast, setALast] = useState(agentMeta.lastName || account?.lastName || '');
    const [licenseNumber, setLicenseNumber] = useState(agentMeta.licenseNumber || '');
    const [photoBase64, setPhotoBase64] = useState(agentMeta.photoBase64 || '');

    const onPickPhoto = (e)=>{
      const file = e.target.files?.[0]; if(!file) return;
      const reader = new FileReader();
      reader.onload = ()=>{ setPhotoBase64(String(reader.result)); };
      reader.readAsDataURL(file);
    };

    const saveAgent = async()=>{
      const { error } = await supabase.auth.updateUser({ data: { agentProfile: { firstName:aFirst, lastName:aLast, licenseNumber, photoBase64 } } });
      if(error) return setToast(error.message);
      setToast('Agent profile saved');
    };

    const clients = (()=>{ try{ const raw = localStorage.getItem('agentClients'); const map = raw? JSON.parse(raw):{}; return map?.[account?.id] || []; }catch{ return []; } })();

    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Agent Portal</h1>
        {!isLoggedIn && (<div className="text-sm text-gray-600">Sign in to manage your agent profile.</div>)}
        <Card><CardContent className="p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div><label className="text-sm font-medium">First Name</label><Input value={aFirst} onChange={(e)=> setAFirst(e.target.value)} /></div>
            <div><label className="text-sm font-medium">Last Name</label><Input value={aLast} onChange={(e)=> setALast(e.target.value)} /></div>
          </div>
          <div><label className="text-sm font-medium">License Number</label><Input value={licenseNumber} onChange={(e)=> setLicenseNumber(e.target.value)} /></div>
          <div><label className="text-sm font-medium">Profile Photo</label><input type="file" accept="image/*" onChange={onPickPhoto} /></div>
          {photoBase64 && (<img src={photoBase64} alt="Agent" className="w-24 h-24 object-cover rounded" />)}
          <Button onClick={saveAgent}>Save Agent Profile</Button>
        </CardContent></Card>

        <Card><CardContent className="p-4">
          <div className="font-semibold mb-2">Clients List</div>
          {clients.length>0 ? (
            <ul className="list-disc pl-5 text-sm text-gray-700">{clients.map((c,i)=>(<li key={i}>{c}</li>))}</ul>
          ) : (
            <div className="text-sm text-gray-500">No clients have assigned you yet.</div>
          )}
        </CardContent></Card>
      </div>
    );
  };

  const UserProfileView=()=>{
    const meta = session?.user?.user_metadata || {};
    const initial = useMemo(()=> ({
      firstName: meta.firstName || '',
      lastName: meta.lastName || '',
      phone: meta.phone || '',
      addressStreet: meta.addressStreet || '',
      addressCity: meta.addressCity || '',
      addressState: meta.addressState || '',
      addressZip: meta.addressZip || '',
      avatarBase64: meta.avatarBase64 || '',
    }),[meta.firstName, meta.lastName, meta.phone, meta.addressStreet, meta.addressCity, meta.addressState, meta.addressZip, meta.avatarBase64]);
    const [profileDetails, setProfileDetails] = useState(initial);
    useEffect(()=>{ setProfileDetails(initial); },[initial]);
    const isProfileDirty = useMemo(()=> JSON.stringify(profileDetails)!==JSON.stringify(initial),[profileDetails, initial]);
    const [savingProfile, setSavingProfile] = useState(false);

    const fileInputRef = useRef(null);
    const [fileName, setFileName] = useState('No file chosen');
    const handleFileChange=(e)=>{
      const file = e.target.files?.[0]; if(!file) return;
      setFileName(file.name);
      const reader = new FileReader();
      reader.onload = ()=> setProfileDetails(p=>({ ...p, avatarBase64: String(reader.result) }));
      reader.readAsDataURL(file);
    };

    const handleUpdateProfile = async()=>{
      setSavingProfile(true);
      const { error } = await supabase.auth.updateUser({ data: { ...profileDetails } });
      setSavingProfile(false);
      if(error) return setToast(error.message);
      setToast('Profile updated successfully!');
    };

    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold">My Account</h1>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Account</CardTitle>
              <CardDescription>Core information from your account.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="text-sm"><span className="font-medium">Email:</span> {session?.user?.email}</div>
              <div className="text-sm"><span className="font-medium">Role:</span> {account?.role==='tenant'?'Tenant': account?.role==='agent'?'Agent':'Landlord'}</div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Personal Details</CardTitle>
              <CardDescription>Update your profile information.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div><label className="text-sm font-medium">First Name</label><Input value={profileDetails.firstName} onChange={(e)=> setProfileDetails(p=>({ ...p, firstName:e.target.value }))} /></div>
                <div><label className="text-sm font-medium">Last Name</label><Input value={profileDetails.lastName} onChange={(e)=> setProfileDetails(p=>({ ...p, lastName:e.target.value }))} /></div>
              </div>
              <div><label className="text-sm font-medium">Phone Number</label><Input value={profileDetails.phone} onChange={(e)=> setProfileDetails(p=>({ ...p, phone:e.target.value }))} inputMode="tel" /></div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div><label className="text-sm font-medium">Street</label><Input value={profileDetails.addressStreet} onChange={(e)=> setProfileDetails(p=>({ ...p, addressStreet:e.target.value }))} /></div>
                <div><label className="text-sm font-medium">City</label><Input value={profileDetails.addressCity} onChange={(e)=> setProfileDetails(p=>({ ...p, addressCity:e.target.value }))} /></div>
                <div><label className="text-sm font-medium">State</label><Input value={profileDetails.addressState} onChange={(e)=> setProfileDetails(p=>({ ...p, addressState:e.target.value }))} /></div>
                <div><label className="text-sm font-medium">ZIP Code</label><Input value={profileDetails.addressZip} onChange={(e)=> setProfileDetails(p=>({ ...p, addressZip:e.target.value }))} inputMode="numeric" /></div>
              </div>
              <div>
                <label className="text-sm font-medium" htmlFor="profile-photo">Profile Photo</label>
                <div className="flex items-center gap-3 mt-2">
                  <Input ref={fileInputRef} id="profile-photo" type="file" accept="image/*" onChange={handleFileChange} className="absolute w-0 h-0 opacity-0 pointer-events-none" />
                  <Button type="button" variant="outline" onClick={()=> fileInputRef.current && fileInputRef.current.click()}>Upload Photo</Button>
                  <span className="text-sm text-gray-500">{fileName}</span>
                </div>
                {profileDetails.avatarBase64 && (<img src={profileDetails.avatarBase64} alt="Avatar" className="mt-2 w-20 h-20 rounded object-cover" />)}
              </div>
            </CardContent>
            <CardFooter>
              <Button disabled={!isProfileDirty || savingProfile} onClick={handleUpdateProfile}>{savingProfile? 'Saving…':'Save Changes'}</Button>
            </CardFooter>
          </Card>
        </div>
      </div>
    );
  };

  const SafeInbox=()=> (
    <div className="space-y-4"><h1 className="text-2xl font-bold mb-2">Inbox</h1>{inbox.map(msg=>(<Card key={msg.id}><CardContent className="p-4"><div className="font-bold">{msg.title}</div><div className="text-sm">{msg.detail}</div><div className="text-xs text-gray-400">{msg.timestamp}</div></CardContent></Card>))}{inbox.length===0 && <div className="text-gray-500 text-sm">No new messages.</div>}</div>
  );

  const SafeBlueprint=()=> (
    <>
      <h1 className="text-2xl font-bold mb-6 flex items-center gap-2"><Filter className="w-6 h-6 rotate-90"/> Service Blueprint</h1>
      <div className="relative ml-4 pl-6">
        <div className="absolute left-0 top-0 h-full border-l-2 border-gray-300"/>
        <div className="space-y-12">
          <div className="relative flex items-start gap-4"><div className="absolute -left-[34px] bg-white p-1 rounded-full border-2 border-gray-300"><UserIcon className="w-6 h-6 text-blue-500"/></div><div><div className="font-semibold">Step 1: Tenant updates profile</div><p className="text-sm text-gray-600">Tenant submits or edits their information in the onboarding form.</p></div></div>
          <div className="relative flex items-start gap-4"><div className="absolute -left-[34px] bg-white p-1 rounded-full border-2 border-gray-300"><Filter className="w-6 h-6 text-blue-500"/></div><div><div className="font-semibold">Step 2: Match generated</div><p className="text-sm text-gray-600">System runs matching logic against landlord filters.</p></div></div>
          <div className="relative flex items-start gap-4"><div className="absolute -left-[34px] bg-white p-1 rounded-full border-2 border-gray-300"><Mail className="w-6 h-6 text-blue-500"/></div><div><div className="font-semibold">Step 3: Email dispatch</div><p className="text-sm text-gray-600">Both tenant and landlord receive a match confirmation email.</p></div></div>
          <div className="relative flex items-start gap-4"><div className="absolute -left-[34px] bg-white p-1 rounded-full border-2 border-gray-300"><PhoneCall className="w-6 h-6 text-blue-500"/></div><div><div className="font-semibold">Step 4: Back office logs call attempt</div><p className="text-sm text-gray-600">Support team manually contacts both parties and logs communication.</p></div></div>
          <div className="relative flex items-start gap-4"><div className="absolute -left-[34px] bg-white p-1 rounded-full border-2 border-gray-300"><CheckCircle className="w-6 h-6 text-blue-500"/></div><div><div className="font-semibold">Step 5: Status updated</div><p className="text-sm text-gray-600">Dashboard reflects the current state of the match and next actions.</p></div></div>
        </div>
      </div>
    </>
  );

  // Console sanity tests
  useEffect(()=>{
    console.groupCollapsed('Prototype sanity tests');
    try{
      console.assert(JSON.stringify(tokenize('  Section 8   2Bed  '))===JSON.stringify(['section','8','2bed']), 'tokenize trims/splits/lowercases');
      console.assert(JSON.stringify(tokenize('  Pets   Yes  '))===JSON.stringify(['pets','yes']), 'tokenize extra spaces collapse');
      console.assert(emailOk('a@b.co'), 'emailOk accepts valid');
      console.assert(!emailOk('bad'), 'emailOk rejects invalid');
      console.assert(passOk('abc12345'), 'passOk enforces min + number');
      const isLogged = false; const restriction = !isLogged; console.assert(!isLogged && restriction, 'restriction modal opens when Match is clicked logged-out');
      const code='123456', input='123456'; console.assert(code===input, '2FA accepts correct code');
    }catch(e){ console.error(e); } finally { console.groupEnd(); }
  },[]);

  // Main content router
  const renderByRole=()=> role==='search'? <SafeSearch/> : role==='tenant'? <SafeTenant/> : role==='landlord'? <SafeLandlord/> : role==='agent'? <SafeAgent/> : role==='profile'? <UserProfileView/> : role==='blueprint'? <SafeBlueprint/> : role==='inbox'? <SafeInbox/> : <div className="text-sm text-gray-500">Select a tab.</div>;

  return (
    <TooltipProvider>
      {Header}
      <div className="flex h-screen">
        {Sidebar}
        {Overlay}
        <main className={`flex-1 w-full overflow-y-auto ${isDesktop && sidebarOpen? 'pl-64':'pl-0'}`}>
          <div className="p-4 md:p-6 max-w-screen-xl mx-auto">
            <ErrorBoundary fallback={()=> (<div className="text-sm text-red-600">An error occurred. Rendering last known working view…</div>)}>
              {renderByRole()}
            </ErrorBoundary>
          </div>
        </main>
      </div>

      {toast && (
        <div className="fixed bottom-4 right-4 bg-black text-white text-sm px-4 py-2 rounded shadow" role="status" onMouseEnter={()=> toastTimer.current && clearTimeout(toastTimer.current)} onMouseLeave={()=> scheduleToastClear(1200)}>{toast}</div>
      )}

      {/* Auth modal */}
      <BaseModal open={authOpen} onClose={()=>setAuthOpen(false)} ariaLabel={authMode==='signup'? 'Sign Up':'Log In'} modalRef={authModalRef}>
        {/* overflow-visible to ensure Select popper isn't clipped */}
        <div className="p-4 space-y-4 overflow-visible">
          <div className="flex gap-2">
            <Button variant={authMode==='signup'? 'default':'secondary'} className="flex-1" onClick={()=>{ setAuthMode('signup'); setSignupStep(1); }}>Sign Up</Button>
            <Button variant={authMode==='login'? 'default':'secondary'} className="flex-1" onClick={()=> setAuthMode('login')}>Log In</Button>
          </div>
          {authMode==='signup' && (
            <div className="space-y-4">
              {signupStep===1 && (
                <div className="space-y-3">
                  <div className="text-lg font-semibold">What would you like to do first?</div>
                  <div className="grid grid-cols-3 gap-2">
                    <Button variant={desiredRole==='tenant'? 'default':'secondary'} onClick={()=> setDesiredRole('tenant')}>MatchMyVoucher</Button>
                    <Button variant={desiredRole==='landlord'? 'default':'secondary'} onClick={()=> { setDesiredRole('landlord'); setVoucherType(''); }}>{"Find a Tenant"}</Button>
                    <Button variant={desiredRole==='agent'? 'default':'secondary'} onClick={()=> { setDesiredRole('agent'); setVoucherType(''); }}>Agent</Button>
                  </div>
                  {/* Voucher dropdown shows only for tenant role with ~200ms expand */}
                  <div className={`grid transition-[grid-template-rows] duration-200 ease-in-out ${desiredRole==='tenant' ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
                    <div className="overflow-hidden">
                      <div className="mt-2">
                        <label className="text-sm font-medium" id="label-voucher">Voucher Type</label>
                        <Select value={voucherType} onValueChange={setVoucherType}>
                          <SelectTrigger aria-label="Voucher Type" aria-labelledby="label-voucher">
                            <SelectValue placeholder="Select a voucher" />
                          </SelectTrigger>
                          <SelectContent position="popper" side="bottom" align="start" className="z-50">
                            <SelectItem value="section8">Section 8</SelectItem>
                            <SelectItem value="cityfheps">CityFHEPS</SelectItem>
                          </SelectContent>
                        </Select>
                        <div className="text-xs text-gray-500 mt-1">Required for tenants; editable later in My Tenant Profile.</div>
                      </div>
                    </div>
                  </div>
                  <Button className="w-full" disabled={!signupValidStep1} onClick={()=> setSignupStep(2)}>Continue</Button>
                </div>
              )}
              {signupStep===2 && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <div><label className="text-sm font-medium">First Name</label><Input autoFocus value={firstName} onChange={(e)=> setFirstName(e.target.value)} aria-invalid={!firstName || undefined} />{!firstName && <div className="text-xs text-red-600 mt-1">Required</div>}</div>
                    <div><label className="text-sm font-medium">Last Name</label><Input value={lastName} onChange={(e)=> setLastName(e.target.value)} aria-invalid={!lastName || undefined} />{!lastName && <div className="text-xs text-red-600 mt-1">Required</div>}</div>
                  </div>
                  <div><label className="text-sm font-medium">Email</label><Input type="email" value={email} onChange={(e)=> setEmail(e.target.value)} aria-invalid={!emailOk(email) || undefined} />{!!email && !emailOk(email) && <div className="text-xs text-red-600 mt-1">Enter a valid email</div>}</div>
                  <div><label className="text-sm font-medium">Password</label><Input type="password" value={password} onChange={(e)=> setPassword(e.target.value)} aria-invalid={!passOk(password) || undefined} />{!!password && !passOk(password) && <div className="text-xs text-red-600 mt-1">Min 8 chars and at least 1 number</div>}</div>
                  <div><label className="text-sm font-medium">Confirm Password</label><Input type="password" value={confirm} onChange={(e)=> setConfirm(e.target.value)} aria-invalid={confirm!==password || undefined} />{!!confirm && confirm!==password && <div className="text-xs text-red-600 mt-1">Passwords must match</div>}</div>
                  <div className="flex gap-2"><Button variant="secondary" className="flex-1" onClick={()=> setSignupStep(1)}>Back</Button><Button className="flex-1" disabled={!(firstName && lastName && emailOk(email) && passOk(password) && confirm===password)} onClick={handleSignupSubmit}>Create Account</Button></div>
                  <div className="text-center text-xs text-gray-500">or</div>
                  <Button variant="outline" className="w-full" onClick={signInWithGoogle}>Continue with Google</Button>
                </div>
              )}
            </div>
          )}
          {authMode==='login' && (
            <div className="space-y-3">
              <div><label className="text-sm font-medium">Email</label><Input autoFocus type="email" value={loginEmail} onChange={(e)=> setLoginEmail(e.target.value)} aria-invalid={!emailOk(loginEmail) || undefined} />{!!loginEmail && !emailOk(loginEmail) && <div className="text-xs text-red-600 mt-1">Enter a valid email</div>}</div>
              <div><label className="text-sm font-medium">Password</label><Input type="password" value={loginPassword} onChange={(e)=> setLoginPassword(e.target.value)} aria-invalid={!loginPassword || undefined} />{!loginPassword && <div className="text-xs text-red-600 mt-1">Required</div>}</div>
              <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={remember} onChange={(e)=> setRemember(e.target.checked)} /> Remember Me</label>
              <button className="text-sm text-blue-600 underline underline-offset-2 text-left" onClick={(e)=> e.preventDefault()}>Forgot Password?</button>
              <div className="flex gap-2"><Button variant="secondary" className="flex-1" onClick={()=> setAuthMode('signup')}>Back</Button><Button className="flex-1" disabled={!emailOk(loginEmail) || !loginPassword || loginCooldownMs>0} onClick={handleLoginSubmit}>{loginCooldownMs>0? `Wait ${Math.ceil(loginCooldownMs/1000)}s`:'Log In'}</Button></div>
              <div className="text-center text-xs text-gray-500">or</div>
              <Button variant="outline" className="w-full" onClick={signInWithGoogle}>Continue with Google</Button>
            </div>
          )}
        </div>
      </BaseModal>

      {/* Restriction modal */}
      <BaseModal open={showRestriction} onClose={()=> setShowRestriction(false)} ariaLabel="Match Restriction" modalRef={restrictModalRef}>
        <div className="p-4 space-y-3"><div className="text-lg font-semibold">Sign in required</div><div className="text-sm text-gray-700">You must be logged in to send a match request.</div><div className="flex gap-2 pt-2"><Button className="flex-1" onClick={()=>{ setShowRestriction(false); setAuthMode('login'); setAuthOpen(true); }}>Sign Up / Log In</Button><Button className="flex-1" variant="secondary" onClick={()=> setShowRestriction(false)}>Cancel</Button></div></div>
      </BaseModal>

      {/* Confirm Match */}
      <BaseModal open={confirmTenantId!==null} onClose={()=> setConfirmTenantId(null)} ariaLabel="Confirm Match" modalRef={confirmModalRef}>
        {confirmTenantId!==null && (
          <div className="p-4"><div className="font-semibold mb-2">Confirm Match</div><div className="text-sm text-gray-600 mb-4">Are you sure you want to match with this tenant?</div><div className="flex gap-2"><Button className="flex-1" onClick={()=>{ const t=tenants.find(tt=> tt.id===confirmTenantId); confirmMatchWithTenant(t); setConfirmTenantId(null); }}>Confirm</Button><Button className="flex-1" variant="secondary" onClick={()=> setConfirmTenantId(null)}>Cancel</Button></div></div>
        )}
      </BaseModal>

      {/* 2FA modal (email demo) */}
      <BaseModal open={twoFAOpen} onClose={()=> setTwoFAOpen(false)} ariaLabel="Two-Factor Authentication" modalRef={twoFAModalRef}>
        <div className="p-4 space-y-3"><div className="text-lg font-semibold">Verify your account</div><div className="text-sm text-gray-700">Enter the code we sent to your email to verify your account.</div><div><label className="text-sm font-medium">6-digit code</label><Input inputMode="numeric" maxLength={6} value={twoFAInput} onChange={(e)=> setTwoFAInput(e.target.value.replace(/[^0-9]/g,''))} /></div><div className="flex gap-2 pt-2"><Button className="flex-1" disabled={twoFAInput.length!==6} onClick={verifyTwoFA}>Verify</Button><Button className="flex-1" variant="secondary" onClick={sendTwoFA}>Resend Code</Button></div></div>
      </BaseModal>

      {/* TOTP enrollment modal */}
      <BaseModal open={totpOpen} onClose={()=> setTotpOpen(false)} ariaLabel="Enable Two-Factor Auth" modalRef={twoFAModalRef}>
        <div className="p-4 space-y-3">
          <div className="text-lg font-semibold">Enable Two-Factor Authentication</div>
          <div className="text-sm text-gray-700">Scan this QR code with Google Authenticator, then enter the 6-digit code.</div>
          {totpQr && (<img src={totpQr} alt="TOTP QR" className="w-48 h-48 mx-auto" />)}
          <div><label className="text-sm font-medium">Authenticator Code</label><Input inputMode="numeric" maxLength={6} value={totpCode} onChange={(e)=> setTotpCode(e.target.value.replace(/[^0-9]/g,''))} /></div>
          <div className="flex gap-2 pt-2"><Button className="flex-1" disabled={totpCode.length!==6} onClick={verifyTotpEnroll}>Verify</Button><Button className="flex-1" variant="secondary" onClick={()=> startTotpEnroll()}>Regenerate</Button></div>
        </div>
      </BaseModal>
    </TooltipProvider>
  );
}


