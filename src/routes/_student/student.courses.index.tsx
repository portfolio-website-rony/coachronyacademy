import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuthUser } from "@/lib/auth/use-auth-user";
import { toast } from "sonner";
import { BookOpen } from "lucide-react";

export const Route = createFileRoute("/_student/student/courses/")({
  head: () => ({ meta: [{ title: "Course Catalog — CoachRony" }] }),
  component: CatalogPage,
});

type Course = {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  cover_url: string | null;
  level: string;
  category: string | null;
  price: number;
  discount_price: number | null;
  currency: string;
};

function effectivePrice(c: Course) {
  return c.discount_price !== null && c.discount_price !== undefined ? c.discount_price : c.price;
}
function isFree(c: Course) {
  return Number(effectivePrice(c)) <= 0;
}
function fmtPrice(amount: number, currency: string) {
  const sym = currency === "BDT" ? "৳" : currency === "USD" ? "$" : `${currency} `;
  return `${sym}${Number(amount).toLocaleString()}`;
}

function CatalogPage() {
  const { session } = useAuthUser();
  const [courses, setCourses] = useState<Course[] | null>(null);
  const [enrollmentStatuses, setEnrollmentStatuses] = useState<Map<string, string>>(new Map());
  const [busy, setBusy] = useState<string | null>(null);

  async function load() {
    const [{ data: c }, { data: e }] = await Promise.all([
      supabase
        .from("courses")
        .select("id,title,slug,description,cover_url,level,category,price,discount_price,currency")
        .eq("published", true)
        .order("display_order"),
      session
        ? supabase.from("enrollments").select("course_id,status").eq("user_id", session.user.id)
        : Promise.resolve({ data: [] as any[] }),
    ]);
    setCourses((c as Course[]) ?? []);
    setEnrollmentStatuses(new Map((e ?? []).map((x: any) => [x.course_id, x.status])));
  }
  useEffect(() => {
    void load();
  }, [session]);

  async function enroll(courseId: string) {
    if (!session) return;
    setBusy(courseId);
    const { error } = await supabase
      .from("enrollments")
      .insert({ course_id: courseId, user_id: session.user.id, status: "active" });
    setBusy(null);
    if (error && !/duplicate|unique/i.test(error.message)) return toast.error(error.message);
    toast.success("Enrolled!");
    void load();
  }

  function CourseCard({ c, enrollmentStatus }: { c: Course; enrollmentStatus: string | null }) {
    const free = isFree(c);
    const eff = effectivePrice(c);
    const hasDiscount = !free && c.discount_price !== null && c.discount_price !== undefined && Number(c.discount_price) < Number(c.price);
    return (
      <div className="glass overflow-hidden rounded-2xl">
        <div className="aspect-video relative bg-gradient-primary/30">
          {c.cover_url ? (
            <img src={c.cover_url} alt={c.title} className="h-full w-full object-cover" />
          ) : (
            <div className="grid h-full place-items-center text-primary-glow/60">
              <BookOpen className="h-10 w-10" />
            </div>
          )}
          <span
            className={`absolute right-2 top-2 rounded-full px-2 py-0.5 text-[11px] font-semibold backdrop-blur ${
              free ? "bg-emerald-500/90 text-background" : "bg-background/80 text-foreground"
            }`}
          >
            {free ? "Free" : fmtPrice(eff, c.currency)}
          </span>
        </div>
        <div className="space-y-3 p-4">
          <div>
            <h3 className="font-display text-lg font-bold">{c.title}</h3>
            <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{c.description}</p>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="rounded-full bg-white/5 px-2 py-0.5 capitalize">{c.level}</span>
            {c.category && <span>· {c.category}</span>}
            {hasDiscount && (
              <span className="ml-auto line-through opacity-60">{fmtPrice(c.price, c.currency)}</span>
            )}
          </div>
          {enrollmentStatus === "active" || enrollmentStatus === "completed" ? (
            <Link
              to="/student/courses/$slug"
              params={{ slug: c.slug }}
              className="block rounded-xl bg-gradient-primary px-3 py-2 text-center text-sm font-semibold text-background"
            >
              Continue →
            </Link>
          ) : enrollmentStatus ? (
            <p className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-center text-sm text-destructive">
              Access revoked
            </p>
          ) : free ? (
            <button
              onClick={() => enroll(c.id)}
              disabled={busy === c.id}
              className="w-full rounded-xl border border-primary/40 px-3 py-2 text-sm font-semibold text-primary-glow hover:bg-primary/10 disabled:opacity-50"
            >
              {busy === c.id ? "Enrolling…" : "Enroll free"}
            </button>
          ) : (
            <Link
              to="/courses/$slug/checkout"
              params={{ slug: c.slug }}
              className="block rounded-xl bg-gradient-primary px-3 py-2 text-center text-sm font-semibold text-background"
            >
              Enroll now — {fmtPrice(eff, c.currency)}
            </Link>
          )}
        </div>
      </div>
    );
  }

  if (courses === null) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold sm:text-3xl">My courses</h1>
        </div>
        <div className="glass h-40 animate-pulse rounded-2xl" />
      </div>
    );
  }

  const enrolledCourses = courses.filter((c) => enrollmentStatuses.has(c.id));
  const availableCourses = courses.filter((c) => !enrollmentStatuses.has(c.id));

  return (
    <div className="space-y-10">
      <section className="space-y-4">
        <div>
          <h1 className="font-display text-2xl font-bold sm:text-3xl">My courses</h1>
          <p className="text-sm text-muted-foreground">
            Courses you have enrolled in. Continue where you left off.
          </p>
        </div>
        {enrolledCourses.length === 0 ? (
          <div className="glass rounded-2xl p-8 text-center text-sm text-muted-foreground">
            You haven't enrolled in any course yet — browse below to get started.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {enrolledCourses.map((c) => (
              <CourseCard key={c.id} c={c} enrollmentStatus={enrollmentStatuses.get(c.id) ?? null} />
            ))}
          </div>
        )}
      </section>

      {availableCourses.length > 0 && (
        <section className="space-y-4">
          <div>
            <h2 className="font-display text-xl font-bold sm:text-2xl">Browse more courses</h2>
            <p className="text-sm text-muted-foreground">Pick a course to enroll and start learning.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {availableCourses.map((c) => (
              <CourseCard key={c.id} c={c} enrollmentStatus={null} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
