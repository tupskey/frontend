"use client";

/**
 * Guided self-insight session: bounded chat → BFI-10 → anchored report.
 * Chat carries heuristic `psychometric_state`; questionnaire scores anchor the report.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader2, MessageCircle, SendHorizonal, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type Role = "user" | "assistant" | "system";

export type ChatMessage = {
  role: Role;
  content: string;
};

export type PsychometricState = {
  openness: number;
  conscientiousness: number;
  extraversion: number;
  agreeableness: number;
  neuroticism: number;
};

type ChatResponseBody = {
  message: string;
  psychometric_state: PsychometricState;
  role?: "assistant";
  user_turn_count: number;
  max_user_turns: number;
  chat_phase_complete: boolean;
};

type Bfi10Item = {
  index: number;
  text: string;
  trait: keyof PsychometricState;
  reverse: boolean;
};

type Bfi10InstrumentResponse = {
  id: string;
  items: Bfi10Item[];
  scale_min: number;
  scale_max: number;
  scale_labels: [string, string];
};

type Bfi10ScoreResponse = {
  scores_0_to_100: PsychometricState;
  bands: Record<keyof PsychometricState, "lower" | "moderate" | "higher">;
  trait_means_1_to_5: Record<string, number>;
};

type SessionTraitReport = {
  trait: keyof PsychometricState;
  band: "lower" | "moderate" | "higher";
  text: string;
};

type QuestionnaireSessionReport = {
  headline: string;
  intro: string;
  traits: SessionTraitReport[];
  experiments: string[];
  disclaimer: string;
};

type ConversationInsightReport = {
  summary: string;
  themes: string[];
  areas_for_improvement: string[];
  disclaimer: string;
};

type FullSessionReport = {
  questionnaire: QuestionnaireSessionReport;
  conversation: ConversationInsightReport | null;
};

type SessionPhase = "intro" | "chat" | "questionnaire" | "report_loading" | "report";

const TRAIT_LABELS: Record<keyof PsychometricState, string> = {
  openness: "Openness",
  conscientiousness: "Conscientiousness",
  extraversion: "Extraversion",
  agreeableness: "Agreeableness",
  neuroticism: "Neuroticism",
};

const DOMAIN_LABELS: Record<keyof PsychometricState, string> = {
  openness: "Openness / imagination",
  conscientiousness: "Conscientiousness / follow-through",
  extraversion: "Extraversion / social energy",
  agreeableness: "Agreeableness / compassion",
  neuroticism: "Neuroticism / stress sensitivity",
};

function isTraitKey(s: unknown): s is keyof PsychometricState {
  return typeof s === "string" && s in TRAIT_LABELS;
}

function isBand(s: unknown): s is SessionTraitReport["band"] {
  return s === "lower" || s === "moderate" || s === "higher";
}

function isQuestionnaireReport(x: unknown): x is QuestionnaireSessionReport {
  if (!x || typeof x !== "object") return false;
  const o = x as Record<string, unknown>;
  if (typeof o.headline !== "string" || typeof o.intro !== "string" || typeof o.disclaimer !== "string") {
    return false;
  }
  if (!Array.isArray(o.experiments) || o.experiments.length !== 3 || !o.experiments.every((e) => typeof e === "string")) {
    return false;
  }
  if (!Array.isArray(o.traits) || o.traits.length !== 5) return false;
  const seen = new Set<string>();
  for (const t of o.traits) {
    if (!t || typeof t !== "object") return false;
    const tr = t as Record<string, unknown>;
    if (!isTraitKey(tr.trait) || !isBand(tr.band) || typeof tr.text !== "string") return false;
    seen.add(tr.trait);
  }
  return seen.size === 5;
}

function isConversationReport(x: unknown): x is ConversationInsightReport {
  if (!x || typeof x !== "object") return false;
  const o = x as Record<string, unknown>;
  if (typeof o.summary !== "string" || typeof o.disclaimer !== "string") return false;
  if (!Array.isArray(o.themes) || o.themes.length < 2 || !o.themes.every((t) => typeof t === "string")) {
    return false;
  }
  if (
    !Array.isArray(o.areas_for_improvement) ||
    o.areas_for_improvement.length < 3 ||
    !o.areas_for_improvement.every((t) => typeof t === "string")
  ) {
    return false;
  }
  return true;
}

function fallbackQuestionnaireReport(
  _scores: PsychometricState,
  bands: Bfi10ScoreResponse["bands"],
): QuestionnaireSessionReport {
  const traits: SessionTraitReport[] = (Object.keys(TRAIT_LABELS) as (keyof PsychometricState)[]).map((key) => ({
    trait: key,
    band: bands[key],
    text: `On this BFI-10 snapshot, your answers suggest a ${bands[key]} self-reported level on ${DOMAIN_LABELS[key]}. Treat this as a conversation starter with yourself, not a verdict.`,
  }));
  return {
    headline: "Your quick Big Five snapshot (self-insight)",
    intro:
      "This section is anchored only on your BFI-10 responses. It describes your self-reported profile on the Big Five domains for reflection, not as a fixed label.",
    traits,
    experiments: [
      "For one week, notice one situation where your habits helped you—and one where they got in the way.",
      "Pick a relationship or collaboration context and experiment with one small communication tweak.",
      "Write a three-sentence plan for a stressor you named; revisit it after three days and revise lightly.",
    ],
    disclaimer:
      "Educational self-insight only—not medical, legal, or employment advice. If you are struggling with mental health, consider reaching out to a qualified professional.",
  };
}

function fallbackConversationInsight(): ConversationInsightReport {
  return {
    summary:
      "We could not generate a detailed chat-based reflection automatically. If you shared examples from work or relationships, you can revisit them and ask what felt effective versus costly in hindsight.",
    themes: ["Reflection", "Personal context"],
    areas_for_improvement: [
      "Pick one recurring situation you named and try one small behavior change next time it comes up.",
      "Notice the language you use about yourself; soften absolute self-judgments where they appear.",
      "Experiment with naming one need or boundary earlier than you usually would.",
    ],
    disclaimer:
      "Educational reflection from chat cues only—not therapy, diagnosis, or professional advice.",
  };
}

function coerceFullSessionReport(
  raw: unknown,
  scores: PsychometricState,
  bands: Bfi10ScoreResponse["bands"],
): FullSessionReport {
  if (isQuestionnaireReport(raw)) {
    return { questionnaire: raw as QuestionnaireSessionReport, conversation: null };
  }
  const root = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const questionnaire = isQuestionnaireReport(root.questionnaire)
    ? (root.questionnaire as QuestionnaireSessionReport)
    : fallbackQuestionnaireReport(scores, bands);
  let conversation: ConversationInsightReport | null = null;
  if (root.conversation === null || root.conversation === undefined) {
    conversation = null;
  } else if (isConversationReport(root.conversation)) {
    conversation = root.conversation as ConversationInsightReport;
  } else {
    conversation = fallbackConversationInsight();
  }
  return { questionnaire, conversation };
}

const BFI10_FALLBACK_ITEMS: Bfi10Item[] = [
  { index: 1, text: "I see myself as someone who is reserved.", trait: "extraversion", reverse: true },
  { index: 2, text: "I see myself as someone who is, generally, trusting.", trait: "agreeableness", reverse: false },
  { index: 3, text: "I see myself as someone who tends to be lazy.", trait: "conscientiousness", reverse: true },
  { index: 4, text: "I see myself as someone who is relaxed, handles stress well.", trait: "neuroticism", reverse: true },
  { index: 5, text: "I see myself as someone who has few artistic interests.", trait: "openness", reverse: true },
  { index: 6, text: "I see myself as someone who is outgoing, sociable.", trait: "extraversion", reverse: false },
  { index: 7, text: "I see myself as someone who tends to find fault with others.", trait: "agreeableness", reverse: true },
  { index: 8, text: "I see myself as someone who does a thorough job.", trait: "conscientiousness", reverse: false },
  { index: 9, text: "I see myself as someone who gets nervous easily.", trait: "neuroticism", reverse: false },
  { index: 10, text: "I see myself as someone who has an active imagination.", trait: "openness", reverse: false },
];

function getApiBaseUrl(): string {
  const base = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "");
  if (!base) {
    return "https://kh6ii7cozh.execute-api.us-east-1.amazonaws.com";
  }
  return base;
}

const INITIAL_PSYCH: PsychometricState = {
  openness: 50,
  conscientiousness: 50,
  extraversion: 50,
  agreeableness: 50,
  neuroticism: 50,
};

const CHAT_OPENING =
  "Hello — this is about a ten-minute self-insight flow: a short guided chat first, then a ten-item BFI-10 " +
  "check-in that anchors your Big Five snapshot. The numbers during chat are a light session heuristic only; " +
  "the questionnaire is what we use for your report. Share as much or as little as you like.";

export function ChatComponent() {
  const [phase, setPhase] = useState<SessionPhase>("intro");
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([{ role: "assistant", content: CHAT_OPENING }]);
  const [psychometricState, setPsychometricState] = useState<PsychometricState>({ ...INITIAL_PSYCH });
  const [maxUserTurns, setMaxUserTurns] = useState(6);
  const [userTurnCount, setUserTurnCount] = useState(0);
  const [chatPhaseComplete, setChatPhaseComplete] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bfiItems, setBfiItems] = useState<Bfi10Item[]>(BFI10_FALLBACK_ITEMS);
  const [bfiAnswers, setBfiAnswers] = useState<(number | null)[]>(() => Array(10).fill(null));
  const [questionnaireScores, setQuestionnaireScores] = useState<PsychometricState | null>(null);
  const [bands, setBands] = useState<Bfi10ScoreResponse["bands"] | null>(null);
  const [sessionReport, setSessionReport] = useState<FullSessionReport | null>(null);
  const scrollAnchorRef = useRef<HTMLDivElement | null>(null);

  const apiBaseUrl = useMemo(() => getApiBaseUrl(), []);

  const scrollToBottom = useCallback(() => {
    requestAnimationFrame(() => {
      scrollAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    });
  }, []);

  const resetSession = useCallback(() => {
    setPhase("intro");
    setInput("");
    setMessages([{ role: "assistant", content: CHAT_OPENING }]);
    setPsychometricState({ ...INITIAL_PSYCH });
    setMaxUserTurns(6);
    setUserTurnCount(0);
    setChatPhaseComplete(false);
    setError(null);
    setBfiItems(BFI10_FALLBACK_ITEMS);
    setBfiAnswers(Array(10).fill(null));
    setQuestionnaireScores(null);
    setBands(null);
    setSessionReport(null);
  }, []);

  const startChat = useCallback(() => {
    resetSession();
    setPhase("chat");
    setMessages([{ role: "assistant", content: CHAT_OPENING }]);
  }, [resetSession]);

  useEffect(() => {
    if (phase !== "questionnaire") return;
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch(`${apiBaseUrl}/instruments/bfi-10`);
        if (!res.ok) return;
        const data = (await res.json()) as Bfi10InstrumentResponse;
        if (!cancelled && data.items?.length === 10) {
          setBfiItems(data.items);
        }
      } catch {
        /* keep fallback items */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [phase, apiBaseUrl]);

  const sendMessage = useCallback(async () => {
    const trimmed = input.trim();
    if (trimmed === "" || isSending || phase !== "chat" || chatPhaseComplete) return;

    setError(null);
    setIsSending(true);

    const nextMessages: ChatMessage[] = [...messages, { role: "user", content: trimmed }];
    setMessages(nextMessages);
    setInput("");
    scrollToBottom();

    try {
      const res = await fetch(`${apiBaseUrl}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: nextMessages.map(({ role, content }) => ({ role, content })),
          psychometric_state: psychometricState,
        }),
      });

      if (!res.ok) {
        const text = await res.text();
        throw new Error(text || `Request failed (${res.status})`);
      }

      const data = (await res.json()) as ChatResponseBody;
      setPsychometricState(data.psychometric_state);
      setUserTurnCount(data.user_turn_count);
      setMaxUserTurns(data.max_user_turns);
      setChatPhaseComplete(data.chat_phase_complete);
      setMessages((prev) => [...prev, { role: "assistant", content: data.message }]);
      scrollToBottom();
    } catch (e) {
      const message = e instanceof Error ? e.message : "Unknown error";
      setError(message);
      setMessages((prev) => prev.slice(0, -1));
    } finally {
      setIsSending(false);
    }
  }, [
    apiBaseUrl,
    input,
    isSending,
    messages,
    psychometricState,
    scrollToBottom,
    phase,
    chatPhaseComplete,
  ]);

  const onSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      void sendMessage();
    },
    [sendMessage],
  );

  const goToQuestionnaire = useCallback(() => {
    setBfiAnswers(Array(10).fill(null));
    setPhase("questionnaire");
  }, []);

  const submitQuestionnaire = useCallback(async () => {
    if (bfiAnswers.some((a) => a === null)) {
      setError("Please answer all 10 items (1–5).");
      return;
    }
    setError(null);
    setPhase("report_loading");
    try {
      const scoreRes = await fetch(`${apiBaseUrl}/instruments/bfi-10/score`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: bfiAnswers }),
      });
      if (!scoreRes.ok) {
        const text = await scoreRes.text();
        throw new Error(text || `Scoring failed (${scoreRes.status})`);
      }
      const scored = (await scoreRes.json()) as Bfi10ScoreResponse;
      setQuestionnaireScores(scored.scores_0_to_100);
      setBands(scored.bands);

      const transcript = messages
        .filter((m) => m.role === "user" || m.role === "assistant")
        .map(({ role, content }) => ({ role, content }));

      const reportRes = await fetch(`${apiBaseUrl}/report`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questionnaire_scores: scored.scores_0_to_100,
          bands: scored.bands,
          messages: transcript,
        }),
      });
      if (!reportRes.ok) {
        const text = await reportRes.text();
        throw new Error(text || `Report failed (${reportRes.status})`);
      }
      const raw = await reportRes.json();
      const report = coerceFullSessionReport(raw, scored.scores_0_to_100, scored.bands);
      setSessionReport(report);
      setPhase("report");
    } catch (e) {
      const message = e instanceof Error ? e.message : "Unknown error";
      setError(message);
      setPhase("questionnaire");
    }
  }, [apiBaseUrl, bfiAnswers, messages]);

  const setBfiAnswer = useCallback((index: number, value: number) => {
    setBfiAnswers((prev) => {
      const next = [...prev];
      next[index - 1] = value;
      return next;
    });
  }, []);

  const likertLabels = ["1", "2", "3", "4", "5"];

  return (
    <div className="space-y-4">
      {phase === "intro" ? (
        <Card className="border-slate-800 bg-slate-950/60 shadow-xl shadow-slate-950/40 backdrop-blur">
          <CardHeader>
            <CardTitle className="text-lg text-slate-50">Self-insight session (~10 minutes)</CardTitle>
            <p className="text-sm leading-relaxed text-slate-400">
              Chat first for context, then a short <span className="font-medium text-slate-200">BFI-10</span> questionnaire
              anchors your Big Five snapshot. You will get a brief personalized report—not a clinical assessment.
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            <ul className="list-inside list-disc space-y-1 text-sm text-slate-400">
              <li>Guided chat with a fixed number of your replies (about five minutes).</li>
              <li>Ten agree–disagree items (~three minutes).</li>
              <li>Short report with trait notes and three small experiments to try.</li>
            </ul>
            <Button type="button" className="w-full sm:w-auto" onClick={() => void startChat()}>
              Start session
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {phase === "chat" ? (
        <Card className="border-slate-800 bg-slate-950/60 shadow-xl shadow-slate-950/40 backdrop-blur">
          <CardHeader className="flex flex-row items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
            <div className="flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/15 text-primary">
                <MessageCircle className="h-4 w-4" />
              </div>
              <div>
                <CardTitle className="text-base text-slate-50">Guided chat</CardTitle>
                <p className="text-xs text-slate-500">
                  Turn {userTurnCount} / {maxUserTurns} · then BFI-10
                </p>
              </div>
            </div>
            <Button type="button" variant="outline" size="sm" className="shrink-0 border-slate-700 text-xs" onClick={resetSession}>
              Exit
            </Button>
          </CardHeader>
          <CardContent className="space-y-4 pt-4">
            <div className="h-[360px] space-y-3 overflow-y-auto rounded-md border border-slate-800/80 bg-slate-950/40 p-3">
              {messages.map((m, idx) => (
                <div
                  key={`${idx}-${m.role}-${m.content.slice(0, 12)}`}
                  className={m.role === "user" ? "flex justify-end" : "flex justify-start"}
                >
                  <div
                    className={
                      m.role === "user"
                        ? "max-w-[80%] rounded-2xl rounded-br-sm bg-primary px-3 py-2 text-sm text-primary-foreground"
                        : "max-w-[80%] rounded-2xl rounded-bl-sm border border-slate-800 bg-slate-900/80 px-3 py-2 text-sm text-slate-100 [&_strong]:font-semibold [&_strong]:text-slate-50"
                    }
                  >
                    {m.role === "assistant" ? (
                      <span className="whitespace-pre-wrap">{m.content}</span>
                    ) : (
                      m.content
                    )}
                  </div>
                </div>
              ))}
              {isSending ? (
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Waiting for assistant…
                </div>
              ) : null}
              <div ref={scrollAnchorRef} />
            </div>

            {error ? (
              <p className="text-xs text-red-400" role="alert">
                {error}
              </p>
            ) : null}

            {chatPhaseComplete ? (
              <div className="rounded-md border border-emerald-900/60 bg-emerald-950/30 p-4 text-sm text-emerald-100">
                <p className="font-medium text-emerald-50">Chat phase complete</p>
                <p className="mt-1 text-emerald-200/90">
                  Next: ten quick BFI-10 items (about three minutes). Your report uses these answers as the anchor.
                </p>
                <Button type="button" className="mt-3" onClick={goToQuestionnaire}>
                  Continue to BFI-10
                </Button>
              </div>
            ) : (
              <form onSubmit={onSubmit} className="flex flex-col gap-2 sm:flex-row">
                <textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Type a thoughtful answer…"
                  rows={2}
                  className="min-h-[80px] w-full flex-1 resize-none rounded-md border border-input bg-transparent px-3 py-2 text-sm text-slate-50 ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  disabled={isSending}
                />
                <Button
                  type="submit"
                  className="sm:w-32"
                  disabled={isSending || input.trim() === ""}
                  aria-label="Send message"
                >
                  {isSending ? <Loader2 className="h-4 w-4 animate-spin" /> : <SendHorizonal className="mr-2 h-4 w-4" />}
                  Send
                </Button>
              </form>
            )}

            <details className="rounded-md border border-dashed border-slate-800 bg-slate-950/40 p-3 text-xs text-slate-500">
              <summary className="cursor-pointer select-none text-slate-400">Developer: session heuristic state</summary>
              <pre className="mt-2 overflow-x-auto font-mono text-[11px] text-slate-300">
                {JSON.stringify(psychometricState, null, 2)}
              </pre>
            </details>
          </CardContent>
        </Card>
      ) : null}

      {phase === "questionnaire" ? (
        <Card className="border-slate-800 bg-slate-950/60 shadow-xl shadow-slate-950/40 backdrop-blur">
          <CardHeader className="flex flex-row items-start justify-between gap-3 border-b border-slate-800/80 pb-4">
            <div>
              <CardTitle className="text-base text-slate-50">BFI-10 check-in</CardTitle>
              <p className="mt-1 text-xs text-slate-500">
                Rate how much you agree (1 = disagree strongly, 5 = agree strongly). This anchors your report.
              </p>
            </div>
            <Button type="button" variant="ghost" size="sm" className="shrink-0 text-xs text-slate-400" onClick={() => setPhase("chat")}>
              Back
            </Button>
          </CardHeader>
          <CardContent className="space-y-6 pt-4">
            {error ? (
              <p className="text-xs text-red-400" role="alert">
                {error}
              </p>
            ) : null}
            <ol className="space-y-6">
              {bfiItems.map((item) => (
                <li key={item.index} className="border-b border-slate-800/60 pb-6 last:border-0 last:pb-0">
                  <p className="text-sm font-medium text-slate-100">
                    <span className="mr-2 font-mono text-xs text-slate-500">{item.index}.</span>
                    {item.text}
                  </p>
                  <p className="mt-1 text-[11px] uppercase tracking-wide text-slate-600">
                    {TRAIT_LABELS[item.trait]}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {likertLabels.map((label, i) => {
                      const value = i + 1;
                      const selected = bfiAnswers[item.index - 1] === value;
                      return (
                        <Button
                          key={value}
                          type="button"
                          size="sm"
                          variant={selected ? "default" : "outline"}
                          className={
                            selected ? "min-w-[2.5rem]" : "min-w-[2.5rem] border-slate-700 bg-transparent text-slate-200"
                          }
                          onClick={() => setBfiAnswer(item.index, value)}
                        >
                          {label}
                        </Button>
                      );
                    })}
                  </div>
                </li>
              ))}
            </ol>
            <div className="flex flex-wrap gap-2">
              <Button type="button" onClick={() => void submitQuestionnaire()}>
                Score &amp; build report
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {phase === "report_loading" ? (
        <Card className="border-slate-800 bg-slate-950/60 p-10 text-center shadow-xl">
          <Loader2 className="mx-auto h-8 w-8 animate-spin text-primary" />
          <p className="mt-4 text-sm text-slate-400">Scoring BFI-10 and drafting your report…</p>
        </Card>
      ) : null}

      {phase === "report" && sessionReport && questionnaireScores && bands ? (
        <div className="space-y-6">
          {sessionReport.conversation ? (
            <Card className="border-slate-800 bg-slate-950/60 shadow-xl shadow-slate-950/40 backdrop-blur">
              <CardHeader className="border-b border-slate-800/80 pb-4">
                <div className="flex items-start gap-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
                    <Sparkles className="h-4 w-4" />
                  </div>
                  <div>
                    <CardTitle className="text-lg text-slate-50">From your chat</CardTitle>
                    <p className="mt-1 text-xs font-medium uppercase tracking-[0.2em] text-slate-500">
                      Separate from the BFI-10 report
                    </p>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-6 pt-4">
                <section>
                  <h3 className="text-xs font-medium uppercase tracking-[0.2em] text-slate-500">Summary</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-300">{sessionReport.conversation.summary}</p>
                </section>
                <section>
                  <h3 className="text-xs font-medium uppercase tracking-[0.2em] text-slate-500">Themes you surfaced</h3>
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {sessionReport.conversation.themes.map((th, i) => (
                      <li
                        key={i}
                        className="rounded-full border border-slate-700 bg-slate-900/60 px-3 py-1 text-xs text-slate-300"
                      >
                        {th}
                      </li>
                    ))}
                  </ul>
                </section>
                <section>
                  <h3 className="text-xs font-medium uppercase tracking-[0.2em] text-slate-500">
                    Areas to experiment with
                  </h3>
                  <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-slate-300">
                    {sessionReport.conversation.areas_for_improvement.map((line, i) => (
                      <li key={i} className="leading-relaxed">
                        {line}
                      </li>
                    ))}
                  </ol>
                </section>
                <p className="text-xs leading-relaxed text-slate-500">{sessionReport.conversation.disclaimer}</p>
              </CardContent>
            </Card>
          ) : null}

          <Card className="border-slate-800 bg-slate-950/60 shadow-xl shadow-slate-950/40 backdrop-blur">
            <CardHeader className="flex flex-row items-start justify-between gap-3 border-b border-slate-800/80 pb-4">
              <div className="flex items-start gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/15 text-primary">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs font-medium uppercase tracking-[0.2em] text-slate-500">BFI-10 questionnaire</p>
                  <CardTitle className="mt-1 text-lg text-slate-50">{sessionReport.questionnaire.headline}</CardTitle>
                  <p className="mt-2 text-sm leading-relaxed text-slate-400">{sessionReport.questionnaire.intro}</p>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-8 pt-4">
              <section>
                <h3 className="text-xs font-medium uppercase tracking-[0.2em] text-slate-500">Anchored scores (0–100)</h3>
                <dl className="mt-3 grid gap-2 sm:grid-cols-2">
                  {(Object.keys(TRAIT_LABELS) as (keyof PsychometricState)[]).map((k) => (
                    <div key={k} className="flex items-center justify-between rounded-md border border-slate-800 bg-slate-900/50 px-3 py-2 text-sm">
                      <dt className="text-slate-300">{TRAIT_LABELS[k]}</dt>
                      <dd className="font-mono text-slate-100">
                        {questionnaireScores[k].toFixed(0)}
                        <span className="ml-2 text-[11px] font-sans text-slate-500">({bands[k]})</span>
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>

              <section className="space-y-4">
                <h3 className="text-xs font-medium uppercase tracking-[0.2em] text-slate-500">Trait notes</h3>
                {sessionReport.questionnaire.traits.map((t) => (
                  <div key={t.trait} className="rounded-md border border-slate-800 bg-slate-900/40 p-4">
                    <p className="text-sm font-medium text-slate-100">
                      {TRAIT_LABELS[t.trait]}
                      <span className="ml-2 text-xs font-normal text-slate-500">· {t.band}</span>
                    </p>
                    <p className="mt-2 text-sm leading-relaxed text-slate-400">{t.text}</p>
                  </div>
                ))}
              </section>

              <section>
                <h3 className="text-xs font-medium uppercase tracking-[0.2em] text-slate-500">Try this week</h3>
                <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-slate-300">
                  {sessionReport.questionnaire.experiments.map((ex, i) => (
                    <li key={i} className="leading-relaxed">
                      {ex}
                    </li>
                  ))}
                </ol>
              </section>

              <p className="text-xs leading-relaxed text-slate-500">{sessionReport.questionnaire.disclaimer}</p>
            </CardContent>
          </Card>

          <Button type="button" variant="outline" onClick={resetSession}>
            Start over
          </Button>
        </div>
      ) : null}
    </div>
  );
}
