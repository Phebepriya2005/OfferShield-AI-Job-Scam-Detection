import { Link } from "react-router-dom";
import {
  ArrowRight,
  Banknote,
  Building2,
  Clock,
  CircleCheck,
  FileSearch,
  Gift,
  History,
  KeyRound,
  Mail,
  MessageCircle,
  ScanText,
  Scale,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  Users,
} from "lucide-react";
import { useAuth } from "../hooks/useAuth";

/* ------------------------------ Page content ------------------------------ */

const STEPS = [
  {
    title: "Submit the posting",
    text: "Paste the job description, add the company and contact details, or upload a screenshot of the ad.",
  },
  {
    title: "Review the warning signs",
    text: "See a risk score and a plain-language list of what looks suspicious, and what information is missing.",
  },
  {
    title: "Verify before you apply",
    text: "Follow the suggested steps to check the employer through official, independent sources.",
  },
];

const FEATURES = [
  {
    icon: FileSearch,
    title: "Warning-sign detection",
    text: "Checks for fee requests, guaranteed-job promises, requests for sensitive details, suspicious links and more.",
  },
  {
    icon: Building2,
    title: "Company checker",
    text: "Runs technical checks on a website and email domain, and labels each result as confirmed or not verified.",
  },
  {
    icon: Users,
    title: "Community reports",
    text: "Read reports from other job seekers that moderators have approved, clearly marked as unverified user reports.",
  },
  {
    icon: History,
    title: "Your analysis history",
    text: "Every analysis you run is saved in your account, visible only to you. Save the ones you want to revisit.",
  },
  {
    icon: ScanText,
    title: "Screenshot analysis",
    text: "Upload a screenshot of a job ad and we will read the text and run the same checks.",
    soon: true,
  },
  {
    icon: Sparkles,
    title: "AI-assisted explanations",
    text: "Optional AI support to explain warning signs in more depth. The rule-based checks always work without it.",
    soon: true,
  },
];

const REASONS = [
  {
    title: "It explains, it does not just score",
    text: "Every result lists the specific warning signs behind it, so you understand what to check yourself.",
  },
  {
    title: "It never calls a company a scam",
    text: "Scores are heuristic assessments. OfferShield does not declare any company fraudulent or genuine.",
  },
  {
    title: "Every finding shows where it came from",
    text: "Automated checks, community reports and technical checks are kept clearly separate.",
  },
  {
    title: "It works without AI",
    text: "The core checks run on transparent rules, so results never depend on an outside AI service.",
  },
];

const WORKFLOW = [
  {
    stage: "1",
    title: "You submit details",
    text: "The posting is validated and treated as untrusted text. It is only matched against fixed patterns, never followed as instructions.",
  },
  {
    stage: "2",
    title: "Rules assess the posting",
    text: "Each warning sign adds points to a score from 0 to 100, which is placed in one of four risk levels.",
  },
  {
    stage: "3",
    title: "You get a report",
    text: "The result lists warning signs, missing information and recommended verification steps, and is saved to your history.",
  },
  {
    stage: "4",
    title: "The community adds context",
    text: "Reports go to moderators first. Only approved reports are shown, always labelled as unverified.",
  },
];

const RED_FLAGS = [
  { icon: Banknote, title: "You are asked to pay", text: "Registration, training, security or processing fees before you are hired." },
  { icon: Gift, title: "Guaranteed jobs", text: "100% placement promises, or selection without any interview." },
  { icon: MessageCircle, title: "Chat-only recruiters", text: "Hiring done only through WhatsApp or Telegram, with no official channel." },
  { icon: KeyRound, title: "Requests for OTPs or PINs", text: "No genuine employer needs your OTP, card number or banking password." },
  { icon: Mail, title: "Free email, famous brand", text: "A big company name, but the recruiter writes from a free email address." },
  { icon: Clock, title: "Pressure to act now", text: "Limited seats, last chances and deadlines meant to stop you from checking." },
];

