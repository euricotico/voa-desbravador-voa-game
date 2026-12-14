import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error): void {
    console.error('Application ErrorBoundary caught:', error);
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="flex h-dvh w-screen items-center justify-center bg-[#1B4332] px-6">
          <div className="w-full max-w-sm rounded-3xl border-[3px] border-[#143326] bg-[#FFFDF2] p-6 text-center shadow-[0_8px_0_#143326]">
            <h1 className="font-display text-2xl font-bold text-[#143326]">
              Ops! Algo saiu do voo
            </h1>
            <p className="mt-2 text-sm font-medium text-emerald-900/80">
              Ocorreu um erro inesperado. Toque abaixo para recarregar Voa desbravador, voa!.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="font-display mt-5 inline-flex min-h-12 w-full items-center justify-center rounded-2xl border-[3px] border-[#143326] bg-[#FACC15] px-6 py-2.5 text-lg font-bold text-[#143326] shadow-[0_4px_0_#143326] hover:bg-[#FDE047]"
            >
              Recarregar jogo
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
