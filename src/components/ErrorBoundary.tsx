import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Terjadi kesalahan pada aplikasi.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('App ErrorBoundary:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F8F9FA] flex items-center justify-center p-4">
          <div className="bg-white border border-[#E4E7EC] rounded-xl max-w-md w-full p-6 space-y-4">
            <h1 className="font-display text-[18px] font-semibold text-[#111827]">
              Terjadi Gangguan Aplikasi
            </h1>
            <p className="text-[13.5px] text-[#4B5563] leading-relaxed">
              Aplikasi mengalami kendala saat memproses data. Silakan muat ulang halaman untuk
              melanjutkan.
            </p>
            {this.state.message && (
              <p className="text-[12px] font-mono text-[#6B7280] bg-[#F8F9FA] border border-[#E4E7EC] rounded-lg p-3 break-words">
                {this.state.message}
              </p>
            )}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full h-10 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] text-white text-[13.5px] font-semibold transition-colors cursor-pointer"
            >
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
