import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { RotateCcw, Upload } from "lucide-react";
import Alert from "../components/Alert";
import FormField from "../components/FormField";
import Spinner from "../components/Spinner";
import TextAreaField from "../components/TextAreaField";
import { analysisService } from "../services/analysisService";
import { ocrService } from "../services/ocrService";
import { parseApiError } from "../utils/errors";
import { formatBytes } from "../utils/format";

const MAX_MB = 5;
const MAX_BYTES = MAX_MB * 1024 * 1024;
const ACCEPTED_TYPES = ["image/png", "image/jpeg"];
const ACCEPTED_EXTENSIONS = [".png", ".jpg", ".jpeg"];
const MAX_TEXT = 20000;
const MIN_TEXT = 20;

const EMPTY_DETAILS = { job_title: "", company_name: "", application_url: "", contact_email: "" };

// The browser check is only for convenience. The server checks the real file content.
function fileProblem(file) {
  const name = file.name.toLowerCase();
  const typeOk =
    ACCEPTED_TYPES.includes(file.type) ||
    (!file.type && ACCEPTED_EXTENSIONS.some((extension) => name.endsWith(extension)));
  if (!typeOk) return "Choose a JPG or PNG screenshot.";
  if (file.size === 0) return "That file is empty.";
  if (file.size > MAX_BYTES) return `The file must be ${MAX_MB} MB or smaller.`;
  return "";
}

function FilePicker({ label, onPick, disabled }) {
  return (
    <label
      className={`btn-secondary cursor-pointer focus-within:ring-2 focus-within:ring-brand-300 ${
        disabled ? "pointer-events-none opacity-50" : ""
      }`}
    >
      {label}
      <input
        type="file"
        className="sr-only"
        accept=".png,.jpg,.jpeg,image/png,image/jpeg"
        disabled={disabled}
        onChange={(event) => {
          onPick(event.target.files?.[0]);
          event.target.value = ""; // lets the same file be chosen again later
        }}
      />
    </label>
  );
}

