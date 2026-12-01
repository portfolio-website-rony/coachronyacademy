import { createFileRoute, Link } from "@tanstack/react-router";
import { ShieldAlert, Sparkles } from "lucide-react";

export const Route = createFileRoute("/admin/signup")({
  head: () => ({
    meta: [
      { title: "Administrator Access — CoachRony Academy" },
      { name: "description", content: "Administrator access is managed by existing CoachRony Academy administrators." },
      { property: "og:title", content: "Administrator Access — CoachRony Academy" },
      { property: "og:description", content: "Administrator access is managed by existing CoachRony Academy administrators." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SignupPage,
});

function SignupPage() {
  return (
    <div className="grid min-h-screen place-items-center bg-background px-4">
      <div className="glass w-full max-w-md rounded-2xl p-8">
        <div className="mb-6 flex items-center gap-2 font-display text-xl font-bold">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-primary shadow-glow">
            <Sparkles className="h-5 w-5 text-background" />
          </span>
          <span className="text-gradient">CoachRony Admin</span>
        </div>
        <div className="mt-5 flex items-start gap-3 rounded-xl border border-destructive/20 bg-destructive/5 p-4">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
          <p className="text-sm text-muted-foreground">
            Administrator access cannot be created here. Ask an existing administrator to grant access.
          </p>
        </div>
        <p className="mt-5 text-center text-xs text-muted-foreground">
          <Link to="/admin/login" className="text-primary-glow hover:underline">
            Back to sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
