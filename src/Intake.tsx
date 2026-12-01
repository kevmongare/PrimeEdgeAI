import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

/* ─────────────────────────────────────────
   CONSULTATION INTAKE
   One question per screen, then the Calendly booking page.
   Answers are saved after every step from the email on (so half-finished
   intakes aren't lost) to the "Website leads" tab of the PrimeEdge HQ sheet,
   through a Google Apps Script web app that is always online. PrimeEdge's
   own system copies new rows from there. Nothing here ever blocks the booking.
───────────────────────────────────────── */
const INTAKE_ENDPOINT = "https://script.google.com/macros/s/AKfycbxuopPgniufPFMSMVBCLQAVJ6sh913ez3vR08Wbq2jHmqH8o0YADtBtPoX3EeAKYb-BJw/exec";
const CALENDLY_URL = "https://calendly.com/ericmurithi-ai-primeedgeai/30min";

type Answers = {
  full_name: string; email: string; company: string; website: string; team_size: string;
  focus: string; bottleneck: string; timeline: string; notes: string;
};
type Key = keyof Answers;

type Step = {
  key: Key;
  kind: "text" | "email" | "long" | "choice";
  title: (a: Answers) => string;
  hint?: string;
  placeholder?: string;
  optional?: boolean;
  options?: string[];
};

const STEPS: Step[] = [
  { key: "full_name", kind: "text", title: () => "Let's start with your name.", placeholder: "Your full name" },
  { key: "email", kind: "email", title: a => `Nice to meet you, ${firstName(a.full_name)}. What's your work email?`,
    hint: "We'll send the call details here.", placeholder: "you@company.com" },
  { key: "company", kind: "text", title: () => "What's your company called?", placeholder: "Company name" },
  { key: "website", kind: "text", title: () => "Got a website? We'll look at it before we talk.",
    placeholder: "company.com", optional: true },
  { key: "team_size", kind: "choice", title: () => "How many people work in your company?",
    options: ["1–4", "5–10", "11–30", "31–100", "100+"] },
  { key: "focus", kind: "choice", title: () => "What do you want AI to fix first?",
    options: ["Sales & revenue (leads, follow-up, closing)",
              "Operations & admin (reporting, processes, back office)",
              "Not sure yet, I'd like an audit"] },
  { key: "bottleneck", kind: "long", title: () => "What's slowing your team down most right now?",
    hint: "A sentence or two is plenty.", placeholder: "e.g. Leads go cold because nobody follows up in time" },
  { key: "timeline", kind: "choice", title: () => "When would you like to start?",
    options: ["As soon as possible", "Within 1–3 months", "Just exploring"] },
  { key: "notes", kind: "long", title: () => "Anything else we should know before the call?",
    placeholder: "Tools you use, deadlines, questions…", optional: true },
];

const EMPTY: Answers = { full_name: "", email: "", company: "", website: "", team_size: "",
  focus: "", bottleneck: "", timeline: "", notes: "" };

function firstName(n: string) { return n.trim().split(/\s+/)[0] || "there"; }
function validEmail(e: string) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e.trim()); }
function newId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, c =>
    (Number(c) ^ (Math.random() * 16) >> (Number(c) / 4)).toString(16));
}
function utmFromUrl() {
  const p = new URLSearchParams(window.location.search);
  const out: Record<string, string> = {};
  ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"].forEach(k => {
    const v = p.get(k); if (v) out[k] = v;
  });
  return out;
}

type Phase = "questions" | "booking" | "done";