export default function Screenshot() {
  const navigate = useNavigate();
  const uploadRef = useRef(null);

  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [dragging, setDragging] = useState(false);
  const [fileError, setFileError] = useState("");

  const [reading, setReading] = useState(false);
  const [readError, setReadError] = useState("");
  const [ocr, setOcr] = useState(null);

  const [text, setText] = useState("");
  const [details, setDetails] = useState(EMPTY_DETAILS);
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState("");
  const [analyzing, setAnalyzing] = useState(false);

  // The preview address is freed when it changes and when the page closes
  useEffect(
    () => () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    },
    [previewUrl],
  );

  function chooseFile(candidate) {
    setReadError("");
    setOcr(null);
    setText("");
    setError("");
    if (!candidate) return;

    const problem = fileProblem(candidate);
    if (problem) {
      setFileError(problem);
      setFile(null);
      setPreviewUrl("");
      return;
    }
    setFileError("");
    setFile(candidate);
    setPreviewUrl(URL.createObjectURL(candidate));
  }

  function startOver() {
    setFile(null);
    setPreviewUrl("");
    setFileError("");
    setReadError("");
    setOcr(null);
    setText("");
    setDetails(EMPTY_DETAILS);
    setFieldErrors({});
    setError("");
  }

  async function handleRead() {
    setReadError("");
    setReading(true);
    try {
      const result = await ocrService.read(file);
      setOcr(result);
      setText(result.text);
    } catch (err) {
      const status = err.response?.status;
      if (status === 503) {
        setReadError(
          "Reading screenshots is not available right now. You can paste the text on the Analyze page instead.",
        );
      } else if (status === 429) {
        setReadError("You have reached the limit of 20 screenshot reads per hour. Please try again later.");
      } else {
        const parsed = parseApiError(err);
        setReadError(parsed.fields.image || parsed.message);
      }
    } finally {
      setReading(false);
    }
  }

  const handleDetailChange = (event) => {
    const { name, value } = event.target;
    setDetails((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => ({ ...current, [name]: "" }));
  };

  async function handleAnalyze(event) {
    event.preventDefault();
    setError("");

    if (text.trim().length < MIN_TEXT) {
      setFieldErrors({ description: `Add a little more text (at least ${MIN_TEXT} characters).` });
      return;
    }

    const payload = { description: text.trim(), source: "ocr" };
    for (const [key, value] of Object.entries(details)) {
      if (value.trim()) payload[key] = value.trim();
    }

    setAnalyzing(true);
    try {
      const result = await analysisService.create(payload);
      navigate(`/analysis/${result.id}`);
    } catch (err) {
      if (err.response?.status === 429) {
        setError("You have reached the limit of 30 analyses per hour. Please try again later.");
      } else {
        const parsed = parseApiError(err);
        setFieldErrors(parsed.fields);
        setError(parsed.message);
      }
      setAnalyzing(false);
    }
  }

  const dropZoneClass = `flex flex-col items-center rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
    dragging ? "border-brand-500 bg-brand-50" : "border-navy-200"
  }`;

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Screenshot analysis</h1>
          <p className="mt-1 max-w-2xl text-sm text-navy-500">
            Upload a screenshot of a job ad or recruiter message. We read the text, you check it,
            and then it is analyzed like any other posting.
          </p>
        </div>
        {(file || ocr) && (
          <button type="button" onClick={startOver} className="btn-secondary">
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Start over
          </button>
        )}
      </div>

      <Alert variant="info" className="mt-4">
        Your screenshot is read on our server and then discarded. It is not stored. Only the text
        you choose to analyze is saved to your history. Crop out or hide your own phone number and
        ID details first.
      </Alert>

      <div className={`mt-6 grid gap-6 ${ocr ? "lg:grid-cols-2" : "max-w-2xl"}`}>
        {/* Step 1: upload */}
        <section className="card" ref={uploadRef}>
          <h2 className="font-semibold text-navy-900">1. Upload a screenshot</h2>

          {!file ? (
            <div
              className={`mt-4 ${dropZoneClass}`}
              onDragOver={(event) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => {
                event.preventDefault();
                setDragging(false);
                chooseFile(event.dataTransfer.files?.[0]);
              }}
            >
              <Upload className="h-8 w-8 text-navy-300" aria-hidden="true" />
              <p className="mt-3 text-sm font-medium text-navy-700">Drag a screenshot here</p>
              <p className="mt-1 text-xs text-navy-400">or</p>
              <div className="mt-3">
                <FilePicker label="Choose a file" onPick={chooseFile} />
              </div>
              <p className="mt-3 text-xs text-navy-400">JPG or PNG, up to {MAX_MB} MB</p>
            </div>
          ) : (
            <div className="mt-4">
              <div className="overflow-hidden rounded-lg border border-navy-100 bg-navy-50">
                <img
                  src={previewUrl}
                  alt="Preview of the screenshot you chose"
                  className="mx-auto max-h-96 w-auto object-contain"
                />
              </div>
              <p className="mt-3 truncate text-sm font-medium text-navy-800">{file.name}</p>
              <p className="text-xs text-navy-400">{formatBytes(file.size)}</p>

              <div className="mt-4 flex flex-wrap gap-2">
                {!ocr && (
                  <button
                    type="button"
                    onClick={handleRead}
                    disabled={reading}
                    className="btn-primary"
                  >
                    {reading ? <Spinner className="h-4 w-4" label="Reading" /> : "Read the text"}
                  </button>
                )}
                <FilePicker
                  label={ocr ? "Use a different screenshot" : "Choose a different file"}
                  onPick={chooseFile}
                  disabled={reading}
                />
              </div>
              {reading && (
                <p className="mt-3 text-xs text-navy-500" aria-live="polite">
                  Reading the text. This can take up to 30 seconds.
                </p>
              )}
            </div>
          )}

          {fileError && (
            <p role="alert" className="mt-3 text-sm text-red-600">
              {fileError}
            </p>
          )}
          <Alert variant="error" className="mt-4">
            {readError}
          </Alert>
        </section>

        {/* Step 2: check the text and analyze */}
        {ocr && (
          <form onSubmit={handleAnalyze} className="card space-y-5" noValidate>
            <h2 className="font-semibold text-navy-900">2. Check the text</h2>
            <Alert variant="error">{error}</Alert>

            {ocr.warnings.map((warning) => (
              <Alert key={warning} variant="info">
                {warning}
              </Alert>
            ))}

            <TextAreaField
              label="Text found in the screenshot"
              name="description"
              rows={14}
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                setFieldErrors((current) => ({ ...current, description: "" }));
              }}
              error={fieldErrors.description}
              maxLength={MAX_TEXT}
              hint={`${ocr.word_count} words read${
                ocr.confidence !== null ? `, reading confidence about ${ocr.confidence}%` : ""
              }. Text is read automatically and may contain mistakes, so compare it with your screenshot and fix anything wrong.`}
            />

            <details className="rounded-lg border border-navy-100 p-4">
              <summary className="cursor-pointer text-sm font-medium text-navy-800">
                Add more details (optional)
              </summary>
              <div className="mt-4 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField
                    label="Job title"
                    name="job_title"
                    value={details.job_title}
                    onChange={handleDetailChange}
                    error={fieldErrors.job_title}
                    maxLength={200}
                  />
                  <FormField
                    label="Company name"
                    name="company_name"
                    value={details.company_name}
                    onChange={handleDetailChange}
                    error={fieldErrors.company_name}
                    maxLength={200}
                  />
                </div>
                <FormField
                  label="Application link"
                  name="application_url"
                  value={details.application_url}
                  onChange={handleDetailChange}
                  error={fieldErrors.application_url}
                  placeholder="https://..."
                  hint="Analyzed as text only. OfferShield never opens it."
                  maxLength={500}
                />
                <FormField
                  label="Recruiter email"
                  name="contact_email"
                  type="email"
                  value={details.contact_email}
                  onChange={handleDetailChange}
                  error={fieldErrors.contact_email}
                  maxLength={254}
                />
              </div>
            </details>

            <button
              type="submit"
              className="btn-primary w-full sm:w-auto"
              disabled={analyzing || text.trim().length < MIN_TEXT}
            >
              {analyzing ? <Spinner className="h-4 w-4" label="Analyzing" /> : "Analyze this text"}
            </button>
          </form>
        )}
      </div>
    </>
  );
}