const RISK_EXAMPLE = [
  "Asks for a registration fee",
  "Promises a guaranteed job",
  "Recruiter contacts only on WhatsApp",
];

/* ------------------------------ Small pieces ------------------------------ */

function SectionHeading({ eyebrow, title, children }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <p className="text-sm font-semibold uppercase tracking-wider text-brand-600">{eyebrow}</p>
      <h2 className="mt-2 text-3xl font-bold tracking-tight text-navy-900">{title}</h2>
      {children && <p className="mt-4 text-navy-500">{children}</p>}
    </div>
  );
}

function ExampleResultCard() {
  return (
    <div className="rounded-2xl bg-white p-6 text-navy-900 shadow-2xl">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-wide text-navy-400">
          Example result
        </p>
        <span className="rounded-full bg-navy-50 px-2.5 py-1 text-xs font-medium text-navy-500">
          Illustration only
        </span>
      </div>

      <p className="mt-4 font-semibold">Work From Home Data Entry</p>

      <div className="mt-4 flex items-end justify-between">
        <p>
          <span className="text-4xl font-bold text-red-600">78</span>
          <span className="text-sm text-navy-400"> / 100</span>
        </p>
        <span className="rounded-full bg-red-50 px-3 py-1 text-sm font-semibold text-red-700">
          High Risk
        </span>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-navy-100" aria-hidden="true">
        <div className="h-full w-[78%] rounded-full bg-red-500" />
      </div>

      <ul className="mt-5 space-y-2.5">
        {RISK_EXAMPLE.map((item) => (
          <li key={item} className="flex gap-2.5 text-sm text-navy-700">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
            {item}
          </li>
        ))}
      </ul>

      <p className="mt-5 border-t border-navy-100 pt-4 text-xs text-navy-500">
        A heuristic assessment of the text, not proof that the offer is fraudulent.
      </p>
    </div>
  );
}

/* ---------------------------------- Page ---------------------------------- */

