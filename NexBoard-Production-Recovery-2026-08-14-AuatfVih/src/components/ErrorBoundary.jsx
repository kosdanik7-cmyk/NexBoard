import React from "react";

// Prevents blank white screens: renders a friendly fallback if a child crashes.
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(error) {
    console.error("Render error:", error);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div role="alert" className="flex min-h-[100dvh] w-full items-center justify-center bg-gray-50 p-6">
          <div className="max-w-sm text-center">
            <img src="/nexboard-logo-192.png" alt="" className="mx-auto mb-4 h-12 w-12 object-contain" />
            <p className="mb-1 text-sm font-bold text-gray-800">{this.props.title || "NexBoard hit an unexpected problem"}</p>
            <p className="text-xs leading-5 text-gray-500">{this.props.message || "Your work is safe. Reload the page to reconnect and continue."}</p>
            <button onClick={() => window.location.reload()}
              className="mt-4 px-4 py-2 rounded-xl text-white text-xs font-semibold"
              style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
              Reload NexBoard
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
