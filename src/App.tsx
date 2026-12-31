import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { CartDrawer } from './components/CartDrawer';
import { MobileNav } from './components/MobileNav';
import { OfflineIndicator } from './components/OfflineIndicator';
import { Footer } from './components/Footer';
import { VoiceAssistant } from './components/VoiceAssistant';
import { StoreProvider, useStore } from './contexts/StoreContext';
import { HomePage } from './pages/HomePage';
import { CategoryPage } from './pages/CategoryPage';
import { ProductPage } from './pages/ProductPage';
import { CartPage } from './pages/CartPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { TrackOrderPage } from './pages/TrackOrderPage';
import { AccountPage } from './pages/AccountPage';
import { CombosPage, InfoPage, WishlistPage } from './pages/StoreUtilityPages';
import { AdminPage } from './pages/AdminPage';

function StoreShell() {
  const { route, toast } = useStore();

  const renderPage = () => {
    switch (route.page) {
      case 'home':
        return <HomePage />;
      case 'category':
        return (
          <CategoryPage
            mode="category"
            slug={route.slug}
            initialSubcategory={route.subcategory}
          />
        );
      case 'offers':
        return <CategoryPage mode="offers" />;
      case 'search':
        return <CategoryPage mode="search" searchQuery={route.query} />;
      case 'product':
        return <ProductPage productId={route.id} />;
      case 'cart':
        return <CartPage />;
      case 'checkout':
        return <CheckoutPage />;
      case 'track-order':
        return <TrackOrderPage initialOrderNumber={route.orderNumber} />;
      case 'account':
        return <AccountPage />;
      case 'wishlist':
        return <WishlistPage />;
      case 'combos':
        return <CombosPage />;
      case 'info':
        return <InfoPage slug={route.slug} />;
      case 'admin':
        return <AdminPage />;
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900 dark:bg-[#0D1511] dark:text-slate-100 transition-colors duration-200">
      <Header />
      <main className="flex-1">{renderPage()}</main>
      <Footer />
      <CartDrawer />
      <MobileNav />
      <VoiceAssistant />
      <OfflineIndicator />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-xl bg-brand text-white text-sm font-medium shadow-lg whitespace-nowrap"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StoreProvider>
        <StoreShell />
      </StoreProvider>
    </ErrorBoundary>
  );
}
