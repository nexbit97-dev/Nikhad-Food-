import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/usePWAInstall';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 lg:bottom-6 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-600 text-white px-3.5 py-2 text-xs font-semibold shadow-lg"
    >
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>অফলাইন মোড — সংরক্ষিত ডেটা দেখানো হচ্ছে</span>
    </div>
  );
}