export default function IntakeFlow({ onClose }: { onClose: () => void }) {
  const id = useMemo(newId, []);
  const utm = useMemo(utmFromUrl, []);
  const [answers, setAnswers] = useState<Answers>(EMPTY);
  const [i, setI] = useState(0);
  const [dir, setDir] = useState(1);
  const [phase, setPhase] = useState<Phase>("questions");
  const [error, setError] = useState("");
  const [picked, setPicked] = useState("");
  const [hp, setHp] = useState("");  // honeypot: real people never see or fill it
  const step = STEPS[i];
  const value = answers[step.key];

  function save(status: "started" | "completed" | "booked", a: Answers, stepNo: number, invitee_uri = "") {
    if (!validEmail(a.email)) return;
    // text/plain + no-cors: Apps Script can't answer a CORS preflight, and we don't need the reply.
    fetch(INTAKE_ENDPOINT, {
      method: "POST",
      mode: "no-cors",
      keepalive: true,
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ id, status, step: stepNo, answers: a, utm, invitee_uri, hp,
        page: window.location.href, referrer: document.referrer }),
    }).catch(() => { /* booking still works without this */ });
  }

  function next(a: Answers = answers) {
    const v = a[step.key].trim();
    if (!v && !step.optional) { setError(step.kind === "choice" ? "Pick one to continue." : "This one's needed to continue."); return; }
    if (step.kind === "email" && !validEmail(v)) { setError("That email doesn't look right."); return; }
    setError("");
    const last = i === STEPS.length - 1;
    save(last ? "completed" : "started", a, i + 1);
    if (last) { setDir(1); setPhase("booking"); return; }
    setDir(1); setI(i + 1);
  }

  function back() {
    setError("");
    if (phase === "booking") { setDir(-1); setPhase("questions"); return; }
    if (i > 0) { setDir(-1); setI(i - 1); }
  }

  function set(v: string) { setError(""); setAnswers(a => ({ ...a, [step.key]: v })); }

  function choose(opt: string) {
    setPicked(opt);
    const a = { ...answers, [step.key]: opt };
    setAnswers(a);
    window.setTimeout(() => { setPicked(""); next(a); }, 260);
  }

  // Number keys pick options; Enter continues (Shift+Enter makes a new line in long answers).
  useEffect(() => {
    if (phase !== "questions") return;
    const onKey = (e: KeyboardEvent) => {
      if (step.kind === "choice" && step.options) {
        const n = Number(e.key);
        if (n >= 1 && n <= step.options.length) choose(step.options[n - 1]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Calendly tells the page when a time is booked.
  useEffect(() => {
    if (phase !== "booking") return;
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== "https://calendly.com" || !e.data || e.data.event !== "calendly.event_scheduled") return;
      const uri = e.data.payload?.invitee?.uri || "";
      save("booked", answers, STEPS.length + 1, uri);
      setPhase("done");
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  });

  const calendlySrc = useMemo(() => {
    const p = new URLSearchParams({
      embed_domain: window.location.hostname || "primeedgeai.net", embed_type: "Inline",
      hide_gdpr_banner: "1", hide_event_type_details: "1",
      background_color: "0b0b14", text_color: "f0f0f8", primary_color: "6b8cff",
      name: answers.full_name.trim(), email: answers.email.trim(),
      utm_source: utm.utm_source || "website", utm_medium: "intake", utm_content: id,
    });
    if (answers.notes.trim()) p.set("a1", answers.notes.trim());
    return `${CALENDLY_URL}?${p.toString()}`;
  }, [phase === "booking"]); // eslint-disable-line react-hooks/exhaustive-deps

  const progress = phase === "questions" ? (i / STEPS.length) * 100 : 100;
  const slide = {
    enter: (d: number) => ({ opacity: 0, y: d > 0 ? 36 : -36, filter: "blur(4px)" }),
    center: { opacity: 1, y: 0, filter: "blur(0px)" },
    exit: (d: number) => ({ opacity: 0, y: d > 0 ? -36 : 36, filter: "blur(4px)" }),
  };
  const fieldCls = "w-full border border-white/10 px-4 text-[#F0F0F8] font-sans-pe font-light outline-none py-3 placeholder:text-white/25 focus:border-[#6B8CFF] transition-colors";

  return (
    <div className="relative flex flex-col min-h-[540px]">
      {/* top bar */}
      <div className="flex items-center gap-4 px-6 md:px-10 pt-6">
        <button type="button" onClick={back}
          className="text-white/45 hover:text-white bg-transparent border-none cursor-pointer text-[.72rem] font-sans-pe tracking-[.14em] uppercase disabled:opacity-0"
          disabled={phase === "done" || (phase === "questions" && i === 0)} aria-label="Previous question">← Back</button>
        <div className="flex-1 h-[3px] bg-white/[.07] rounded-full overflow-hidden" aria-hidden="true">
          <motion.div className="h-full bg-[#6B8CFF]" animate={{ width: `${progress}%` }} transition={{ duration: .45, ease: "easeOut" }} />
        </div>
        <span className="text-white/35 text-[.68rem] font-sans-pe tabular-nums w-10 text-right">
          {phase === "questions" ? `${i + 1}/${STEPS.length}` : ""}
        </span>
        <button type="button" onClick={onClose} className="text-white/45 hover:text-white bg-transparent border-none cursor-pointer text-2xl leading-none" aria-label="Close">×</button>
      </div>

      <div className="relative flex-1 flex overflow-hidden">
        <AnimatePresence mode="wait" custom={dir} initial={false}>
          {phase === "questions" && (
            <motion.form key={`q${i}`} custom={dir} variants={slide} initial="enter" animate="center" exit="exit"
              transition={{ duration: .35, ease: [.2, .8, .2, 1] }}
              className="w-full px-6 md:px-14 py-12 md:py-16 flex flex-col justify-center"
              onSubmit={e => { e.preventDefault(); next(); }} noValidate>
              <span className="block font-sans-pe font-medium text-[#C9A84C] text-[.62rem] tracking-[.18em] uppercase mb-5">
                {i === 0 ? "Book a free consultation" : step.optional ? "Optional" : `Question ${i + 1}`}
              </span>
              <h3 id="contact-dialog-title" className="font-serif font-light text-[#F0F0F8] leading-[1.12] mb-3"
                  style={{ fontSize: "clamp(1.7rem,3.6vw,2.5rem)" }}>{step.title(answers)}</h3>
              {step.hint && <p className="font-sans-pe font-light text-white/45 text-[.85rem] mb-2">{step.hint}</p>}

              <div className="mt-6">
                {step.kind === "choice" ? (
                  <div className="flex flex-col gap-3" role="radiogroup" aria-labelledby="contact-dialog-title">
                    {step.options!.map((opt, n) => {
                      const on = picked === opt || (!picked && value === opt);
                      return (
                        <button key={opt} type="button" role="radio" aria-checked={on} onClick={() => choose(opt)}
                          className="flex items-center gap-4 text-left px-4 py-[14px] border cursor-pointer font-sans-pe text-[.92rem] transition-all duration-200"
                          style={{ borderRadius: 10, background: on ? "rgba(107,140,255,.16)" : "rgba(255,255,255,.035)",
                                   borderColor: on ? "#6B8CFF" : "rgba(255,255,255,.1)", color: "#F0F0F8" }}>
                          <span className="inline-flex items-center justify-center w-6 h-6 text-[.66rem] border border-white/20 text-white/55 shrink-0" style={{ borderRadius: 6 }}>{n + 1}</span>
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                ) : step.kind === "long" ? (
                  <textarea autoFocus rows={3} value={value} placeholder={step.placeholder}
                    onChange={e => set(e.target.value)} maxLength={1500}
                    onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); next(); } }}
                    className={`${fieldCls} text-[1.05rem] resize-none`} aria-labelledby="contact-dialog-title" />
                ) : (
                  <input autoFocus value={value} placeholder={step.placeholder}
                    type={step.kind === "email" ? "email" : "text"} maxLength={200}
                    autoComplete={step.key === "full_name" ? "name" : step.key === "email" ? "email" : step.key === "company" ? "organization" : step.key === "website" ? "url" : "off"}
                    onChange={e => set(e.target.value)} className={`${fieldCls} text-[1.25rem]`} aria-labelledby="contact-dialog-title" />
                )}
                {/* honeypot */}
                <input tabIndex={-1} autoComplete="off" value={hp} onChange={e => setHp(e.target.value)}
                  aria-hidden="true" className="absolute -left-[9999px] w-px h-px opacity-0" name="fax_number" />
              </div>

              <p className="min-h-[1.4em] mt-3 font-sans-pe text-[.78rem] text-red-300/85" role="alert">{error}</p>

              {step.kind !== "choice" && (
                <div className="flex items-center gap-5 mt-4">
                  <button type="submit" className="btn-accent bg-[#6B8CFF] text-white px-7 py-[13px] text-[.72rem] font-medium font-sans-pe tracking-[.12em] uppercase border-none cursor-pointer" style={{ borderRadius: 8 }}>
                    {i === STEPS.length - 1 ? "Pick a time →" : step.optional && !value.trim() ? "Skip →" : "OK →"}
                  </button>
                  <span className="hidden sm:inline font-sans-pe text-white/30 text-[.7rem]">
                    press <b className="text-white/50 font-medium">Enter ↵</b>
                  </span>
                </div>
              )}
            </motion.form>
          )}

          {phase === "booking" && (
            <motion.div key="booking" custom={dir} variants={slide} initial="enter" animate="center" exit="exit"
              transition={{ duration: .35, ease: [.2, .8, .2, 1] }} className="w-full px-4 md:px-8 pt-8 pb-4 flex flex-col">
              <div className="px-2 md:px-6">
                <span className="block font-sans-pe font-medium text-[#C9A84C] text-[.62rem] tracking-[.18em] uppercase mb-3">Last step</span>
                <h3 className="font-serif font-light text-[#F0F0F8] text-[clamp(1.6rem,3.2vw,2.2rem)] leading-[1.12] mb-2">
                  Thanks, {firstName(answers.full_name)}. Pick a time that suits you.
                </h3>
                <p className="font-sans-pe font-light text-white/45 text-[.85rem] mb-4">30 minutes on Google Meet. Your answers are already with us.</p>
              </div>
              <iframe title="Choose a time for your consultation" src={calendlySrc}
                className="w-full flex-1 border-0" style={{ minHeight: 640, borderRadius: 12, background: "#0b0b14" }} />
            </motion.div>
          )}

          {phase === "done" && (
            <motion.div key="done" variants={slide} custom={1} initial="enter" animate="center"
              transition={{ duration: .4 }} className="w-full px-6 md:px-14 py-16 flex flex-col justify-center">
              <span className="block font-sans-pe font-medium text-[#C9A84C] text-[.62rem] tracking-[.18em] uppercase mb-5">You're booked</span>
              <h3 className="font-serif font-light text-[#F0F0F8] text-[clamp(1.8rem,3.6vw,2.6rem)] leading-[1.12] mb-4">
                See you soon, {firstName(answers.full_name)}.
              </h3>
              <p className="font-sans-pe font-light text-white/55 text-[.92rem] leading-[1.8] max-w-[460px] mb-8">
                The invite and Meet link are on their way to {answers.email.trim()}. We'll come prepared with ideas for {answers.company.trim() || "your team"}.
              </p>
              <button type="button" onClick={onClose} className="self-start bg-transparent text-white/70 hover:text-white border border-white/20 px-6 py-3 text-[.72rem] font-sans-pe tracking-[.12em] uppercase cursor-pointer" style={{ borderRadius: 8 }}>
                Back to the site
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
