import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import Alert from "../components/Alert";
import FormField from "../components/FormField";
import Spinner from "../components/Spinner";
import { authService } from "../services/authService";
import { parseApiError } from "../utils/errors";

export default function ResetPassword() {
  const { uid, token } = useParams();
  const [form, setForm] = useState({ password: "", confirm_password: "" });
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => ({ ...current, [name]: "" }));
  };

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    if (form.password.length < 8) {
      setFieldErrors({ password: "Use at least 8 characters." });
      return;
    }
    if (form.password !== form.confirm_password) {
      setFieldErrors({ confirm_password: "Passwords do not match." });
      return;
    }

    setSubmitting(true);
    try {
      await authService.confirmPasswordReset({
        uid,
        token,
        password: form.password,
        confirm_password: form.confirm_password,
      });
      setDone(true);
    } catch (err) {
      const parsed = parseApiError(err);
      setFieldErrors(parsed.fields);
      setError(parsed.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <>
        <h1 className="text-2xl font-bold text-navy-900">Password updated</h1>
        <Alert variant="success" className="mt-6">
          Your password has been reset. You can now log in with the new password.
        </Alert>
        <Link to="/login" className="btn-primary mt-6 w-full">
          Go to log in
        </Link>
      </>
    );
  }

  return (
    <>
      <h1 className="text-2xl font-bold text-navy-900">Choose a new password</h1>
      <p className="mt-1 text-sm text-navy-500">Pick a password you have not used elsewhere.</p>

      <form onSubmit={handleSubmit} className="mt-8 space-y-5" noValidate>
        <Alert variant="error">{error}</Alert>
        <FormField
          label="New password"
          name="password"
          type="password"
          autoComplete="new-password"
          value={form.password}
          onChange={handleChange}
          error={fieldErrors.password}
          hint="At least 8 characters. Avoid common passwords and all-number passwords."
          required
        />
        <FormField
          label="Confirm new password"
          name="confirm_password"
          type="password"
          autoComplete="new-password"
          value={form.confirm_password}
          onChange={handleChange}
          error={fieldErrors.confirm_password}
          required
        />
        <button type="submit" className="btn-primary w-full" disabled={submitting}>
          {submitting ? <Spinner className="h-4 w-4" label="Saving" /> : "Reset password"}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-navy-500">
        Link expired?{" "}
        <Link to="/forgot-password" className="font-medium text-brand-700 hover:underline">
          Request a new one
        </Link>
      </p>
    </>
  );
}