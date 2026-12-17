import { useState } from "react";
import { Link } from "react-router-dom";
import Alert from "../components/Alert";
import FormField from "../components/FormField";
import Spinner from "../components/Spinner";
import { authService } from "../services/authService";
import { parseApiError } from "../utils/errors";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await authService.requestPasswordReset(email.trim().toLowerCase());
      setSent(true);
    } catch (err) {
      setError(parseApiError(err).message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <h1 className="text-2xl font-bold text-navy-900">Reset your password</h1>
      <p className="mt-1 text-sm text-navy-500">
        Enter your email address and we will send you a link to choose a new password.
      </p>

      {sent ? (
        <div className="mt-8 space-y-4">
          <Alert variant="success">
            If an account with that email exists, a password reset link has been sent. The link
            works for one hour.
          </Alert>
          <p className="text-sm text-navy-500">
            Nothing arrived? Check your spam folder, or try again in a few minutes.
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-8 space-y-5" noValidate>
          <Alert variant="error">{error}</Alert>
          <FormField
            label="Email address"
            name="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
          <button type="submit" className="btn-primary w-full" disabled={submitting || !email}>
            {submitting ? <Spinner className="h-4 w-4" label="Sending" /> : "Send reset link"}
          </button>
        </form>
      )}

      <p className="mt-6 text-center text-sm text-navy-500">
        <Link to="/login" className="font-medium text-brand-700 hover:underline">
          Back to log in
        </Link>
      </p>
    </>
  );
}