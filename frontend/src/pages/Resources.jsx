import { useState } from "react";
import {
  Banknote,
  Clock,
  ExternalLink,
  Gift,
  KeyRound,
  Mail,
  MessageCircle,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";

const SECTIONS = [
  { id: "warning-signs", label: "Warning signs" },
  { id: "checklist", label: "Before you apply" },
  { id: "verify", label: "Verify an employer" },
  { id: "your-data", label: "Your personal data" },
  { id: "been-scammed", label: "If you were scammed" },
];

const WARNING_SIGNS = [
  {
    icon: Banknote,
    title: "You are asked to pay to get hired",
    text: "Registration, training, security, kit or \"refundable\" deposits. Genuine employers pay you. They do not charge you.",
  },
  {
    icon: Gift,
    title: "A guaranteed job or no interview",
    text: "Promises like \"100% placement\" or an offer from a company you never applied to. Real hiring involves screening.",
  },
  {
    icon: MessageCircle,
    title: "Hiring only through chat apps",
    text: "Recruiters who work only on WhatsApp or Telegram, with no official email, and who avoid a call or video interview.",
  },
  {
    icon: KeyRound,
    title: "Requests for OTPs, PINs or passwords",
    text: "No employer needs your OTP, card number, PIN or banking password for any reason.",
  },
  {
    icon: TriangleAlert,
    title: "Big pay for very simple work",
    text: "High daily earnings for typing, copy-pasting, liking videos or posting ads is a very common pattern in task scams.",
  },
  {
    icon: Mail,
    title: "A famous name with a free email address",
    text: "A well-known company name, but the recruiter writes from a free email address or a lookalike domain.",
  },
  {
    icon: ShieldCheck,
    title: "Odd links",
    text: "Shortened links, raw numbers instead of a website name, or addresses that imitate a real company with small changes.",
  },
  {
    icon: Clock,
    title: "Pressure and secrecy",
    text: "Limited seats, deadlines of a few hours, or being told not to discuss the offer with anyone.",
  },
];

const CHECKLIST = [
  "I found the company's official website myself, not through a link in the message.",
  "The same job is listed on the company's own careers page, or the company confirmed it through contact details I found independently.",
  "The recruiter's email address uses the company's own domain.",
  "I searched the company name with words like \"scam\" or \"reviews\" and read independent sources.",
  "Nobody has asked me for money, at any stage.",
  "I have not shared an OTP, a password, or card or bank details.",
  "The hiring process looks real: a clear role, and an actual interview.",
  "I told a friend or family member about this opportunity.",
];

const VERIFY_STEPS = [
  {
    title: "Find the official website yourself",
    text: "Type the company name into a search engine. Do not use links, phone numbers or email addresses from the message you received.",
  },
  {
    title: "Look for the same role on the careers page",
    text: "If the job is not listed there, ask the company's official contact whether the role and the recruiter are real.",
  },
  {
    title: "Compare the contact details",
    text: "The recruiter's email domain and phone number should match what the official website shows.",
  },
  {
    title: "Look for a real footprint",
    text: "Check for a company page on professional networks with employees who work there, and independent news or reviews. In India, you can also look up registered companies on the Ministry of Corporate Affairs website. A registration shows that a company exists, not that this offer is genuine.",
  },
  {
    title: "Ask concrete questions",
    text: "Who is the hiring manager? What will the team work on? Genuine recruiters answer specifically. Scammers dodge or push you to pay.",
  },
  {
    title: "Pause and ask someone you trust",
    text: "Real opportunities can wait a day while you check. If the pressure grows when you hesitate, that is itself a warning sign.",
  },
];

const DATA_RULES = [
  {
    title: "Normal at the application stage",
    text: "Your resume, education details and contact information.",
    tone: "bg-emerald-50 text-emerald-900 border-emerald-200",
  },
  {
    title: "Only after a verified offer, through official onboarding",
    text: "ID proofs and bank details for payroll. Confirm the offer with the company first.",
    tone: "bg-amber-50 text-amber-900 border-amber-200",
  },
  {
    title: "Never",
    text: "OTPs, PINs, card numbers or banking passwords. And never approve a payment request to \"receive\" money.",
    tone: "bg-red-50 text-red-900 border-red-200",
  },
];

const SCAM_STEPS = [
  "Stop all contact and do not send more money, even if you are told it is needed to get your money back.",
  "Call your bank or payment provider straight away and ask them to flag or block the transaction.",
  "In India, report financial cyber fraud as soon as possible on the helpline 1930 and at cybercrime.gov.in. Acting quickly can improve the chance of stopping a transfer.",
  "Save evidence: screenshots, chat messages, payment receipts, phone numbers and links. Do not delete the conversation.",
  "Change the passwords of any account whose details you shared. If you shared ID or bank details, tell your bank and watch for misuse.",
  "Report the posting on the platform where you found it, and consider submitting a community report here.",
];

function SectionTitle({ id, title, children }) {
  return (
    <div id={id} className="scroll-mt-20">
      <h2 className="text-xl font-bold text-navy-900">{title}</h2>
      {children && <p className="mt-1 max-w-2xl text-sm text-navy-500">{children}</p>}
    </div>
  );
}

export default function Resources() {
  const [checked, setChecked] = useState({});
  const doneCount = CHECKLIST.filter((_, index) => checked[index]).length;

  return (
    <>
      <h1 className="text-2xl font-bold text-navy-900">Safety resources</h1>
      <p className="mt-1 max-w-2xl text-sm text-navy-500">
        Practical steps to spot scams, verify employers and protect yourself.
      </p>

      <nav aria-label="On this page" className="mt-6 flex flex-wrap gap-2">
        {SECTIONS.map((section) => (
          <a
            key={section.id}
            href={`#${section.id}`}
            className="rounded-full border border-navy-200 bg-white px-3 py-1.5 text-sm font-medium text-navy-700 hover:border-brand-300 hover:text-brand-700"
          >
            {section.label}
          </a>
        ))}
      </nav>

      {/* Warning signs */}
      <section className="mt-10">
        <SectionTitle id="warning-signs" title="Warning signs worth knowing">
          Any one of these is a reason to slow down and verify. Several together is a strong reason
          not to continue.
        </SectionTitle>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {WARNING_SIGNS.map(({ icon: Icon, title, text }) => (
            <div key={title} className="card flex gap-4 p-5">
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
      </section>

      {/* Checklist */}
      <section className="mt-12">
        <SectionTitle id="checklist" title="Before you apply: a quick checklist">
          Tick each item as you confirm it. This is only for you and is not saved.
        </SectionTitle>
        <div className="card mt-5">
          <ul className="space-y-3">
            {CHECKLIST.map((item, index) => (
              <li key={item}>
                <label className="flex cursor-pointer items-start gap-3 text-sm text-navy-700">
                  <input
                    type="checkbox"
                    checked={Boolean(checked[index])}
                    onChange={(event) =>
                      setChecked((current) => ({ ...current, [index]: event.target.checked }))
                    }
                    className="mt-0.5 h-4 w-4 rounded border-navy-300 text-brand-600 focus:ring-brand-500"
                  />
                  <span>{item}</span>
                </label>
              </li>
            ))}
          </ul>
          <p className="mt-5 border-t border-navy-100 pt-4 text-sm text-navy-500" aria-live="polite">
            {doneCount} of {CHECKLIST.length} confirmed.{" "}
            {doneCount < CHECKLIST.length
              ? "Verify the rest before you share anything."
              : "Even so, stay alert and stop if anything changes."}
          </p>
        </div>
      </section>

      {/* Verify */}
      <section className="mt-12">
        <SectionTitle id="verify" title="How to verify an employer">
          Always use information you found yourself, not what the message gives you.
        </SectionTitle>
        <ol className="mt-5 space-y-4">
          {VERIFY_STEPS.map((step, index) => (
            <li key={step.title} className="card flex gap-4 p-5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white">
                {index + 1}
              </span>
              <div>
                <h3 className="font-semibold text-navy-900">{step.title}</h3>
                <p className="mt-1 text-sm text-navy-500">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* Personal data */}
      <section className="mt-12">
        <SectionTitle id="your-data" title="What you should share, and when">
          Share information in stages, and only after you have verified the employer.
        </SectionTitle>
        <div className="mt-5 grid gap-4 md:grid-cols-3">
          {DATA_RULES.map((rule) => (
            <div key={rule.title} className={`rounded-xl border p-5 ${rule.tone}`}>
              <h3 className="font-semibold">{rule.title}</h3>
              <p className="mt-2 text-sm">{rule.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* If scammed */}
      <section className="mt-12">
        <SectionTitle id="been-scammed" title="If you have already paid or shared your details">
          It happens to careful people too. Acting quickly matters more than feeling embarrassed.
        </SectionTitle>
        <div className="card mt-5">
          <ol className="list-decimal space-y-3 pl-5 text-sm text-navy-700">
            {SCAM_STEPS.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <a
            href="https://cybercrime.gov.in"
            target="_blank"
            rel="noopener noreferrer"
            className="btn-secondary mt-6"
          >
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
            National Cyber Crime Reporting Portal (India)
          </a>
        </div>
      </section>

      <p className="mt-10 text-xs text-navy-400">
        This page offers general guidance only. It is not legal or financial advice. OfferShield
        scores are heuristic assessments, not proof that an offer is genuine or fraudulent.
      </p>
    </>
  );
}