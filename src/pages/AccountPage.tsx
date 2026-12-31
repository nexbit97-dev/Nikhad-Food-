import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Eye,
  EyeOff,
  Headphones,
  Heart,
  Leaf,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  Mail,
  MessageSquareText,
  Moon,
  Radar,
  Shield,
  ShoppingBag,
  Sun,
  Tag,
  Trash2,
  Truck,
  User,
} from 'lucide-react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth';
import { useStore } from '../contexts/StoreContext';
import { auth } from '../lib/firebase';
import {
  formatBdt,
  formatOrderDate,
  orderStatusClass,
  orderStatusLabelBn,
  safeImageUrl,
} from '../lib/format';
import { fetchUserOrders, fetchUserProfile, upsertUserProfile } from '../lib/storeService';
import { Order } from '../types';

function resizeAvatarToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('ছবি পড়া যায়নি'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('বৈধ ছবি নির্বাচন করুন'));
      img.onload = () => {
        const size = 160;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('ছবি প্রসেস করা যায়নি'));
          return;
        }
        const side = Math.min(img.width, img.height);
        const sx = (img.width - side) / 2;
        const sy = (img.height - side) / 2;
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function mapFirebaseAuthErrorBn(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  switch (code) {
    case 'auth/operation-not-allowed':
      return 'এই লগইন পদ্ধতিটি এখনো Firebase Console-এ চালু করা হয়নি। আপাতত Google দিয়ে সাইন ইন করুন।';
    case 'auth/invalid-email':
      return 'সঠিক ইমেইল ঠিকানা লিখুন।';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'ইমেইল বা পাসওয়ার্ড সঠিক নয়।';
    case 'auth/email-already-in-use':
      return 'এই ইমেইল দিয়ে আগেই একটি অ্যাকাউন্ট খোলা হয়েছে।';
    case 'auth/weak-password':
      return 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।';
    case 'auth/too-many-requests':
      return 'অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।';
    case 'auth/unauthorized-domain':
      return 'এই ডোমেইনটি Firebase Console → Authentication → Authorized domains-এ যুক্ত নেই।';
    default:
      return 'সাইন ইন সম্পন্ন করা যায়নি। অনুগ্রহ করে Google দিয়ে চেষ্টা করুন।';
  }
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

export function AccountPage() {
  const {
    user,
    userProfile,
    setUserProfile,
    authReady,
    isAdmin,
    settings,
    signInGoogle,
    signOutUser,
    navigate,
    showToast,
    theme,
    toggleTheme,
  } = useStore();

  const brandName = settings.brandName || 'নিখাঁদ ফুড';
  const safeBrandLogo = safeImageUrl(settings.logoUrl);

  // Auth screen state (Profile Hub vs dedicated Sign In / Sign Up screen)
  const [showAuthScreen, setShowAuthScreen] = useState(false);
  const [isSignUp, setIsSignUp] = useState(false);
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [signupName, setSignupName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authNotice, setAuthNotice] = useState<{ type: 'error' | 'info'; text: string } | null>(null);

  // Signed-in profile & orders state
  const [orders, setOrders] = useState<Order[]>([]);
  const [displayName, setDisplayName] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const profileSectionRef = useRef<HTMLFormElement | null>(null);
  const ordersSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!authReady || !user) {
      setOrders([]);
      return;
    }
    setShowAuthScreen(false);
    setAuthNotice(null);
    void fetchUserOrders(user.uid).then(setOrders).catch(console.warn);
    void fetchUserProfile(user.uid).then((prof) => {
      if (prof) {
        setDisplayName(prof.displayName || user.displayName || '');
        setPhotoUrl(prof.photoUrl || '');
        setPhone(prof.phone || user.phoneNumber || '');
        setAddress(prof.address || '');
        setUserProfile(prof);
      } else {
        setDisplayName(user.displayName || '');
        setPhotoUrl(user.photoURL || '');
        setPhone(user.phoneNumber || '');
      }
    });
  }, [authReady, user, setUserProfile]);

  const openSignIn = (startSignUp = false) => {
    setAuthNotice(null);
    setIsSignUp(startSignUp);
    setShowAuthScreen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = emailInput.trim();
    if (!email || !passwordInput) {
      setAuthNotice({ type: 'error', text: 'ইমেইল এবং পাসওয়ার্ড লিখুন।' });
      return;
    }
    if (isSignUp && passwordInput.length < 6) {
      setAuthNotice({ type: 'error', text: 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' });
      return;
    }
    setAuthBusy(true);
    setAuthNotice(null);
    try {
      if (isSignUp) {
        const cred = await createUserWithEmailAndPassword(auth, email, passwordInput);
        if (signupName.trim()) {
          await updateProfile(cred.user, { displayName: signupName.trim().slice(0, 120) });
        }
        sendEmailVerification(cred.user).catch(() => undefined);
        showToast('অ্যাকাউন্ট তৈরি হয়েছে! ইমেইলে ভেরিফিকেশন লিংক পাঠানো হয়েছে।');
      } else {
        await signInWithEmailAndPassword(auth, email, passwordInput);
        showToast('সফলভাবে সাইন ইন হয়েছে');
      }
    } catch (err) {
      setAuthNotice({ type: 'error', text: mapFirebaseAuthErrorBn(err) });
    } finally {
      setAuthBusy(false);
    }
  };

  const handlePasswordReset = async () => {
    const email = emailInput.trim();
    if (!email) {
      setAuthNotice({
        type: 'info',
        text: 'রিসেট লিংক পেতে আগে উপরের ঘরে আপনার ইমেইল লিখুন।',
      });
      return;
    }
    setAuthBusy(true);
    setAuthNotice(null);
    try {
      await sendPasswordResetEmail(auth, email);
      setAuthNotice({
        type: 'info',
        text: 'আপনার ইমেইলে পাসওয়ার্ড রিসেট লিংক পাঠানো হয়েছে।',
      });
    } catch (err) {
      setAuthNotice({ type: 'error', text: mapFirebaseAuthErrorBn(err) });
    } finally {
      setAuthBusy(false);
    }
  };

  const quickActions = [
    {
      label: 'অর্ডার',
      icon: ShoppingBag,
      onClick: () => {
        if (!user) openSignIn();
        else ordersSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
      },
    },
    {
      label: 'উইশলিস্ট',
      icon: Heart,
      onClick: () => navigate({ page: 'wishlist' }),
    },
    {
      label: 'ঠিকানা',
      icon: Truck,
      onClick: () => {
        if (!user) openSignIn();
        else profileSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
      },
    },
    {
      label: 'কুপন',
      icon: Tag,
      onClick: () => navigate({ page: 'offers' }),
    },
    {
      label: 'অর্ডার ট্র্যাক',
      icon: Radar,
      onClick: () => navigate({ page: 'track-order' }),
    },
    {
      label: 'সাপোর্ট',
      icon: Headphones,
      onClick: () => navigate({ page: 'info', slug: 'contact' }),
    },
    {
      label: 'পেমেন্ট',
      icon: CreditCard,
      onClick: () => navigate({ page: 'info', slug: 'how-to-order' }),
    },
    {
      label: 'জিজ্ঞাসা',
      icon: MessageSquareText,
      onClick: () => navigate({ page: 'info', slug: 'faq' }),
    },
  ];

  if (!authReady) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center text-sm text-slate-500">
        লোড হচ্ছে...
      </div>
    );
  }

  // ---- Dedicated Sign In / Sign Up Screen (matching screenshot 2) ----
  if (!user && showAuthScreen) {
    return (
      <div className="min-h-[calc(100vh-140px)] bg-gradient-to-b from-[#EFF6F1] via-white to-white px-4 py-6 sm:py-10">
        <div className="max-w-md mx-auto">
          <button
            type="button"
            onClick={() => {
              setShowAuthScreen(false);
              setAuthNotice(null);
            }}
            aria-label="প্রোফাইল পেজে ফিরে যান"
            className="w-10 h-10 rounded-full hover:bg-white/80 flex items-center justify-center text-slate-800 transition-colors"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>

          {/* Brand emblem & welcome copy */}
          <div className="flex flex-col items-center text-center mt-2 mb-7">
            <div className="px-5 py-3 rounded-2xl bg-white border border-slate-100 shadow-xs flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-brand/10 text-brand flex items-center justify-center overflow-hidden shrink-0">
                {safeBrandLogo ? (
                  <img src={safeBrandLogo} alt={brandName} className="w-full h-full object-cover" />
                ) : (
                  <Leaf className="w-6 h-6 text-accent" strokeWidth={2} />
                )}
              </div>
              <span className="text-lg font-extrabold tracking-tight text-accent leading-tight">
                {brandName}
              </span>
            </div>

            <h1 className="text-2xl sm:text-[28px] font-bold text-slate-900 mt-6">
              {isSignUp ? 'নতুন অ্যাকাউন্ট খুলুন' : 'আবার স্বাগতম!'}
            </h1>
            <p className="text-sm text-slate-500 mt-1.5">
              {isSignUp
                ? 'সহজে অর্ডার ও ট্র্যাক করতে অ্যাকাউন্ট তৈরি করুন'
                : 'কেনাকাটা চালিয়ে যেতে সাইন ইন করুন'}
            </p>
          </div>

          {/* Auth Card */}
          <div className="bg-white rounded-3xl border border-slate-100 shadow-lg shadow-slate-200/60 p-5 sm:p-6 space-y-5">
            <div className="grid grid-cols-2 bg-slate-100 p-1 rounded-2xl">
              <button
                type="button"
                onClick={() => {
                  setIsSignUp(false);
                  setAuthNotice(null);
                }}
                className={`h-11 rounded-xl text-sm font-semibold transition-all ${
                  !isSignUp
                    ? 'bg-brand text-white shadow-sm'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                সাইন ইন
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsSignUp(true);
                  setAuthNotice(null);
                }}
                className={`h-11 rounded-xl text-sm font-semibold transition-all ${
                  isSignUp
                    ? 'bg-brand text-white shadow-sm'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                সাইন আপ
              </button>
            </div>

            {authNotice && (
              <div
                className={`rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed border ${
                  authNotice.type === 'error'
                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                    : 'bg-brand-soft text-brand border-brand/20'
                }`}
              >
                {authNotice.text}
              </div>
            )}

            {/* Email & Password Form */}
            <form onSubmit={handlePasswordSubmit} className="space-y-3.5">
              {isSignUp && (
                <div className="relative">
                  <User className="w-4.5 h-4.5 text-brand absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    maxLength={120}
                    autoComplete="name"
                    value={signupName}
                    onChange={(e) => setSignupName(e.target.value)}
                    placeholder="আপনার পুরো নাম"
                    className="w-full h-12 pl-11 pr-4 rounded-2xl border border-slate-200 bg-slate-50/60 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-brand"
                  />
                </div>
              )}

              <div className="relative">
                <Mail className="w-4.5 h-4.5 text-brand absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="ইমেইল ঠিকানা"
                  className="w-full h-12 pl-11 pr-4 rounded-2xl border border-slate-200 bg-slate-50/60 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-brand"
                />
              </div>

              <div className="relative">
                <Lock className="w-4.5 h-4.5 text-brand absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete={isSignUp ? 'new-password' : 'current-password'}
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder={isSignUp ? 'পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)' : 'পাসওয়ার্ড'}
                  className="w-full h-12 pl-11 pr-11 rounded-2xl border border-slate-200 bg-slate-50/60 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-brand"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                  className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 absolute right-1.5 top-1/2 -translate-y-1/2"
                >
                  {showPassword ? <EyeOff className="w-4.5 h-4.5" /> : <Eye className="w-4.5 h-4.5" />}
                </button>
              </div>

              {!isSignUp && (
                <div className="text-right">
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void handlePasswordReset()}
                    className="text-xs font-medium text-brand hover:underline"
                  >
                    পাসওয়ার্ড ভুলে গেছেন?
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={authBusy}
                className="w-full h-12 rounded-2xl bg-brand hover:bg-brand-dark disabled:opacity-60 text-white text-sm font-semibold shadow-sm transition-colors flex items-center justify-center gap-2"
              >
                {authBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{isSignUp ? 'অ্যাকাউন্ট তৈরি করুন' : 'সাইন ইন'}</span>
              </button>
            </form>

            {/* Divider */}
            <div className="flex items-center gap-3 text-xs text-slate-500">
              <span className="h-px flex-1 bg-slate-200" />
              <span>অথবা লগইন করুন</span>
              <span className="h-px flex-1 bg-slate-200" />
            </div>

            {/* Google Sign-In Button */}
            <button
              type="button"
              disabled={authBusy}
              onClick={() => void signInGoogle()}
              className="w-full h-12 rounded-2xl bg-white border border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-slate-800 text-sm font-semibold transition-colors flex items-center justify-center gap-3 shadow-xs disabled:opacity-60"
            >
              <GoogleIcon />
              <span>Google</span>
            </button>
          </div>

          <p className="text-center text-sm text-slate-500 mt-6">
            {isSignUp ? 'আগে থেকেই অ্যাকাউন্ট আছে?' : 'অ্যাকাউন্ট নেই?'}{' '}
            <button
              type="button"
              onClick={() => {
                setIsSignUp((v) => !v);
                setAuthNotice(null);
              }}
              className="font-bold text-brand hover:underline"
            >
              {isSignUp ? 'সাইন ইন' : 'সাইন আপ করুন'}
            </button>
          </p>
        </div>
      </div>
    );
  }

  // ---- Signed-out Profile Hub (matching screenshot 1) ----
  if (!user) {
    return (
      <div className="bg-[#F6F7F8] min-h-[calc(100vh-120px)] pb-12">
        {/* Dotted Hero Banner */}
        <section className="relative bg-gradient-to-br from-brand-dark via-brand to-[#1F6F3E] text-white overflow-hidden">
          <div
            aria-hidden="true"
            className="absolute inset-0 opacity-30 [background-image:radial-gradient(rgba(255,255,255,0.45)_1.6px,transparent_1.6px)] [background-size:32px_32px]"
          />
          <div className="relative max-w-2xl mx-auto px-5 pt-10 pb-14 sm:pt-12 sm:pb-16">
            <h1 className="text-2xl sm:text-3xl font-bold leading-snug max-w-[18ch]">
              সেরা অভিজ্ঞতা পেতে সাইন ইন করুন
            </h1>
            <p className="text-xs sm:text-sm text-white/80 mt-2 max-w-[36ch]">
              দ্রুত অর্ডার, ঠিকানা সংরক্ষণ ও সব অর্ডারের আপডেট এক জায়গায় পান।
            </p>
            <button
              type="button"
              onClick={() => openSignIn(false)}
              className="mt-6 h-12 px-7 rounded-2xl bg-accent hover:bg-accent-dark text-white text-sm font-bold shadow-lg shadow-black/15 inline-flex items-center gap-2 transition-colors"
            >
              <LogIn className="w-4.5 h-4.5" />
              <span>সাইন ইন</span>
            </button>
          </div>
        </section>

        <div className="max-w-2xl mx-auto px-4 -mt-6 relative space-y-4">
          {/* Quick Actions 4x2 Card */}
          <section className="bg-white rounded-3xl border border-slate-100 shadow-sm p-5">
            <h2 className="text-base font-bold text-slate-900 mb-4">দ্রুত কাজসমূহ</h2>
            <div className="grid grid-cols-4 gap-2.5 sm:gap-3">
              {quickActions.map((action) => {
                const Icon = action.icon;
                return (
                  <button
                    key={action.label}
                    type="button"
                    onClick={action.onClick}
                    className="group rounded-2xl bg-slate-50/90 hover:bg-brand-soft border border-slate-100/80 hover:border-brand/20 py-3.5 px-1.5 flex flex-col items-center gap-2 transition-colors"
                  >
                    <span className="w-11 h-11 rounded-full bg-white shadow-xs flex items-center justify-center text-brand group-hover:scale-105 transition-transform">
                      <Icon className="w-5 h-5" strokeWidth={1.9} />
                    </span>
                    <span className="text-[11px] sm:text-xs font-medium text-slate-700 leading-tight text-center">
                      {action.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Account & Security Card */}
          <section className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
            <div className="px-5 pt-4 pb-2.5 border-b border-slate-100">
              <h2 className="text-sm font-bold text-brand">অ্যাকাউন্ট ও নিরাপত্তা</h2>
            </div>
            <button
              type="button"
              onClick={() => openSignIn(false)}
              className="w-full px-5 py-4 flex items-center gap-3.5 hover:bg-slate-50 transition-colors text-left"
            >
              <span className="w-10 h-10 rounded-xl bg-brand-soft text-brand flex items-center justify-center shrink-0">
                <User className="w-5 h-5" />
              </span>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-slate-900">ব্যক্তিগত তথ্য</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  আপনার প্রোফাইল ও ঠিকানা পরিচালনা করুন
                </p>
              </div>
              <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
            </button>
          </section>

          {/* App Settings Card */}
          <section className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
            <div className="px-5 pt-4 pb-2.5 border-b border-slate-100">
              <h2 className="text-sm font-bold text-brand">অ্যাপ সেটিংস</h2>
            </div>
            <div className="px-5 py-4 flex items-center justify-between gap-3.5">
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="w-10 h-10 rounded-xl bg-brand-soft text-brand flex items-center justify-center shrink-0">
                  {theme === 'dark' ? (
                    <Moon className="w-5 h-5" />
                  ) : (
                    <Sun className="w-5 h-5 text-accent" />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900">
                    {theme === 'dark' ? 'ডার্ক মোড' : 'লাইট মোড'}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {theme === 'dark'
                      ? 'চোখের আরামের জন্য গাঢ় থিম চালু আছে'
                      : 'উজ্জ্বল ও পরিষ্কার থিম চালু আছে'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={theme === 'dark'}
                aria-label="ডার্ক মোড পরিবর্তন করুন"
                onClick={toggleTheme}
                className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${
                  theme === 'dark' ? 'bg-brand' : 'bg-slate-200'
                }`}
              >
                <span
                  className={`absolute top-1 left-1 w-5 h-5 rounded-full keep-light bg-white shadow-sm transition-transform flex items-center justify-center ${
                    theme === 'dark' ? 'translate-x-5' : 'translate-x-0'
                  }`}
                >
                  {theme === 'dark' ? (
                    <Moon className="w-3 h-3 text-[#14532D]" />
                  ) : (
                    <Sun className="w-3 h-3 text-accent" />
                  )}
                </span>
              </button>
            </div>
          </section>
        </div>
      </div>
    );
  }

  // ---- Signed-in Profile Hub & Order History ----
  const shownName = userProfile?.displayName || displayName || user.displayName || 'Customer';
  const shownPhoto = safeImageUrl(photoUrl || userProfile?.photoUrl || '');

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('অনুগ্রহ করে একটি ছবির ফাইল বেছে নিন');
      return;
    }
    setUploadingPhoto(true);
    try {
      const dataUrl = await resizeAvatarToDataUrl(file);
      if (dataUrl.length > 58000) {
        showToast('ছবিটি অনেক বড়, অন্য একটি ছবি চেষ্টা করুন');
        return;
      }
      setPhotoUrl(dataUrl);
      showToast('ছবি প্রস্তুত! সংরক্ষণ করতে নিচের বাটনে ক্লিক করুন।');
    } catch (err) {
      console.error(err);
      showToast('ছবিটি প্রসেস করা যায়নি');
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = displayName.trim();
    if (!cleanName) {
      showToast('অনুগ্রহ করে আপনার নাম লিখুন');
      return;
    }
    if (photoUrl.trim().length > 60000) {
      showToast('ছবির URL বা সাইজ অনুমোদিত সীমার চেয়ে বড়');
      return;
    }
    setSaving(true);
    try {
      const saved = await upsertUserProfile({
        uid: user.uid,
        displayName: cleanName,
        email: user.email || '',
        phone: phone.trim(),
        address: address.trim(),
        photoUrl: photoUrl.trim(),
      });
      setUserProfile(saved);
      showToast('প্রোফাইল নাম, ছবি ও তথ্য সংরক্ষিত হয়েছে!');
    } catch (err) {
      console.error(err);
      showToast('সংরক্ষণ করা যায়নি');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-[#F6F7F8] min-h-[calc(100vh-120px)] pb-12">
      {/* Signed-in Hero Banner */}
      <section className="relative bg-gradient-to-br from-brand-dark via-brand to-[#1F6F3E] text-white overflow-hidden">
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-25 [background-image:radial-gradient(rgba(255,255,255,0.45)_1.6px,transparent_1.6px)] [background-size:32px_32px]"
        />
        <div className="relative max-w-5xl mx-auto px-4 lg:px-6 pt-8 pb-14 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-15 h-15 rounded-full bg-white/15 border-2 border-white/40 flex items-center justify-center font-bold text-xl overflow-hidden shrink-0">
              {shownPhoto ? (
                <img src={shownPhoto} alt={shownName} className="w-full h-full object-cover" />
              ) : (
                (shownName || user.email || user.phoneNumber || 'U')[0].toUpperCase()
              )}
            </div>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-bold truncate">{shownName}</h1>
              <p className="text-xs text-white/80 truncate">
                {user.email || user.phoneNumber || ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && (
              <button
                type="button"
                onClick={() => navigate({ page: 'admin' })}
                className="h-10 px-4 rounded-xl bg-accent hover:bg-accent-dark text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 shadow-sm"
              >
                <Shield className="w-4 h-4" />
                <span>Admin Panel</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="h-10 px-4 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5"
            >
              <LogOut className="w-4 h-4" />
              <span>সাইন আউট</span>
            </button>
          </div>
        </div>
      </section>

      <div className="max-w-5xl mx-auto px-3 sm:px-4 lg:px-6 -mt-6 relative space-y-5">
        {/* Quick Actions Card */}
        <section className="bg-white rounded-3xl border border-slate-100 shadow-sm p-5">
          <h2 className="text-base font-bold text-slate-900 mb-3.5">দ্রুত কাজসমূহ</h2>
          <div className="grid grid-cols-4 lg:grid-cols-8 gap-2.5">
            {quickActions.map((action) => {
              const Icon = action.icon;
              return (
                <button
                  key={action.label}
                  type="button"
                  onClick={action.onClick}
                  className="group rounded-2xl bg-slate-50 hover:bg-brand-soft border border-slate-100 hover:border-brand/20 py-3 px-1.5 flex flex-col items-center gap-1.5 transition-colors"
                >
                  <span className="w-10 h-10 rounded-full bg-white shadow-xs flex items-center justify-center text-brand group-hover:scale-105 transition-transform">
                    <Icon className="w-4.5 h-4.5" strokeWidth={1.9} />
                  </span>
                  <span className="text-[11px] font-medium text-slate-700 leading-tight text-center">
                    {action.label}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <form
            ref={profileSectionRef}
            onSubmit={handleSaveProfile}
            className="bg-white border border-slate-100 rounded-3xl shadow-sm p-5 space-y-4 h-fit"
          >
            <h2 className="text-base font-bold text-brand">ব্যক্তিগত তথ্য</h2>

            {/* Avatar Upload & Preview */}
            <div className="flex items-center gap-4">
              <div className="relative shrink-0">
                <div className="w-16 h-16 rounded-full bg-brand text-white flex items-center justify-center font-bold text-xl overflow-hidden border border-slate-200">
                  {safeImageUrl(photoUrl) ? (
                    <img
                      src={safeImageUrl(photoUrl)}
                      alt={displayName || 'Avatar'}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    (displayName || user.email || user.phoneNumber || 'U')[0].toUpperCase()
                  )}
                </div>
                <button
                  type="button"
                  disabled={uploadingPhoto}
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="প্রোফাইল ছবি আপলোড করুন"
                  className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-accent text-white flex items-center justify-center shadow-sm hover:bg-accent-dark"
                >
                  <Camera className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="space-y-1.5 flex-1 min-w-0">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handlePhotoSelect(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingPhoto}
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full h-9 px-3 rounded-xl border border-brand/30 bg-brand-soft text-brand text-xs font-semibold hover:bg-brand/10 disabled:opacity-50"
                >
                  {uploadingPhoto ? 'প্রসেস হচ্ছে...' : 'গ্যালারি থেকে ছবি বাছুন'}
                </button>
                {photoUrl && (
                  <button
                    type="button"
                    onClick={() => setPhotoUrl('')}
                    className="text-[11px] font-medium text-rose-600 hover:underline flex items-center gap-1"
                  >
                    <Trash2 className="w-3 h-3" />
                    ছবি সরান
                  </button>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="acc-name" className="text-xs font-medium text-slate-600 block mb-1">
                আপনার নাম (Profile Name) *
              </label>
              <input
                id="acc-name"
                type="text"
                required
                maxLength={120}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="আপনার পছন্দের নাম লিখুন"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-brand"
              />
            </div>

            <div>
              <label htmlFor="acc-photo-url" className="text-xs font-medium text-slate-600 block mb-1">
                অথবা ছবির লিংক (URL — ঐচ্ছিক)
              </label>
              <input
                id="acc-photo-url"
                type="text"
                value={photoUrl.startsWith('data:') ? '' : photoUrl}
                onChange={(e) => setPhotoUrl(e.target.value)}
                placeholder={photoUrl.startsWith('data:') ? 'গ্যালারি ছবি নির্বাচিত আছে' : 'https://...'}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-brand"
              />
            </div>

            <div>
              <label htmlFor="acc-phone" className="text-xs font-medium text-slate-600 block mb-1">
                মোবাইল নম্বর
              </label>
              <input
                id="acc-phone"
                type="tel"
                maxLength={20}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-brand"
              />
            </div>
            <div>
              <label htmlFor="acc-address" className="text-xs font-medium text-slate-600 block mb-1">
                সংরক্ষিত ঠিকানা
              </label>
              <textarea
                id="acc-address"
                rows={3}
                maxLength={500}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full p-3 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-brand"
              />
            </div>
            <button
              type="submit"
              disabled={saving || uploadingPhoto}
              className="w-full h-10 rounded-xl bg-brand text-white text-sm font-semibold hover:bg-brand-dark disabled:opacity-50"
            >
              {saving ? 'সংরক্ষণ হচ্ছে...' : 'প্রোফাইল সংরক্ষণ করুন'}
            </button>
          </form>

          <section
            ref={ordersSectionRef}
            className="lg:col-span-2 bg-white border border-slate-100 rounded-3xl shadow-sm p-5"
          >
            <h2 className="text-base font-bold text-slate-900 mb-4">
              আমার অর্ডারসমূহ ({orders.length})
            </h2>
            {orders.length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">
                এখনো কোনো অর্ডার পাওয়া যায়নি।
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {orders.map((ord) => (
                  <div
                    key={ord.id}
                    className="py-3.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-bold text-slate-900 tabular-nums">
                        {ord.orderNumber}
                      </p>
                      <p className="text-xs text-slate-500">
                        {formatOrderDate(ord.createdAt)} · {ord.items.length}টি আইটেম
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-bold text-brand tabular-nums">
                        {formatBdt(ord.total)}
                      </span>
                      <span
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${orderStatusClass(
                          ord.status
                        )}`}
                      >
                        {orderStatusLabelBn(ord.status)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* App Settings Card */}
        <section className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
          <div className="px-5 pt-4 pb-2.5 border-b border-slate-100">
            <h2 className="text-sm font-bold text-brand">অ্যাপ সেটিংস</h2>
          </div>
          <div className="px-5 py-4 flex items-center justify-between gap-3.5">
            <div className="flex items-center gap-3.5 min-w-0">
              <span className="w-10 h-10 rounded-xl bg-brand-soft text-brand flex items-center justify-center shrink-0">
                {theme === 'dark' ? (
                  <Moon className="w-5 h-5" />
                ) : (
                  <Sun className="w-5 h-5 text-accent" />
                )}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900">
                  {theme === 'dark' ? 'ডার্ক মোড' : 'লাইট মোড'}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  {theme === 'dark'
                    ? 'চোখের আরামের জন্য গাঢ় থিম চালু আছে'
                    : 'উজ্জ্বল ও পরিষ্কার থিম চালু আছে'}
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={theme === 'dark'}
              aria-label="ডার্ক মোড পরিবর্তন করুন"
              onClick={toggleTheme}
              className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${
                theme === 'dark' ? 'bg-brand' : 'bg-slate-200'
              }`}
            >
              <span
                className={`absolute top-1 left-1 w-5 h-5 rounded-full keep-light bg-white shadow-sm transition-transform flex items-center justify-center ${
                  theme === 'dark' ? 'translate-x-5' : 'translate-x-0'
                }`}
              >
                {theme === 'dark' ? (
                  <Moon className="w-3 h-3 text-[#14532D]" />
                ) : (
                  <Sun className="w-3 h-3 text-accent" />
                )}
              </span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
