import React, { useState } from 'react';
import { CheckCircle2, Copy, MessageCircle, Tag } from 'lucide-react';
import { useStore } from '../contexts/StoreContext';
import {
  buildWhatsAppOrderMessage,
  buildWhatsAppUrl,
  formatBdt,
  deliveryAreaLabel,
  normalizeWhatsAppNumber,
  paymentMethodLabel,
  WhatsAppOrderSummaryInput,
} from '../lib/format';
import { lookupCoupon, placeOrderAtomic } from '../lib/storeService';
import { Coupon, DeliveryArea, PaymentMethod } from '../types';

export function CheckoutPage() {
  const { cart, cartSubtotal, settings, clearCart, navigate, user, userProfile, showToast } = useStore();

  const [customerName, setCustomerName] = useState(
    userProfile?.displayName || user?.displayName || ''
  );
  const [phone, setPhone] = useState(userProfile?.phone || '');
  const [address, setAddress] = useState(userProfile?.address || '');
  const [deliveryArea, setDeliveryArea] = useState<DeliveryArea>('inside_dhaka');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cod');
  const [paymentPhone, setPaymentPhone] = useState('');
  const [transactionId, setTransactionId] = useState('');

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [couponMsg, setCouponMsg] = useState<string | null>(null);
  const [checkingCoupon, setCheckingCoupon] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<WhatsAppOrderSummaryInput | null>(null);

  const deliveryCharge =
    deliveryArea === 'inside_dhaka'
      ? settings.insideDhakaCharge
      : settings.outsideDhakaCharge;

  const discountAmount = appliedCoupon
    ? appliedCoupon.discountType === 'flat'
      ? Math.min(appliedCoupon.value, cartSubtotal)
      : Math.min(cartSubtotal, Math.round((cartSubtotal * appliedCoupon.value) / 100))
    : 0;

  const total = Math.max(0, cartSubtotal - discountAmount + deliveryCharge);

  const handleApplyCoupon = async () => {
    const code = couponInput.trim();
    if (!code) return;
    setCheckingCoupon(true);
    setCouponMsg(null);
    try {
      const coupon = await lookupCoupon(code);
      if (!coupon || !coupon.active) {
        setAppliedCoupon(null);
        setCouponMsg('কুপন কোডটি সঠিক নয় বা মেয়াদোত্তীর্ণ।');
        return;
      }
      if (cartSubtotal < coupon.minOrder) {
        setAppliedCoupon(null);
        setCouponMsg(
          `এই কুপন ব্যবহারের জন্য ন্যূনতম ${formatBdt(coupon.minOrder)} টাকার অর্ডার প্রয়োজন।`
        );
        return;
      }
      setAppliedCoupon(coupon);
      setCouponMsg(
        `কুপন “${coupon.code}” প্রয়োগ হয়েছে (${
          coupon.discountType === 'flat' ? formatBdt(coupon.value) : `${coupon.value}%`
        } ছাড়)।`
      );
    } finally {
      setCheckingCoupon(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (cart.length === 0) {
      setErrorMsg('আপনার কার্ট খালি। আগে পণ্য যোগ করুন।');
      return;
    }
    if (customerName.trim().length < 2) {
      setErrorMsg('অনুগ্রহ করে আপনার পুরো নাম লিখুন।');
      return;
    }
    const digits = phone.replace(/[^0-9]/g, '');
    if (digits.length < 10 || digits.length > 15) {
      setErrorMsg('অনুগ্রহ করে সঠিক মোবাইল নম্বর লিখুন (যেমন: 017XXXXXXXX)।');
      return;
    }
    if (address.trim().length < 5) {
      setErrorMsg('অনুগ্রহ করে সম্পূর্ণ ঠিকানা লিখুন।');
      return;
    }

    setSubmitting(true);
    try {
      const orderItems = cart.map((item) => ({
        productId: item.productId,
        nameBn: item.nameBn,
        variantLabel: item.variantLabel || 'Standard',
        price: item.price,
        quantity: item.quantity,
      }));
      const res = await placeOrderAtomic({
        customerName: customerName.trim(),
        phone: phone.trim(),
        address: address.trim(),
        deliveryArea,
        deliveryCharge,
        paymentMethod,
        paymentPhone: paymentMethod !== 'cod' ? paymentPhone.trim() : undefined,
        transactionId: paymentMethod !== 'cod' ? transactionId.trim() : undefined,
        couponCode: appliedCoupon?.code,
        subtotal: cartSubtotal,
        discountAmount,
        total,
        items: orderItems,
      });
      clearCart();
      setConfirmedOrder({
        brandName: settings.brandName || 'নিখাঁদ ফুড',
        orderNumber: res.orderNumber,
        customerName: customerName.trim(),
        phone: phone.trim(),
        address: address.trim(),
        deliveryArea,
        deliveryCharge,
        paymentMethod,
        paymentPhone: paymentMethod !== 'cod' ? paymentPhone.trim() : undefined,
        transactionId: paymentMethod !== 'cod' ? transactionId.trim() : undefined,
        couponCode: appliedCoupon?.code,
        subtotal: cartSubtotal,
        discountAmount,
        total,
        items: orderItems,
      });
      showToast('অর্ডার সংরক্ষিত হয়েছে! এবার WhatsApp-এ পাঠান।');
    } catch (err) {
      console.error(err);
      setErrorMsg('অর্ডার জমা দিতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।');
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmedOrder) {
    const whatsappMessage = buildWhatsAppOrderMessage(confirmedOrder);
    const whatsappOrderUrl = buildWhatsAppUrl(settings.whatsapp, whatsappMessage);
    const displayWa = normalizeWhatsAppNumber(settings.whatsapp).replace(/^88/, '');

    const handleCopyOrder = async () => {
      try {
        await navigator.clipboard.writeText(whatsappMessage);
        showToast('অর্ডারের বিবরণ কপি হয়েছে!');
      } catch {
        showToast('কপি করা যায়নি, সরাসরি WhatsApp বাটনে ক্লিক করুন।');
      }
    };

    return (
      <div className="max-w-xl mx-auto px-4 py-12">
        <div className="bg-white border border-emerald-200 rounded-3xl p-8 text-center shadow-xs">
          <CheckCircle2 className="w-14 h-14 text-brand mx-auto mb-4" strokeWidth={1.6} />
          <h1 className="text-2xl font-bold text-slate-900">ধন্যবাদ! আপনার অর্ডার গৃহীত হয়েছে</h1>
          <p className="text-sm text-slate-600 mt-2">
            দ্রুত নিশ্চিত করতে নিচের বাটনে ক্লিক করে অর্ডারের বিবরণ আমাদের WhatsApp নম্বরে ({displayWa}) পাঠান।
          </p>

          <div className="my-6 bg-[#EFF6F1] rounded-2xl p-5 space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-600">অর্ডার নম্বর</span>
              <span className="font-bold text-brand tabular-nums">{confirmedOrder.orderNumber}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">মোবাইল নম্বর</span>
              <span className="font-semibold tabular-nums">{confirmedOrder.phone}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">সর্বমোট বিল</span>
              <span className="font-bold text-slate-900 tabular-nums">{formatBdt(confirmedOrder.total)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">স্ট্যাটাস</span>
              <span className="font-semibold text-amber-700">অপেক্ষমাণ (Pending)</span>
            </div>
          </div>

          <a
            href={whatsappOrderUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full h-12 mb-3 rounded-xl bg-[#25D366] text-white text-base font-semibold hover:brightness-95 transition-all flex items-center justify-center gap-2 shadow-sm"
          >
            <MessageCircle className="w-5 h-5" />
            WhatsApp-এ অর্ডার পাঠান ({displayWa})
          </a>

          <button
            type="button"
            onClick={() => void handleCopyOrder()}
            className="w-full h-10 mb-4 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50 flex items-center justify-center gap-1.5"
          >
            <Copy className="w-3.5 h-3.5" />
            অর্ডারের বিবরণ কপি করুন
          </button>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => navigate({ page: 'track-order', orderNumber: confirmedOrder.orderNumber })}
              className="h-11 rounded-xl bg-brand text-white text-sm font-semibold hover:bg-brand-dark"
            >
              অর্ডার ট্র্যাক করুন
            </button>
            <button
              type="button"
              onClick={() => navigate({ page: 'home' })}
              className="h-11 rounded-xl border border-slate-200 text-slate-800 text-sm font-semibold hover:bg-slate-50"
            >
              হোম পেজে ফিরুন
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 py-14 text-center">
        <h1 className="text-xl font-bold text-slate-900 mb-2">চেকআউটের জন্য আপনার কার্ট খালি</h1>
        <button
          type="button"
          onClick={() => navigate({ page: 'home' })}
          className="mt-4 h-11 px-6 rounded-xl bg-brand text-white text-sm font-semibold"
        >
          পণ্য দেখুন
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-4 lg:px-6 py-6 lg:py-8">
      <div className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">গেস্ট চেকআউট (Checkout)</h1>
        <p className="text-sm text-slate-500 mt-1">
          অ্যাকাউন্ট ছাড়াই মাত্র নাম, মোবাইল নম্বর, ঠিকানা ও ডেলিভারি এলাকা দিয়ে অর্ডার করুন।
        </p>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
        <div className="lg:col-span-7 space-y-6">
          {/* Customer Info */}
          <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900">১. গ্রাহকের তথ্য</h2>

            <div>
              <label htmlFor="co-name" className="block text-sm font-medium text-slate-700 mb-1">
                নাম (Full Name) *
              </label>
              <input
                id="co-name"
                type="text"
                required
                maxLength={120}
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="আপনার পুরো নাম লিখুন"
                className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
              />
            </div>

            <div>
              <label htmlFor="co-phone" className="block text-sm font-medium text-slate-700 mb-1">
                মোবাইল নম্বর (Mobile Number) *
              </label>
              <input
                id="co-phone"
                type="tel"
                required
                maxLength={20}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="017XXXXXXXX"
                className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm tabular-nums focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
              />
            </div>

            <div>
              <label htmlFor="co-address" className="block text-sm font-medium text-slate-700 mb-1">
                সম্পূর্ণ ঠিকানা (Full Address) *
              </label>
              <textarea
                id="co-address"
                required
                rows={3}
                maxLength={500}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="বাড়ি নং, রোড নং, এলাকা, থানা ও জেলা"
                className="w-full p-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
              />
            </div>

            <div>
              <p className="block text-sm font-medium text-slate-700 mb-2">
                ডেলিভারি এলাকা (Delivery Area) *
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(['inside_dhaka', 'outside_dhaka'] as DeliveryArea[]).map((area) => {
                  const charge =
                    area === 'inside_dhaka'
                      ? settings.insideDhakaCharge
                      : settings.outsideDhakaCharge;
                  const active = deliveryArea === area;
                  return (
                    <button
                      key={area}
                      type="button"
                      onClick={() => setDeliveryArea(area)}
                      className={`p-3.5 rounded-xl border text-left flex items-center justify-between transition-colors ${
                        active
                          ? 'border-brand bg-[#EFF6F1] text-brand'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <span className="text-sm font-semibold">{deliveryAreaLabel(area)}</span>
                      <span className="text-sm font-bold tabular-nums">{formatBdt(charge)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Payment Methods */}
          <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900">২. পেমেন্ট মাধ্যম</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(['cod', 'bkash', 'nagad'] as PaymentMethod[]).map((method) => {
                const active = paymentMethod === method;
                return (
                  <button
                    key={method}
                    type="button"
                    onClick={() => setPaymentMethod(method)}
                    className={`p-3 rounded-xl border text-sm font-semibold transition-colors ${
                      active
                        ? 'border-brand bg-[#EFF6F1] text-brand'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    {paymentMethodLabel(method)}
                  </button>
                );
              })}
            </div>

            {paymentMethod !== 'cod' && (
              <div className="bg-[#FFF4E8] border border-accent/40 rounded-xl p-4 space-y-3 text-sm">
                <p className="text-slate-800">
                  অনুগ্রহ করে নিচের নম্বরে{' '}
                  <strong className="tabular-nums">{formatBdt(total)}</strong> সেন্ড মানি / পেমেন্ট করে আপনার নম্বর ও Transaction ID দিন:
                </p>
                <p className="font-bold text-brand tabular-nums">
                  {paymentMethod === 'bkash' ? 'bKash' : 'Nagad'}:{' '}
                  {paymentMethod === 'bkash' ? settings.bkashNumber : settings.nagadNumber}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="tel"
                    maxLength={20}
                    value={paymentPhone}
                    onChange={(e) => setPaymentPhone(e.target.value)}
                    placeholder="যে নম্বর থেকে পাঠিয়েছেন (ঐচ্ছিক)"
                    className="h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm"
                  />
                  <input
                    type="text"
                    maxLength={64}
                    value={transactionId}
                    onChange={(e) => setTransactionId(e.target.value)}
                    placeholder="Transaction ID (ঐচ্ছিক)"
                    className="h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm"
                  />
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Order Summary + Coupon */}
        <aside className="lg:col-span-5">
          <div className="bg-[#F8FAF8] border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5 lg:sticky lg:top-28">
            <h2 className="text-base font-bold text-slate-900">অর্ডার সারাংশ</h2>

            <div className="divide-y divide-slate-200/80 max-h-60 overflow-y-auto pr-1">
              {cart.map((item) => (
                <div key={item.key} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-800 truncate">{item.nameBn}</p>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {item.variantLabel} × {item.quantity}
                    </p>
                  </div>
                  <span className="font-semibold text-slate-900 tabular-nums shrink-0">
                    {formatBdt(item.price * item.quantity)}
                  </span>
                </div>
              ))}
            </div>

            {/* Coupon Field */}
            <div className="pt-3 border-t border-slate-200 space-y-2">
              <label htmlFor="coupon-input" className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-accent" />
                কুপন কোড (থাকলে লিখুন)
              </label>
              <div className="flex gap-2">
                <input
                  id="coupon-input"
                  type="text"
                  maxLength={32}
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="কুপন কোড লিখুন"
                  className="flex-1 h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm uppercase focus:outline-none focus:border-brand"
                />
                <button
                  type="button"
                  disabled={checkingCoupon}
                  onClick={() => void handleApplyCoupon()}
                  className="h-10 px-4 rounded-xl bg-brand text-white text-xs font-semibold hover:bg-brand-dark disabled:opacity-50"
                >
                  প্রয়োগ করুন
                </button>
              </div>
              {couponMsg && (
                <p className={`text-xs ${appliedCoupon ? 'text-brand font-medium' : 'text-rose-600'}`}>
                  {couponMsg}
                </p>
              )}
            </div>

            <div className="space-y-2 pt-3 border-t border-slate-200 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-600">সাবটোটাল</span>
                <span className="font-semibold tabular-nums">{formatBdt(cartSubtotal)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-brand">
                  <span>কুপন ছাড়</span>
                  <span className="font-semibold tabular-nums">-{formatBdt(discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-600">ডেলিভারি চার্জ</span>
                <span className="font-semibold tabular-nums">{formatBdt(deliveryCharge)}</span>
              </div>
              <div className="flex justify-between text-base font-bold text-slate-900 pt-2 border-t border-slate-200">
                <span>সর্বমোট</span>
                <span className="text-brand tabular-nums">{formatBdt(total)}</span>
              </div>
            </div>

            {errorMsg && (
              <p className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-3">
                {errorMsg}
              </p>
            )}

            <p className="text-xs text-slate-600 text-center flex items-center justify-center gap-1.5">
              <MessageCircle className="w-3.5 h-3.5 text-[#25D366] shrink-0" />
              অর্ডার জমা দেওয়ার পর সরাসরি WhatsApp ({normalizeWhatsAppNumber(settings.whatsapp).replace(/^88/, '')})-এ পাঠাতে পারবেন।
            </p>

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-12 rounded-xl bg-accent text-white text-base font-semibold hover:bg-accent-dark disabled:opacity-50 transition-colors"
            >
              {submitting ? 'অর্ডার জমা হচ্ছে...' : `অর্ডার নিশ্চিত করুন (${formatBdt(total)})`}
            </button>
          </div>
        </aside>
      </form>
    </div>
  );
}
