import Link from "next/link";
import {
  SignedIn,
  SignedOut,
  SignInButton,
  SignUpButton,
  UserButton,
} from "@clerk/nextjs";
import { ArrowRight, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-950 via-slate-950 to-slate-900 text-slate-50">
      <header className="border-b border-slate-800/80">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-4">
          <div className="flex items-center gap-2">
            <MessageCircle className="h-8 w-8 text-primary" aria-hidden />
            <span className="text-lg font-semibold tracking-tight">Traitline</span>
          </div>
          <nav className="flex items-center gap-2 sm:gap-3">
            <SignedOut>
              <SignInButton mode="modal" fallbackRedirectUrl="/chat">
                <Button variant="ghost" size="sm" className="text-slate-300">
                  Sign in
                </Button>
              </SignInButton>
              <SignUpButton mode="modal" fallbackRedirectUrl="/chat">
                <Button size="sm">Sign up</Button>
              </SignUpButton>
            </SignedOut>
            <SignedIn>
              <UserButton afterSignOutUrl="/" />
            </SignedIn>
          </nav>
        </div>
      </header>

      <section className="mx-auto max-w-5xl px-4 pb-20 pt-16 sm:pt-24">
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-slate-400">Self-insight, not a survey</p>
        <h1 className="mt-3 max-w-3xl text-4xl font-semibold tracking-tight sm:text-5xl">
          Know yourself in conversation—not checkbox after checkbox
        </h1>
        <p className="mt-6 max-w-2xl text-lg leading-relaxed text-slate-400">
          Traitline guides you through a real dialogue about how you think and act, then helps you see your
          Big Five style in plain language. Built for personal reflection, not labels or clinical decisions.
        </p>

        <div className="mt-10 flex flex-wrap items-center gap-3">
          <SignedOut>
            <SignInButton mode="modal" fallbackRedirectUrl="/chat">
              <Button className="h-12 gap-2 px-6 text-base">
                Sign in to start <ArrowRight className="h-4 w-4" aria-hidden />
              </Button>
            </SignInButton>
            <SignUpButton mode="modal" fallbackRedirectUrl="/chat">
              <Button variant="outline" className="h-12 px-6 text-base">
                Create an account
              </Button>
            </SignUpButton>
            <p className="w-full text-sm text-slate-500 sm:w-auto sm:pl-2">
              Or use{" "}
              <Link href="/sign-in" className="text-primary underline-offset-4 hover:underline">
                full-page sign in
              </Link>
              .
            </p>
          </SignedOut>
          <SignedIn>
            <Button asChild className="h-12 gap-2 px-6 text-base">
              <Link href="/chat">
                Open session <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </Button>
          </SignedIn>
        </div>

        <ul className="mt-20 grid gap-6 sm:grid-cols-3">
          {[
            {
              title: "Talk first, then anchor it",
              body: "A short questionnaire after the chat grounds your story in a Big Five snapshot, so the numbers connect to what you actually said.",
            },
            {
              title: "A report you can use",
              body: "Get a written narrative you can reread and share if you want—an honest mirror, not a pass-or-fail scorecard.",
            },
            {
              title: "Reflection, not a verdict",
              body: "No pass-or-fail framing and no medical claims—just a calmer way to notice how you tend to show up, at work and with others.",
            },
          ].map((item) => (
            <li
              key={item.title}
              className="rounded-xl border border-slate-800/80 bg-slate-900/40 p-5 shadow-sm backdrop-blur"
            >
              <h2 className="font-medium text-slate-100">{item.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">{item.body}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
