import { useState } from "react";
import { Link } from "react-router-dom";
import Alert from "../components/Alert";
import FormField from "../components/FormField";
import Spinner from "../components/Spinner";
import { useAuth } from "../hooks/useAuth";
import { parseApiError } from "../utils/errors";

export default function Login() {
  const { login } = useAuth();
  const [form, setForm] = useState({ email: "", password: "" });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      // After a successful login the route guard moves the user onward
      await login(form.email.trim().toLowerCase(), form.password);
    } catch (err) {
      if (err.response?.status === 401) {
        setError("Incorrect email or password.");
      } else {
        setError(parseApiError(err).message);
      }
      setSubmitting(false);
    }
  }

  return (
    <>
      <h1 className="text-2xl font-bold text-navy-900">Welcome back</h1>
      <p className="mt-1 text-sm text-navy-500">Log in to check postings and review your history.</p>

      <form onSubmit={handleSubmit} className="mt-8 space-y-5" noValidate>
        <Alert variant="error">{error}</Alert>

        <FormField
          label="Email address"
          name="email"
          type="email"
          autoComplete="email"
          value={form.email}
          onChange={handleChange}
          required
        />
        <FormField
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          value={form.password}
          onChange={handleChange}
          required
        />

        <div className="text-right">
          <Link to="/forgot-password" className="text-sm font-medium text-brand-700 hover:underline">
            Forgot your password?
          </Link>
        </div>

        <button
          type="submit"
          className="btn-primary w-full"
          disabled={submitting || !form.email || !form.password}
        >
          {submitting ? <Spinner className="h-4 w-4" label="Logging in" /> : "Log in"}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-navy-500">
        New to OfferShield?{" "}
        <Link to="/register" className="font-medium text-brand-700 hover:underline">
          Create an account
        </Link>
      </p>
    </>
  );
}