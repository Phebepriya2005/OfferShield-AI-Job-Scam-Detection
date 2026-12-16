import { ShieldCheck } from "lucide-react";

function App() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-navy-950 p-6">
      <div className="card max-w-md text-center">
        <ShieldCheck className="mx-auto mb-3 h-12 w-12 text-brand-600" />
        <h1 className="text-2xl font-bold text-navy-900">OfferShield</h1>
        <p className="mt-2 text-sm text-navy-500">
          Find Opportunities. Avoid Scams. Apply with Confidence.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <button className="btn-primary">Primary</button>
          <button className="btn-secondary">Secondary</button>
        </div>
      </div>
    </div>
  );
}

export default App;