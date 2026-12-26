import React from 'react';
import { Leaf } from 'lucide-react';

class ErrorBoundary extends React.Component {
    constructor(props) {
        super(props);
        this.state = { hasError: false, message: '' };
    }

    static getDerivedStateFromError(error) {
        return {
            hasError: true,
            message: error?.message || 'An unexpected rendering error occurred.'
        };
    }

    componentDidCatch(error) {
        console.error('UI ErrorBoundary caught:', error);
    }

    render() {
        if (this.state.hasError) {
            return (
                <div className="min-h-screen bg-cream flex items-center justify-center p-6">
                    <div className="max-w-md w-full bg-white border border-sage/60 rounded-2xl p-8 text-center shadow-organic">
                        <div className="w-12 h-12 mx-auto rounded-2xl bg-mint text-forest flex items-center justify-center mb-4">
                            <Leaf className="w-6 h-6" />
                        </div>
                        <h1 className="font-display text-2xl font-semibold text-forest">Something went wrong</h1>
                        <p className="text-sm text-charcoal/70 mt-2">{this.state.message}</p>
                        <button
                            type="button"
                            onClick={() => window.location.assign('/')}
                            className="mt-6 h-10 px-5 rounded-xl bg-forest hover:bg-botanical text-white text-sm font-semibold transition"
                        >
                            Return to Homepage
                        </button>
                    </div>
                </div>
            );
        }
        return this.props.children;
    }
}

export default ErrorBoundary;
