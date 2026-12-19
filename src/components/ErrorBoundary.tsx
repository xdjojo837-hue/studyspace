import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'เกิดข้อผิดพลาดในการแสดงผล',
    };
  }

  componentDidCatch(error: Error) {
    console.error('ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F5F1EA] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#E0D7CB] rounded-2xl p-8 text-center">
            <div className="w-12 h-12 rounded-xl bg-[#F9ECEA] text-[#9B4B44] flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-semibold text-[#302820] mb-2">พบข้อผิดพลาดในการทำงาน</h1>
            <p className="text-sm text-[#87796C] mb-6 leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#8B6B52] text-white text-sm font-medium hover:bg-[#74563F] transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              โหลดหน้านี้ใหม่
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
