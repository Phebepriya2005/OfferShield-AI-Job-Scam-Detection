import { Component } from "react";
import { TriangleAlert } from "lucide-react";
import Logo from "./Logo";

/** Catches crashes anywhere below it and shows a friendly screen instead of a blank page. */
export default class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error, info) {
    // The details stay in the browser console. The person only sees the friendly message.
    console.error("OfferShield UI error:", error, info?.componentStack);
  }

  render() {
    if (!this.state.failed) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-navy-950 px-6 text-center text-white">
        <Logo dark className="mb-10" />
        <TriangleAlert className="h-12 w-12 text-amber-400" aria-hidden="true" />
        <h1 className="mt-6 text-2xl font-bold">Something went wrong</h1>
        <p className="mt-2 max-w-md text-sm text-navy-300">
          The page hit a problem it could not recover from. Reloading usually fixes it. If it keeps
          happening, check your internet connection and try again in a few minutes.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <button type="button" className="btn-primary" onClick={() => window.location.reload()}>
            Reload the page
          </button>
          <button
            type="button"
            className="btn border border-navy-600 text-white hover:bg-navy-800"
            onClick={() => window.location.assign("/")}
          >
            Go to the home page
          </button>
        </div>
      </div>
    );
  }
}