export default function Landing() {
  const { user } = useAuth();

  return (
    <>
      {/* Hero */}
      <section className="bg-navy-950 text-white">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:px-8 lg:py-24">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-navy-700 bg-navy-900 px-3 py-1 text-xs font-medium text-navy-200">
              <ShieldCheck className="h-3.5 w-3.5 text-brand-400" aria-hidden="true" />
              Job &amp; internship scam checker
            </p>
            <h1 className="mt-6 text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
              Find Opportunities.
              <br />
              Avoid Scams.
              <br />
              <span className="text-brand-400">Apply with Confidence.</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg text-navy-200">
              Paste a job post or recruiter message and OfferShield points out the common scam
              warning signs, explains why they matter, and tells you how to verify the employer
              before you share money or personal details.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to={user ? "/analyze" : "/register"} className="btn-primary px-5 py-3">
                {user ? "Check a posting" : "Create a free account"}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <a
                href="/#how-it-works"
                className="btn border border-navy-600 px-5 py-3 text-white hover:bg-navy-800"
              >
                See how it works
              </a>
            </div>
          </div>

          <ExampleResultCard />
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="scroll-mt-20 bg-white py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <SectionHeading eyebrow="How it works" title="Three steps before you apply">
            A quick check takes a few minutes and can save you from losing money or sharing
            sensitive details with the wrong person.
          </SectionHeading>

          <ol className="mt-12 grid gap-6 md:grid-cols-3">
            {STEPS.map((step, index) => (
              <li key={step.title} className="card">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white">
                  {index + 1}
                </span>
                <h3 className="mt-4 font-semibold text-navy-900">{step.title}</h3>
                <p className="mt-2 text-sm text-navy-500">{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Key features */}
      <section id="features" className="scroll-mt-20 bg-slate-50 py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <SectionHeading eyebrow="Key features" title="Tools to check an opportunity">
            Everything works together, from the first scan to a record of what you checked.
          </SectionHeading>

          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, text, soon }) => (
              <div key={title} className="card">
                <div className="flex items-start justify-between">
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  {soon && (
                    <span className="rounded-full bg-navy-100 px-2.5 py-1 text-xs font-medium text-navy-600">
                      Coming soon
                    </span>
                  )}
                </div>
                <h3 className="mt-4 font-semibold text-navy-900">{title}</h3>
                <p className="mt-2 text-sm text-navy-500">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Why OfferShield */}
      <section id="why-offershield" className="scroll-mt-20 bg-white py-20">
        <div className="mx-auto grid max-w-6xl gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wider text-brand-600">
              Why OfferShield?
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-navy-900">
              Careful about what it can and cannot tell you
            </h2>
            <p className="mt-4 text-navy-500">
              Scam detection is never certain. OfferShield is built to help you ask better
              questions, not to hand you a verdict you cannot check.
            </p>
            <div className="mt-6 flex items-start gap-3 rounded-lg bg-brand-50 p-4 text-sm text-brand-900">
              <Scale className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <p>
                A low score does not guarantee that an offer is safe. Always confirm an employer
                through its official website and contact details you find yourself.
              </p>
            </div>
          </div>

          <ul className="space-y-5">
            {REASONS.map((reason) => (
              <li key={reason.title} className="flex gap-4">
                <CircleCheck className="mt-1 h-5 w-5 shrink-0 text-brand-600" aria-hidden="true" />
                <div>
                  <h3 className="font-semibold text-navy-900">{reason.title}</h3>
                  <p className="mt-1 text-sm text-navy-500">{reason.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Platform workflow */}
      <section className="bg-navy-950 py-20 text-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-sm font-semibold uppercase tracking-wider text-brand-400">
              Platform workflow
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight">What happens behind the scenes</h2>
            <p className="mt-4 text-navy-300">
              A transparent process, so you know how a result was reached.
            </p>
          </div>

          <ol className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {WORKFLOW.map((item) => (
              <li key={item.title} className="rounded-xl border border-navy-800 bg-navy-900 p-6">
                <span className="text-sm font-semibold text-brand-400">Stage {item.stage}</span>
                <h3 className="mt-2 font-semibold">{item.title}</h3>
                <p className="mt-2 text-sm text-navy-300">{item.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Safety awareness */}
      <section id="stay-safe" className="scroll-mt-20 bg-white py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <SectionHeading eyebrow="Stay safe" title="Warning signs worth knowing">
            You do not need a tool to spot the most common ones. Watch for these in any job
            message.
          </SectionHeading>

          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {RED_FLAGS.map(({ icon: Icon, title, text }) => (
              <div key={title} className="flex gap-4 rounded-xl border border-navy-100 p-5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="font-semibold text-navy-900">{title}</h3>
                  <p className="mt-1 text-sm text-navy-500">{text}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-10 rounded-xl border border-amber-200 bg-amber-50 p-6">
            <h3 className="flex items-center gap-2 font-semibold text-amber-900">
              <TriangleAlert className="h-5 w-5" aria-hidden="true" />
              Already paid or shared your details?
            </h3>
            <p className="mt-2 text-sm text-amber-900">
              Contact your bank or payment provider immediately and stop contact with the
              recruiter. In India, you can report cyber financial fraud on the helpline{" "}
              <strong>1930</strong> or at <strong>cybercrime.gov.in</strong>. Reporting quickly
              improves the chance of stopping a transfer.
            </p>
          </div>
        </div>
      </section>

      {/* Call to action */}
      <section className="bg-brand-600 py-16 text-white">
        <div className="mx-auto max-w-3xl px-4 text-center sm:px-6 lg:px-8">
          <h2 className="text-3xl font-bold tracking-tight">Check before you apply</h2>
          <p className="mt-3 text-brand-100">
            Create a free account and run your first check in a few minutes.
          </p>
          <Link
            to={user ? "/analyze" : "/register"}
            className="btn mt-8 bg-white px-6 py-3 text-brand-700 hover:bg-brand-50"
          >
            {user ? "Check a posting" : "Get started free"}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </section>
    </>
  );
}