import { useState } from "react";
import { Link } from "react-router-dom";
import Alert from "../components/Alert";
import FormField from "../components/FormField";
import Spinner from "../components/Spinner";
import { useAuth } from "../hooks/useAuth";
import { parseApiError } from "../utils/errors";

const EMPTY_FORM = {
  first_name: "",
  last_name: "",
  email: "",
  password: "",
  confirm_password: "",
};

function validate(form) {
  const errors = {};
  if (!form.first_name.trim()) errors.first_name = "Enter your first name.";
  if (!form.email.trim()) errors.email = "Enter your email address.";
  if (form.password.length < 8) errors.password = "Use at least 8 characters.";
  if (form.password !== form.confirm_password) {
    errors.confirm_password = "Passwords do not match.";
  }
  return errors;
}

export default function Register() {
  const { register } = useAuth();
  const [form, setForm] = useState(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => ({ ...current, [name]: "" }));
  };

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    const problems = validate(form);
    setFieldErrors(problems);
    if (Object.keys(problems).length > 0) return;

    setSubmitting(true);
    try {
      await register({
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        email: form.email.trim().toLowerCase(),
        password: form.password,
        confirm_password: form.confirm_password,
      });
      // The route guard moves the new user to the dashboard
    } catch (err) {
      const parsed = parseApiError(err);
      setFieldErrors(parsed.fields);
      setError(parsed.message);
      setSubmitting(false);
    }
  }

  return (
    <>
      <h1 className="text-2xl font-bold text-navy-900">Create your account</h1>
      <p className="mt-1 text-sm text-navy-500">
        Free for job seekers. Check any posting before you apply.
      </p>

      <form onSubmit={handleSubmit} className="mt-8 space-y-5" noValidate>
        <Alert variant="error">{error}</Alert>

        <div className="grid gap-5 sm:grid-cols-2">
          <FormField
            label="First name"
            name="first_name"
            autoComplete="given-name"
            value={form.first_name}
            onChange={handleChange}
            error={fieldErrors.first_name}
            required
          />
          <FormField
            label="Last name"
            name="last_name"
            autoComplete="family-name"
            value={form.last_name}
            onChange={handleChange}
            error={fieldErrors.last_name}
          />
        </div>

        <FormField
          label="Email address"
          name="email"
          type="email"
          autoComplete="email"
          value={form.email}
          onChange={handleChange}
          error={fieldErrors.email}
          required
        />
        <FormField
          label="Password"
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
          label="Confirm password"
          name="confirm_password"
          type="password"
          autoComplete="new-password"
          value={form.confirm_password}
          onChange={handleChange}
          error={fieldErrors.confirm_password}
          required
        />

        <button type="submit" className="btn-primary w-full" disabled={submitting}>
          {submitting ? <Spinner className="h-4 w-4" label="Creating account" /> : "Create account"}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-navy-500">
        Already have an account?{" "}
        <Link to="/login" className="font-medium text-brand-700 hover:underline">
          Log in
        </Link>
      </p>
    </>
  );
}