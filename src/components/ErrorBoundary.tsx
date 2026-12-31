import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'একটি ত্রুটি ঘটেছে।' };
  }

  componentDidCatch(error: Error) {
    console.error('নিখাঁদ ফুড ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-white px-6 py-16">
          <div className="max-w-md w-full border border-slate-200 rounded-2xl p-8 text-center">
            <h1 className="text-xl font-bold text-brand mb-2">দুঃখিত, একটি সমস্যা হয়েছে</h1>
            <p className="text-sm text-slate-600 mb-6 break-words">
              পেজটি পুনরায় লোড করুন অথবা হোম পেজে ফিরে যান।
            </p>
            <button
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.hash = '#/';
                window.location.reload();
              }}
              className="px-5 py-2.5 rounded-xl bg-brand text-white text-sm font-semibold hover:bg-brand-dark transition-colors"
            >
              পুনরায় লোড করুন
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
