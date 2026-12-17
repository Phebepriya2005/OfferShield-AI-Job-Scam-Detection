import { useState } from "react";
import { Link } from "react-router-dom";
import Alert from "../components/Alert";
import FormField from "../components/FormField";
import Spinner from "../components/Spinner";
import TextAreaField from "../components/TextAreaField";
import { useAuth } from "../hooks/useAuth";
import { authService } from "../services/authService";
import { parseApiError } from "../utils/errors";

const ROLE_LABELS = {
  job_seeker: "Job Seeker",
  moderator: "Moderator",
  admin: "Administrator",
};

const MIN_YEAR = 1990;
const MAX_YEAR = 2100;
const PHONE_PATTERN = /^[0-9+\-() ]*$/;

function toForm(user) {
  const profile = user.profile || {};
  return {
    first_name: user.first_name || "",
    last_name: user.last_name || "",
    full_name: profile.full_name || "",
    phone: profile.phone || "",
    college: profile.college || "",
    graduation_year: profile.graduation_year ? String(profile.graduation_year) : "",
    bio: profile.bio || "",
  };
}

function validate(form) {
  const errors = {};
  if (form.graduation_year) {
    const year = Number(form.graduation_year);
    if (!Number.isInteger(year) || year < MIN_YEAR || year > MAX_YEAR) {
      errors.graduation_year = `Enter a year between ${MIN_YEAR} and ${MAX_YEAR}.`;
    }
  }
  if (!PHONE_PATTERN.test(form.phone)) {
    errors.phone = "Use only digits, spaces and + - ( ).";
  }
  return errors;
}

// Errors for the profile fields come back nested: { profile: { phone: ["..."] } }
function collectErrors(error) {
  const parsed = parseApiError(error);
  const nested = error.response?.data?.profile;
  const fields = { ...parsed.fields };
  if (nested && typeof nested === "object" && !Array.isArray(nested)) {
    for (const [key, value] of Object.entries(nested)) {
      fields[key] = Array.isArray(value) ? value.join(" ") : String(value);
    }
  }
  const hasFieldErrors = Object.keys(fields).length > 0;
  return { fields, message: hasFieldErrors && !parsed.message ? "" : parsed.message };
}

export default function Profile() {
  const { user, setUser } = useAuth();
  const saved = toForm(user);

  const [form, setForm] = useState(saved);
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const dirty = JSON.stringify(form) !== JSON.stringify(saved);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => ({ ...current, [name]: "" }));
    setSuccess(false);
  };

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSuccess(false);

    const problems = validate(form);
    setFieldErrors(problems);
    if (Object.keys(problems).length > 0) return;

    setSubmitting(true);
    try {
      const updated = await authService.updateProfile({
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        profile: {
          full_name: form.full_name.trim(),
          phone: form.phone.trim(),
          college: form.college.trim(),
          graduation_year: form.graduation_year ? Number(form.graduation_year) : null,
          bio: form.bio.trim(),
        },
      });
      setUser(updated);
      setForm(toForm(updated));
      setSuccess(true);
    } catch (err) {
      const collected = collectErrors(err);
      setFieldErrors(collected.fields);
      setError(collected.message);
    } finally {
      setSubmitting(false);
    }
  }

  const memberSince = new Date(user.date_joined).toLocaleDateString("en-IN", {
    dateStyle: "medium",
  });

  return (
    <>
      <h1 className="text-2xl font-bold text-navy-900">My profile</h1>
      <p className="mt-1 text-sm text-navy-500">Your details are only visible to you.</p>

      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        <form onSubmit={handleSubmit} className="card space-y-5 lg:col-span-2" noValidate>
          <Alert variant="error">{error}</Alert>
          {success && <Alert variant="success">Your profile was saved.</Alert>}

          <div className="grid gap-5 sm:grid-cols-2">
            <FormField
              label="First name"
              name="first_name"
              autoComplete="given-name"
              value={form.first_name}
              onChange={handleChange}
              error={fieldErrors.first_name}
              maxLength={150}
            />
            <FormField
              label="Last name"
              name="last_name"
              autoComplete="family-name"
              value={form.last_name}
              onChange={handleChange}
              error={fieldErrors.last_name}
              maxLength={150}
            />
          </div>

          <FormField
            label="Full name"
            name="full_name"
            autoComplete="name"
            value={form.full_name}
            onChange={handleChange}
            error={fieldErrors.full_name}
            maxLength={150}
          />
          <div className="grid gap-5 sm:grid-cols-2">
            <FormField
              label="Phone"
              name="phone"
              type="tel"
              autoComplete="tel"
              value={form.phone}
              onChange={handleChange}
              error={fieldErrors.phone}
              maxLength={20}
            />
            <FormField
              label="Graduation year"
              name="graduation_year"
              inputMode="numeric"
              value={form.graduation_year}
              onChange={handleChange}
              error={fieldErrors.graduation_year}
              maxLength={4}
            />
          </div>
          <FormField
            label="College or university"
            name="college"
            value={form.college}
            onChange={handleChange}
            error={fieldErrors.college}
            maxLength={200}
          />
          <TextAreaField
            label="About you"
            name="bio"
            rows={4}
            value={form.bio}
            onChange={handleChange}
            error={fieldErrors.bio}
            maxLength={1000}
            hint="Optional."
          />

          <button type="submit" className="btn-primary px-6" disabled={!dirty || submitting}>
            {submitting ? <Spinner className="h-4 w-4" label="Saving" /> : "Save changes"}
          </button>
        </form>

        <aside className="space-y-6 lg:col-span-1">
          <section className="card">
            <h2 className="font-semibold text-navy-900">Account</h2>
            <dl className="mt-4 space-y-4 text-sm">
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-navy-400">Email</dt>
                <dd className="mt-1 break-all text-navy-800">{user.email}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-navy-400">Role</dt>
                <dd className="mt-1 text-navy-800">{ROLE_LABELS[user.role] || user.role}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-navy-400">
                  Member since
                </dt>
                <dd className="mt-1 text-navy-800">{memberSince}</dd>
              </div>
            </dl>
            <p className="mt-4 text-xs text-navy-400">
              Your email and role cannot be changed here. Contact an administrator if either needs
              to change.
            </p>
          </section>

          <section className="card">
            <h2 className="font-semibold text-navy-900">Password</h2>
            <p className="mt-2 text-sm text-navy-500">
              To choose a new password, request a reset link by email.
            </p>
            <Link to="/forgot-password" className="btn-secondary mt-4">
              Reset password
            </Link>
          </section>
        </aside>
      </div>
    </>
  );
}