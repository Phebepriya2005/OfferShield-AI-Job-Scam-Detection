import { useState } from "react";
import { MessageSquare } from "lucide-react";
import Alert from "../components/Alert";
import Spinner from "../components/Spinner";
import TextAreaField from "../components/TextAreaField";
import { feedbackService } from "../services/feedbackService";
import { parseApiError } from "../utils/errors";

const MIN_MESSAGE = 10;
const MAX_MESSAGE = 2000;

const CATEGORIES = [
  { value: "general", label: "General feedback" },
  { value: "bug", label: "Something is not working" },
  { value: "analysis", label: "Quality of an analysis" },
  { value: "suggestion", label: "Suggestion" },
];

export default function Feedback() {
  const [category, setCategory] = useState("general");
  const [rating, setRating] = useState(null);
  const [message, setMessage] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  const messageLength = message.trim().length;

  function startAgain() {
    setCategory("general");
    setRating(null);
    setMessage("");
    setFieldErrors({});
    setError("");
    setSent(false);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    if (messageLength < MIN_MESSAGE) {
      setFieldErrors({ message: `Please write a little more (at least ${MIN_MESSAGE} characters).` });
      return;
    }

    const payload = { category, message: message.trim() };
    if (rating) payload.rating = rating;

    setSubmitting(true);
    try {
      await feedbackService.create(payload);
      setSent(true);
    } catch (err) {
      if (err.response?.status === 429) {
        setError("You have reached the limit of 5 feedback messages per hour. Please try again later.");
      } else {
        const parsed = parseApiError(err);
        setFieldErrors(parsed.fields);
        setError(parsed.message);
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (sent) {
    return (
      <div className="card mx-auto mt-10 max-w-lg text-center">
        <MessageSquare className="mx-auto h-10 w-10 text-brand-600" aria-hidden="true" />
        <h1 className="mt-4 text-xl font-semibold text-navy-900">Thank you for your feedback</h1>
        <p className="mt-2 text-sm text-navy-500">
          It helps make OfferShield better. We read every message.
        </p>
        <button type="button" onClick={startAgain} className="btn-primary mt-6">
          Send more feedback
        </button>
      </div>
    );
  }

  return (
    <>
      <h1 className="text-2xl font-bold text-navy-900">Send feedback</h1>
      <p className="mt-1 max-w-2xl text-sm text-navy-500">
        Tell us what works, what does not, or what you would like to see. Please do not include
        passwords or personal details.
      </p>

      <form onSubmit={handleSubmit} className="card mt-8 max-w-2xl space-y-6" noValidate>
        <Alert variant="error">{error}</Alert>

        <div>
          <label htmlFor="feedback-category" className="mb-1.5 block text-sm font-medium text-navy-800">
            Type of feedback
          </label>
          <select
            id="feedback-category"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            className="input"
          >
            {CATEGORIES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <fieldset>
          <legend className="text-sm font-medium text-navy-800">
            How would you rate OfferShield?{" "}
            <span className="font-normal text-navy-400">(optional)</span>
          </legend>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="text-xs text-navy-400">Poor</span>
            {[1, 2, 3, 4, 5].map((number) => (
              <label
                key={number}
                className={`flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border text-sm font-medium focus-within:ring-2 focus-within:ring-brand-300 ${
                  rating === number
                    ? "border-brand-600 bg-brand-600 text-white"
                    : "border-navy-200 bg-white text-navy-700 hover:bg-navy-50"
                }`}
              >
                <input
                  type="radio"
                  name="rating"
                  value={number}
                  checked={rating === number}
                  onChange={() => setRating(number)}
                  className="sr-only"
                />
                {number}
              </label>
            ))}
            <span className="text-xs text-navy-400">Great</span>
            {rating && (
              <button
                type="button"
                onClick={() => setRating(null)}
                className="ml-2 text-sm font-medium text-brand-700 hover:underline"
              >
                Clear rating
              </button>
            )}
          </div>
        </fieldset>

        <TextAreaField
          label="Your feedback *"
          name="message"
          rows={6}
          value={message}
          onChange={(event) => {
            setMessage(event.target.value);
            setFieldErrors((current) => ({ ...current, message: "" }));
          }}
          error={fieldErrors.message}
          maxLength={MAX_MESSAGE}
          hint={`At least ${MIN_MESSAGE} characters.`}
          required
        />

        <button
          type="submit"
          className="btn-primary px-6"
          disabled={submitting || messageLength < MIN_MESSAGE}
        >
          {submitting ? <Spinner className="h-4 w-4" label="Sending" /> : "Send feedback"}
        </button>
      </form>
    </>
  );
}