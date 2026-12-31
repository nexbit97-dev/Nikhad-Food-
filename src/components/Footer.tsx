import { Leaf, Mail, MapPin, Phone } from 'lucide-react';
import { useStore } from '../contexts/StoreContext';
import { buildWhatsAppUrl, safeExternalUrl } from '../lib/format';
import { PWAInstallButton } from './PWAInstallButton';

export function Footer() {
  const { navigate, settings, isAdmin } = useStore();

  return (
    <footer className="bg-brand-dark text-white/90 mt-14 pb-20 lg:pb-0">
      <div className="max-w-7xl mx-auto px-4 lg:px-6 py-12">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-8">
          {/* About & Contact */}
          <div className="lg:col-span-2 space-y-4">
            <button
              type="button"
              onClick={() => navigate({ page: 'home' })}
              className="flex items-center gap-2 text-white"
            >
              {settings.logoUrl ? (
                <img
                  src={settings.logoUrl}
                  alt={settings.brandName || 'নিখাঁদ ফুড'}
                  className="w-9 h-9 rounded-xl object-cover"
                />
              ) : (
                <span className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center">
                  <Leaf className="w-5 h-5" />
                </span>
              )}
              <span className="text-2xl font-bold tracking-tight">
                {settings.brandName || 'নিখাঁদ ফুড'}
              </span>
            </button>
            <p className="text-sm text-white/75 leading-relaxed max-w-sm">
              {settings.brandTagline ||
                'বাংলাদেশের অর্গানিক ও ঐতিহ্যবাহী খাদ্যপণ্যের অনলাইন শপ।'}
            </p>
            <div className="space-y-2 text-sm text-white/80">
              {settings.phone && (
                <p className="flex items-center gap-2 tabular-nums">
                  <Phone className="w-4 h-4 text-accent shrink-0" />
                  <span>{settings.phone}</span>
                </p>
              )}
              {settings.email && (
                <p className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-accent shrink-0" />
                  <span className="break-all">{settings.email}</span>
                </p>
              )}
              {settings.address && (
                <p className="flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-accent shrink-0 mt-0.5" />
                  <span>{settings.address}</span>
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs font-medium">
              <a
                href={buildWhatsAppUrl(settings.whatsapp)}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 transition-colors"
              >
                WhatsApp
              </a>
              {safeExternalUrl(settings.facebookUrl) && (
                <a
                  href={safeExternalUrl(settings.facebookUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 transition-colors"
                >
                  Facebook
                </a>
              )}
              {safeExternalUrl(settings.instagramUrl) && (
                <a
                  href={safeExternalUrl(settings.instagramUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 transition-colors"
                >
                  Instagram
                </a>
              )}
              {safeExternalUrl(settings.youtubeUrl) && (
                <a
                  href={safeExternalUrl(settings.youtubeUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 transition-colors"
                >
                  YouTube
                </a>
              )}
            </div>
            <div className="pt-2">
              <PWAInstallButton variant="footer" />
            </div>
          </div>

          {/* Information */}
          <div>
            <h3 className="text-sm font-bold text-white mb-3">তথ্য (Information)</h3>
            <ul className="space-y-2 text-sm text-white/75">
              <li>
                <button onClick={() => navigate({ page: 'info', slug: 'about' })} className="hover:text-white transition-colors">
                  আমাদের সম্পর্কে (About)
                </button>
              </li>
              <li>
                <button onClick={() => navigate({ page: 'info', slug: 'contact' })} className="hover:text-white transition-colors">
                  যোগাযোগ (Contact)
                </button>
              </li>
              <li>
                <button onClick={() => navigate({ page: 'info', slug: 'faq' })} className="hover:text-white transition-colors">
                  সাধারণ জিজ্ঞাসা (FAQ)
                </button>
              </li>
              <li>
                <button onClick={() => navigate({ page: 'info', slug: 'how-to-order' })} className="hover:text-white transition-colors">
                  কীভাবে অর্ডার করবেন
                </button>
              </li>
              {isAdmin && (
                <li>
                  <button onClick={() => navigate({ page: 'admin' })} className="text-accent font-semibold hover:underline">
                    Admin Panel
                  </button>
                </li>
              )}
            </ul>
          </div>

          {/* Shop By */}
          <div>
            <h3 className="text-sm font-bold text-white mb-3">কেনাকাটা (Shop By)</h3>
            <ul className="space-y-2 text-sm text-white/75">
              <li>
                <button onClick={() => navigate({ page: 'offers' })} className="hover:text-white transition-colors">
                  অফার জোন (Offer Zone)
                </button>
              </li>
              <li>
                <button onClick={() => navigate({ page: 'combos' })} className="hover:text-white transition-colors">
                  কম্বো প্যাক (Combos)
                </button>
              </li>
              <li>
                <button onClick={() => navigate({ page: 'category', slug: 'honey' })} className="hover:text-white transition-colors">
                  মধু (Honey)
                </button>
              </li>
              <li>
                <button onClick={() => navigate({ page: 'category', slug: 'dates' })} className="hover:text-white transition-colors">
                  খেজুর (Dates)
                </button>
              </li>
              <li>
                <button onClick={() => navigate({ page: 'category', slug: 'oil-ghee' })} className="hover:text-white transition-colors">
                  তেল ও ঘি (Oil & Ghee)
                </button>
              </li>
            </ul>
          </div>

          {/* Support & Policies */}
          <div>
            <h3 className="text-sm font-bold text-white mb-3">সাপোর্ট ও নীতিমালা</h3>
            <ul className="space-y-2 text-sm text-white/75">
              <li>
                <button onClick={() => navigate({ page: 'track-order' })} className="hover:text-white transition-colors">
                  অর্ডার ট্র্যাকিং
                </button>
              </li>
              <li>
                <button onClick={() => navigate({ page: 'info', slug: 'shipping' })} className="hover:text-white transition-colors">
                  শিপিং নীতিমালা
                </button>
              </li>
              <li>
                <button onClick={() => navigate({ page: 'info', slug: 'refund' })} className="hover:text-white transition-colors">
                  রিফান্ড নীতিমালা
                </button>
              </li>
              <li>
                <button onClick={() => navigate({ page: 'info', slug: 'exchange' })} className="hover:text-white transition-colors">
                  এক্সচেঞ্জ নীতিমালা
                </button>
              </li>
              <li>
                <button onClick={() => navigate({ page: 'info', slug: 'privacy' })} className="hover:text-white transition-colors">
                  গোপনীয়তা নীতি (Privacy)
                </button>
              </li>
              <li>
                <button onClick={() => navigate({ page: 'info', slug: 'terms' })} className="hover:text-white transition-colors">
                  শর্তাবলি (Terms)
                </button>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom bar with payment badges */}
        <div className="mt-10 pt-6 border-t border-white/15 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-xs text-white/65">
            © {new Date().getFullYear()} {settings.copyrightText || `${settings.brandName || 'নিখাঁদ ফুড'}. সর্বস্বত্ব সংরক্ষিত।`}
          </p>
          <div className="flex items-center gap-2 text-xs font-semibold">
            <span className="px-3 py-1 rounded-md bg-white text-brand">Cash on Delivery</span>
            <span className="px-3 py-1 rounded-md bg-[#E2136E] text-white">bKash</span>
            <span className="px-3 py-1 rounded-md bg-[#F6921E] text-white">Nagad</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
