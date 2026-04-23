import Link from "next/link";
import { UserButton } from "@clerk/nextjs";
import { ChatComponent } from "@/components/ChatComponent";

export default function ChatPage() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-slate-950 via-slate-950 to-slate-900">
      <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="text-xs font-medium text-slate-400 transition-colors hover:text-slate-200"
          >
            ← Home
          </Link>
          <UserButton afterSignOutUrl="/" />
        </div>
        <header className="space-y-2">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-slate-400">
            Traitline session
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-50">Guided self-insight</h1>
          <p className="max-w-2xl text-sm leading-relaxed text-slate-400">
            Chat first, then a short BFI-10 questionnaire anchors your Big Five snapshot. The API returns a
            narrative report for reflection—not a clinical assessment.
          </p>
        </header>
        <ChatComponent />
      </div>
    </main>
  );
}
