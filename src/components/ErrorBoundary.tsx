import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'เกิดข้อผิดพลาดที่ไม่คาดคิด' };
  }

  render() {
    if (this.state.hasError) {
      let parsedMsg = this.state.message;
      try {
        const obj = JSON.parse(this.state.message) as { error?: string; path?: string };
        if (obj.error) {
          parsedMsg = `Firestore Error (${obj.path || 'unknown'}): ${obj.error}`;
        }
      } catch {
        // plain string error
      }

      return (
        <div className="min-h-screen bg-[#FAF9F6] text-stone-900 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-stone-200 rounded-xl p-8">
            <h1 className="text-xl font-semibold text-stone-900">
              เกิดข้อผิดพลาดในการโหลดข้อมูล
            </h1>
            <p className="mt-3 text-sm text-stone-600 leading-relaxed break-words">
              {parsedMsg}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors"
            >
              รีเฟรชหน้าเว็บ
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
