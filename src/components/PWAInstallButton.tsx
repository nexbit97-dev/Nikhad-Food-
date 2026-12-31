import { useState } from 'react';
import { Check, Copy, Download, Share2, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'topbar' | 'menu' | 'footer';
}

export function PWAInstallButton({ variant = 'topbar' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);

  if (isInstalled) return null;

  const installUrl =
    typeof window !== 'undefined'
      ? window.location.origin
      : 'https://ais-pre-ocgqc5xfin4hywll24joo5-1062344582070.asia-northeast1.run.app';

  const handleClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (!ok) setShowGuide(true);
      return;
    }
    setShowGuide(true);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(installUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const buttonClass =
    variant === 'menu'
      ? 'w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-white bg-brand hover:bg-brand-dark transition-colors'
      : variant === 'footer'
      ? 'inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-accent text-white text-sm font-semibold hover:bg-accent-dark transition-colors whitespace-nowrap'
      : 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-white/15 text-white text-xs font-semibold hover:bg-white/25 transition-colors whitespace-nowrap';

  return (
    <>
      <button type="button" onClick={() => void handleClick()} className={buttonClass}>
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>অ্যাপ ইনস্টল</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-label="নিখাঁদ ফুড অ্যাপ ইনস্টল"
        >
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden text-slate-900">
            <div className="flex items-center justify-between px-5 py-4 bg-brand text-white">
              <div className="flex items-center gap-2.5">
                <img
                  src="/pwa-192x192.png"
                  alt="নিখাঁদ ফুড"
                  className="w-8 h-8 rounded-lg"
                />
                <div>
                  <h3 className="text-base font-bold leading-tight">নিখাঁদ ফুড অ্যাপ ইনস্টল</h3>
                  <p className="text-xs text-white/80">হোম স্ক্রিনে যোগ করুন</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="বন্ধ করুন"
                className="p-1.5 rounded-lg hover:bg-white/15"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-sm">
              {isIOS ? (
                <div className="bg-[#EFF6F1] rounded-xl p-4 space-y-2 text-slate-800">
                  <p className="font-bold text-brand flex items-center gap-1.5">
                    <Share2 className="w-4 h-4" />
                    iPhone / iPad (Safari):
                  </p>
                  <ol className="list-decimal list-inside space-y-1.5 text-slate-700">
                    <li>নিচের <strong>Share</strong> বাটনে ট্যাপ করুন।</li>
                    <li>নিচে স্ক্রল করে <strong>Add to Home Screen</strong> নির্বাচন করুন।</li>
                    <li>ডানপাশে <strong>Add</strong> বাটনে ট্যাপ করুন।</li>
                  </ol>
                </div>
              ) : (
                <div className="bg-[#EFF6F1] rounded-xl p-4 space-y-2 text-slate-800">
                  <p className="font-bold text-brand">Android / Chrome / Desktop:</p>
                  <ol className="list-decimal list-inside space-y-1.5 text-slate-700">
                    <li>ব্রাউজার মেনু (⋮) অথবা অ্যাড্রেস বারের <strong>Install App</strong> আইকনে ট্যাপ করুন।</li>
                    <li><strong>Add to Home screen / Install</strong> নির্বাচন করুন।</li>
                    <li>iPhone হলে Safari থেকে Share → Add to Home Screen চাপুন।</li>
                  </ol>
                </div>
              )}

              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-slate-600">সরাসরি ইনস্টল লিংক:</p>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={installUrl}
                    className="flex-1 h-10 px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-700 select-all"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className="h-10 px-3.5 rounded-xl bg-accent text-white text-xs font-semibold hover:bg-accent-dark flex items-center gap-1.5 shrink-0"
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'কপি হয়েছে' : 'কপি'}
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full h-11 rounded-xl border border-slate-200 text-slate-800 font-semibold hover:bg-slate-50"
              >
                ঠিক আছে
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
