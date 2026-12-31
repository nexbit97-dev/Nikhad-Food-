import React, { useState } from 'react';
import { PackageSearch } from 'lucide-react';
import {
  deliveryAreaLabel,
  formatBdt,
  formatOrderDate,
  orderStatusClass,
  orderStatusLabelBn,
  paymentMethodLabel,
} from '../lib/format';
import { trackOrderByNumberAndPhone } from '../lib/storeService';
import { OrderStatus, OrderTracking } from '../types';

const STATUS_STEPS: OrderStatus[] = ['Pending', 'Confirmed', 'Shipped', 'Delivered'];

export function TrackOrderPage({ initialOrderNumber = '' }: { initialOrderNumber?: string }) {
  const [orderNumber, setOrderNumber] = useState(initialOrderNumber);
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<OrderTracking | null>(null);
  const [notFound, setNotFound] = useState(false);

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setNotFound(false);
    setResult(null);
    try {
      const data = await trackOrderByNumberAndPhone(orderNumber, phone);
      if (!data) setNotFound(true);
      else setResult(data);
    } catch (err) {
      console.error(err);
      setNotFound(true);
    } finally {
      setLoading(false);
    }
  };

  const activeStepIdx = result ? STATUS_STEPS.indexOf(result.status) : -1;

  return (
    <div className="max-w-2xl mx-auto px-3 sm:px-4 lg:px-6 py-8 lg:py-12">
      <div className="text-center mb-8">
        <div className="w-14 h-14 rounded-2xl bg-[#EFF6F1] text-brand flex items-center justify-center mx-auto mb-3">
          <PackageSearch className="w-7 h-7" strokeWidth={1.6} />
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">অর্ডার ট্র্যাক করুন</h1>
        <p className="text-sm text-slate-500 mt-1">
          আপনার অর্ডার নম্বর এবং অর্ডারের সময় ব্যবহৃত মোবাইল নম্বর দিন।
        </p>
      </div>

      <form
        onSubmit={handleTrack}
        className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="track-order-id" className="block text-sm font-medium text-slate-700 mb-1">
              অর্ডার নম্বর
            </label>
            <input
              id="track-order-id"
              type="text"
              required
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value.toUpperCase())}
              placeholder="BB-123456"
              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm uppercase tabular-nums focus:outline-none focus:border-brand"
            />
          </div>
          <div>
            <label htmlFor="track-phone" className="block text-sm font-medium text-slate-700 mb-1">
              মোবাইল নম্বর
            </label>
            <input
              id="track-phone"
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="017XXXXXXXX"
              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm tabular-nums focus:outline-none focus:border-brand"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={loading}
          className="w-full h-11 rounded-xl bg-brand text-white text-sm font-semibold hover:bg-brand-dark disabled:opacity-50"
        >
          {loading ? 'খোঁজা হচ্ছে...' : 'স্ট্যাটাস দেখুন'}
        </button>
      </form>

      {notFound && (
        <div className="mt-6 bg-amber-50 border border-amber-200 rounded-2xl p-5 text-sm text-amber-900">
          এই অর্ডার নম্বর ও মোবাইল নম্বরের সাথে কোনো অর্ডার পাওয়া যায়নি। তথ্য যাচাই করে আবার চেষ্টা করুন।
        </div>
      )}

      {result && (
        <div className="mt-6 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
            <div>
              <p className="text-xs text-slate-500">অর্ডার নম্বর</p>
              <p className="text-lg font-bold text-slate-900 tabular-nums">{result.orderNumber}</p>
            </div>
            <span className={`px-3 py-1 rounded-lg text-xs font-semibold ${orderStatusClass(result.status)}`}>
              {orderStatusLabelBn(result.status)}
            </span>
          </div>

          {result.status !== 'Cancelled' && (
            <div className="grid grid-cols-4 gap-2 text-center">
              {STATUS_STEPS.map((st, idx) => {
                const done = idx <= activeStepIdx;
                return (
                  <div key={st} className="space-y-1.5">
                    <div
                      className={`h-2 rounded-full ${
                        done ? 'bg-brand' : 'bg-slate-200'
                      }`}
                    />
                    <p className={`text-xs font-medium ${done ? 'text-brand' : 'text-slate-400'}`}>
                      {st}
                    </p>
                  </div>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-2 gap-4 text-sm pt-2">
            <div>
              <p className="text-xs text-slate-500">ডেলিভারি এলাকা</p>
              <p className="font-medium text-slate-800">{deliveryAreaLabel(result.deliveryArea)}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">পেমেন্ট মাধ্যম</p>
              <p className="font-medium text-slate-800">{paymentMethodLabel(result.paymentMethod)}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">পণ্য সংখ্যা</p>
              <p className="font-medium text-slate-800 tabular-nums">{result.itemCount}টি</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">মোট বিল</p>
              <p className="font-bold text-brand tabular-nums">{formatBdt(result.total)}</p>
            </div>
            <div className="col-span-2">
              <p className="text-xs text-slate-500">অর্ডারের তারিখ</p>
              <p className="font-medium text-slate-800">{formatOrderDate(result.createdAt)}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
