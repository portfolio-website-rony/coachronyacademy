import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuthUser } from "@/lib/auth/use-auth-user";
import { formatPrice, formatDuration, youtubeEmbedUrl } from "@/lib/format";
import { CountdownTimer } from "@/components/learn/CountdownTimer";
import { Button } from "@/components/ui/button";
import {
  Check, Play, Clock, BarChart3, Globe, GraduationCap, Star,
  ChevronDown, Sparkles, Users, Award, ShieldCheck,
} from "lucide-react";

export const Route = createFileRoute("/courses/$slug")({
  head: ({ params }) => ({
    meta: [
      { title: `${params.slug} Course — CoachRony Academy` },
      { name: "description", content: "View the course curriculum, lessons, pricing, and enrollment details at CoachRony Academy." },
      { property: "og:title", content: `${params.slug} Course — CoachRony Academy` },
      { property: "og:description", content: "View course lessons, curriculum, and enrollment details at CoachRony Academy." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CourseSalesPage,
});

type Course = {
  id: string; title: string; slug: string; tagline: string | null; description: string | null;
  long_description: string | null; cover_url: string | null; promo_video_url: string | null;
  level: string; category: string | null; language: string; duration_minutes: number;
  price: number; discount_price: number | null; currency: string;
  instructor_name: string | null; instructor_bio: string | null; instructor_avatar_url: string | null;
  learn_outcomes: string[]; who_for: string[]; requirements: string[];
  offer_ends_at: string | null;
  payment_methods_enabled: Record<string, boolean>;
  published: boolean;
};
type Module = { id: string; title: string; display_order: number };
type Lesson = { id: string; module_id: string; title: string; duration_seconds: number; is_preview: boolean; display_order: number };
type Faq = { id: string; question: string; answer: string };
type Testimonial = { id: string; author: string; role: string | null; quote: string; rating: number; avatar_url: string | null };

function CourseSalesPage() {
  const { slug } = Route.useParams();
  const { session } = useAuthUser();
  const navigate = useNavigate();
  const [course, setCourse] = useState<Course | null>(null);
  const [modules, setModules] = useState<Module[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [faqs, setFaqs] = useState<Faq[]>([]);
  const [testimonials, setTestimonials] = useState<Testimonial[]>([]);
  const [enrolled, setEnrolled] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data: c } = await supabase
        .from("courses").select("*").eq("slug", slug).eq("published", true).maybeSingle();
      if (cancelled) return;
      if (!c) { setLoading(false); return; }
      const course = c as unknown as Course;
      setCourse(course);
      const [{ data: m }, { data: f }, { data: t }] = await Promise.all([
        supabase.from("course_modules").select("*").eq("course_id", course.id).order("display_order"),
        supabase.from("course_faqs").select("*").eq("course_id", course.id).order("display_order"),
        supabase.from("course_testimonials").select("*").eq("course_id", course.id).order("display_order"),
      ]);
      setModules((m as Module[]) ?? []);
      setFaqs((f as Faq[]) ?? []);
      setTestimonials((t as Testimonial[]) ?? []);
      if (m && m.length) {
        const { data: l } = await supabase.from("course_lessons")
          .select("id,module_id,title,duration_seconds,is_preview,display_order")
          .in("module_id", m.map((x: any) => x.id)).order("display_order");
        setLessons((l as Lesson[]) ?? []);
      }
      if (session) {
        const { data: e } = await supabase.from("enrollments")
          .select("id").eq("course_id", course.id).eq("user_id", session.user.id).maybeSingle();
        setEnrolled(!!e);
      }
      // fire and forget view tracking
      supabase.from("course_views").insert({
        course_id: course.id,
        user_id: session?.user.id ?? null,
        referrer: typeof document !== "undefined" ? document.referrer : null,
      }).then(() => {});
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [slug, session]);

  if (loading) return <div className="container mx-auto max-w-6xl px-4 py-20"><div className="glass h-96 animate-pulse rounded-3xl" /></div>;
  if (!course) return (
    <div className="container mx-auto max-w-3xl px-4 py-20 text-center">
      <h1 className="font-display text-3xl font-bold">Course not found</h1>
      <p className="mt-3 text-muted-foreground">এই course টি available নেই।</p>
      <Link to="/programs" className="mt-6 inline-block rounded-xl bg-gradient-primary px-5 py-2.5 text-sm font-semibold text-background">Browse all programs</Link>
    </div>
  );

  const finalPrice = course.discount_price ?? course.price;
  const hasDiscount = course.discount_price !== null && course.discount_price < course.price;
  const isFree = finalPrice === 0;
  const totalLessons = lessons.length;
  const lessonsTotalMin = Math.round(lessons.reduce((s, l) => s + (l.duration_seconds || 0), 0) / 60);
  const displayDurationMin = lessonsTotalMin > 0 ? lessonsTotalMin : course.duration_minutes;
  const promoEmbed = youtubeEmbedUrl(course.promo_video_url);

  function onEnroll() {
    if (!course) return;
    if (enrolled) {
      navigate({ to: "/student/courses/$slug", params: { slug: course.slug } });
      return;
    }
    if (!session) {
      navigate({ to: "/login", search: { returnTo: `/courses/${course.slug}/checkout` } as any });
      return;
    }
    navigate({ to: "/courses/$slug/checkout", params: { slug: course.slug } });
  }

  return (
    <div className="course-detail-page relative min-h-screen pb-24">
      <header className="mx-auto max-w-6xl px-3 pt-4 sm:px-4 sm:pt-8">
        <div className="grid grid-cols-[minmax(0,1fr)_38%] gap-2 rounded-lg border border-course-line bg-course-surface p-2.5 sm:gap-4 sm:p-4">
          <div className="flex min-w-0 flex-col justify-center gap-2 sm:gap-4">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-md border border-course-line bg-course-accent/10 px-2 py-1 text-[10px] font-semibold text-course-accent sm:text-xs">
                <Sparkles className="h-3 w-3" /> {course.category ?? "AI Course"}
              </span>
              <span className="rounded-md border border-border bg-background/40 px-2 py-1 text-[10px] capitalize text-muted-foreground sm:text-xs">{course.level}</span>
            </div>
            <div className="space-y-1.5 sm:space-y-2">
              <h1 className="break-words font-display text-lg font-bold leading-tight sm:text-3xl">{course.title}</h1>
              {course.tagline && <p className="text-xs leading-relaxed text-muted-foreground sm:text-base">{course.tagline}</p>}
            </div>
            {course.offer_ends_at && new Date(course.offer_ends_at) > new Date() && (
              <div className="space-y-1">
                <p className="text-[9px] font-semibold uppercase text-course-accent sm:text-xs">⚡ Limited time offer ends in</p>
                <CountdownTimer endsAt={course.offer_ends_at} />
              </div>
            )}
            <div className="flex flex-wrap gap-1.5 sm:gap-2">
              <Button onClick={onEnroll} className="h-auto min-h-8 whitespace-normal rounded-md bg-course-accent px-2.5 py-1.5 text-left text-[10px] font-semibold text-background hover:bg-course-accent/90 sm:px-4 sm:py-2.5 sm:text-sm">
                {enrolled ? "Continue learning →" : isFree ? "Enroll free" : `Enroll for ${formatPrice(finalPrice, course.currency)}`}
              </Button>
              {promoEmbed && (
                <a href="#promo" className="inline-flex items-center gap-1 rounded-md border border-course-line px-2 py-1.5 text-[10px] font-semibold hover:bg-course-accent/10 sm:px-3 sm:py-2 sm:text-sm">
                  <Play className="h-3 w-3 sm:h-4 sm:w-4" /> Watch promo
                </a>
              )}
            </div>
          </div>
          <div id="promo" className="relative min-w-0 self-center overflow-hidden rounded-md border border-course-line bg-background">
            {promoEmbed ? (
              <div className="aspect-video">
                <iframe title={`${course.title} course preview`} src={promoEmbed} className="h-full w-full" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen />
              </div>
            ) : course.cover_url ? (
              <img src={course.cover_url} alt={course.title} className="aspect-video w-full object-cover" />
            ) : (
              <div className="grid aspect-video place-items-center bg-course-accent/10">
                <GraduationCap className="h-8 w-8 text-course-accent sm:h-16 sm:w-16" />
              </div>
            )}
          </div>
        </div>

        <div className="mt-2 grid grid-cols-2 divide-x divide-course-line overflow-hidden rounded-lg border border-course-line bg-course-surface sm:grid-cols-4">
          <div className="flex items-center gap-1.5 px-2 py-2 text-[10px] text-muted-foreground sm:gap-2 sm:px-3 sm:text-xs"><Clock className="h-3.5 w-3.5 shrink-0 text-course-accent" />{formatDuration(displayDurationMin)}</div>
          <div className="flex items-center gap-1.5 border-t border-course-line px-2 py-2 text-[10px] capitalize text-muted-foreground sm:border-t-0 sm:gap-2 sm:px-3 sm:text-xs"><BarChart3 className="h-3.5 w-3.5 shrink-0 text-course-accent" />{course.level}</div>
          <div className="flex items-center gap-1.5 border-t border-course-line px-2 py-2 text-[10px] text-muted-foreground sm:border-t-0 sm:gap-2 sm:px-3 sm:text-xs"><Globe className="h-3.5 w-3.5 shrink-0 text-course-accent" />{course.language === "bn" ? "Bangla" : "English"}</div>
          {totalLessons > 0 && <div className="flex items-center gap-1.5 border-t border-course-line px-2 py-2 text-[10px] text-muted-foreground sm:border-t-0 sm:gap-2 sm:px-3 sm:text-xs"><Play className="h-3.5 w-3.5 shrink-0 text-course-accent" />{totalLessons} lessons</div>}
        </div>
      </header>

      <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)_102px] items-start gap-2 px-3 py-5 sm:grid-cols-[minmax(0,1fr)_240px] sm:gap-5 sm:px-4 sm:py-8 lg:grid-cols-[minmax(0,1fr)_280px]">
        <main className="min-w-0 space-y-7 sm:space-y-10">
          {modules.length > 0 && (
            <Section title="Course curriculum" subtitle={`${modules.length} modules · ${totalLessons} lessons`}>
              <div className="space-y-1.5 sm:space-y-2">
                {modules.map((m, idx) => (
                  <ModuleAccordion key={m.id} index={idx + 1} module={m} lessons={lessons.filter((l) => l.module_id === m.id)} />
                ))}
              </div>
            </Section>
          )}

          {course.long_description && (
            <Section title="About this course">
              <p className="whitespace-pre-line text-xs leading-relaxed text-muted-foreground sm:text-base">{course.long_description}</p>
            </Section>
          )}

          {course.learn_outcomes.length > 0 && (
            <Section title="What you'll learn">
              <div className="grid gap-1.5 sm:grid-cols-2 sm:gap-2">
                {course.learn_outcomes.map((o, i) => (
                  <div key={i} className="flex items-start gap-2 rounded-md border border-course-line bg-course-surface p-2 sm:gap-3 sm:p-3">
                    <div className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-course-accent/15"><Check className="h-3 w-3 text-course-accent" /></div>
                    <span className="text-[11px] leading-relaxed sm:text-sm">{o}</span>
                  </div>
                ))}
              </div>
            </Section>
          )}

          {(course.who_for.length > 0 || course.requirements.length > 0) && (
            <div className="grid gap-5 sm:grid-cols-2 sm:gap-6">
              {course.who_for.length > 0 && (
                <Section title="Who this is for">
                  <ul className="space-y-2 text-xs sm:text-sm">
                    {course.who_for.map((w, i) => <li key={i} className="flex items-start gap-2"><Users className="mt-0.5 h-4 w-4 shrink-0 text-course-accent" /> {w}</li>)}
                  </ul>
                </Section>
              )}
              {course.requirements.length > 0 && (
                <Section title="Requirements">
                  <ul className="space-y-2 text-xs sm:text-sm">
                    {course.requirements.map((r, i) => <li key={i} className="flex items-start gap-2"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-course-accent" /> {r}</li>)}
                  </ul>
                </Section>
              )}
            </div>
          )}

          {course.instructor_name && (
            <Section title="Your instructor">
              <div className="flex flex-col gap-3 rounded-lg border border-course-line bg-course-surface p-3 sm:flex-row sm:items-center sm:p-4">
                <div className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-md bg-course-accent/10 sm:h-16 sm:w-16">
                  {course.instructor_avatar_url ? <img src={course.instructor_avatar_url} alt={course.instructor_name} className="h-full w-full object-cover" /> : <Award className="h-7 w-7 text-course-accent" />}
                </div>
                <div>
                  <h3 className="font-display text-base font-bold sm:text-xl">{course.instructor_name}</h3>
                  {course.instructor_bio && <p className="mt-1 text-xs text-muted-foreground sm:text-sm">{course.instructor_bio}</p>}
                </div>
              </div>
            </Section>
          )}

          {faqs.length > 0 && (
            <Section title="Frequently asked questions">
              <div className="space-y-1.5 sm:space-y-2">
                {faqs.map((f) => <FaqItem key={f.id} faq={f} />)}
              </div>
            </Section>
          )}

          {testimonials.length > 0 && (
            <Section title="Student reviews">
              <div className="grid gap-2 sm:grid-cols-2 sm:gap-3">
                {testimonials.map((t) => (
                  <div key={t.id} className="rounded-lg border border-course-line bg-course-surface p-3 sm:p-4">
                    <div className="flex gap-0.5">
                      {Array.from({ length: t.rating }).map((_, i) => <Star key={i} className="h-3.5 w-3.5 fill-course-accent text-course-accent" />)}
                    </div>
                    <p className="mt-2 text-xs leading-relaxed sm:text-sm">"{t.quote}"</p>
                    <div className="mt-3 text-[10px] sm:text-xs">
                      <div className="font-semibold">{t.author}</div>
                      {t.role && <div className="text-muted-foreground">{t.role}</div>}
                    </div>
                  </div>
                ))}
              </div>
            </Section>
          )}

          <div className="rounded-lg border border-course-line bg-course-surface p-4 text-center sm:p-7">
            <h2 className="font-display text-lg font-bold sm:text-2xl">Ready to start?</h2>
            <p className="mt-1 text-xs text-muted-foreground sm:text-sm">আজই enroll করুন — lifetime access।</p>
            <Button onClick={onEnroll} className="mt-4 h-auto rounded-md bg-course-accent px-4 py-2 text-xs font-semibold text-background hover:bg-course-accent/90 sm:text-sm">
              {enrolled ? "Continue learning →" : isFree ? "Enroll free" : `Enroll for ${formatPrice(finalPrice, course.currency)}`}
            </Button>
          </div>
        </main>

        <aside className="sticky top-3 sm:top-6">
          <div className="space-y-2 rounded-lg border border-course-line bg-course-surface p-2 sm:space-y-4 sm:p-4">
            <div>
              <div className="flex flex-col items-start gap-0.5 sm:flex-row sm:items-baseline sm:gap-2">
                <span className="font-display text-base font-bold text-course-accent sm:text-3xl">{formatPrice(finalPrice, course.currency)}</span>
                {hasDiscount && <span className="text-[9px] text-muted-foreground line-through sm:text-sm">{formatPrice(course.price, course.currency)}</span>}
              </div>
              {hasDiscount && <div className="mt-1 inline-flex rounded border border-course-line bg-course-accent/10 px-1.5 py-0.5 text-[8px] font-semibold text-course-accent sm:text-xs">Save {Math.round(((course.price - (course.discount_price ?? 0)) / course.price) * 100)}%</div>}
            </div>
            <Button onClick={onEnroll} className="h-auto min-h-8 w-full whitespace-normal rounded-md bg-course-accent px-1.5 py-2 text-[9px] font-semibold text-background hover:bg-course-accent/90 sm:px-3 sm:text-sm">
              {enrolled ? "Continue learning →" : isFree ? "Enroll free" : "Enroll Now"}
            </Button>
            <ul className="space-y-1.5 text-[9px] leading-snug text-muted-foreground sm:space-y-2 sm:text-xs">
              <li className="flex items-start gap-1"><Check className="mt-0.5 h-3 w-3 shrink-0 text-course-accent sm:h-4 sm:w-4" /> Lifetime access</li>
              <li className="flex items-start gap-1"><Check className="mt-0.5 h-3 w-3 shrink-0 text-course-accent sm:h-4 sm:w-4" /> Community support</li>
              <li className="flex items-start gap-1"><Check className="mt-0.5 h-3 w-3 shrink-0 text-course-accent sm:h-4 sm:w-4" /> Certificate of completion</li>
              <li className="flex items-start gap-1"><Check className="mt-0.5 h-3 w-3 shrink-0 text-course-accent sm:h-4 sm:w-4" /> Mobile + desktop friendly</li>
            </ul>
          </div>
        </aside>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-course-line bg-background/95 p-2 backdrop-blur sm:p-3 lg:hidden">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-1 sm:px-2">
          <div>
            <div className="text-[10px] text-muted-foreground">{hasDiscount && <span className="line-through">{formatPrice(course.price, course.currency)}</span>}</div>
            <div className="font-display text-base font-bold text-course-accent sm:text-xl">{formatPrice(finalPrice, course.currency)}</div>
          </div>
          <Button onClick={onEnroll} className="h-auto min-h-9 flex-1 rounded-md bg-course-accent px-4 py-2 text-xs font-semibold text-background hover:bg-course-accent/90 sm:text-sm">
            {enrolled ? "Continue →" : isFree ? "Enroll free" : "Enroll Now"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4">
      <div>
        <h2 className="font-display text-base font-bold sm:text-xl">{title}</h2>
        {subtitle && <p className="mt-0.5 text-[10px] text-muted-foreground sm:text-xs">{subtitle}</p>}
      </div>
      {children}
    </section>
  );
}

function ModuleAccordion({ index, module: m, lessons }: { index: number; module: Module; lessons: Lesson[] }) {
  const [open, setOpen] = useState(index === 1);
  return (
    <div className="overflow-hidden rounded-md border border-course-line bg-course-surface">
      <Button type="button" variant="ghost" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="h-auto w-full justify-between gap-2 rounded-none px-2 py-2 text-left hover:bg-course-accent/5 sm:gap-3 sm:px-3 sm:py-3">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded border border-course-line bg-course-accent/10 text-[10px] font-bold text-course-accent sm:h-8 sm:w-8 sm:text-xs">{index}</span>
          <div>
            <div className="text-[10px] font-semibold leading-snug sm:text-sm">{m.title}</div>
            <div className="text-[9px] text-muted-foreground sm:text-xs">{lessons.length} lessons</div>
          </div>
        </div>
        <ChevronDown className={`h-4 w-4 shrink-0 transition-transform sm:h-5 sm:w-5 ${open ? "rotate-180" : ""}`} />
      </Button>
      {open && lessons.length > 0 && (
        <ul className="divide-y divide-course-line border-t border-course-line">
          {lessons.map((l) => (
            <li key={l.id} className="flex items-center justify-between gap-1 px-2 py-2 text-[10px] sm:gap-2 sm:px-3 sm:py-2.5 sm:text-xs">
              <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
                <Play className="h-3 w-3 shrink-0 text-course-accent" />
                <span className="truncate">{l.title}</span>
                {l.is_preview && <span className="shrink-0 rounded border border-course-line bg-course-accent/10 px-1 py-0.5 text-[8px] font-semibold text-course-accent sm:px-1.5 sm:text-[10px]">Preview</span>}
              </div>
              {l.duration_seconds > 0 && <span className="shrink-0 text-[9px] text-muted-foreground sm:text-[10px]">{Math.ceil(l.duration_seconds / 60)} min</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function FaqItem({ faq }: { faq: Faq }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="overflow-hidden rounded-md border border-course-line bg-course-surface">
      <Button type="button" variant="ghost" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="h-auto w-full justify-between gap-2 rounded-none px-2.5 py-2.5 text-left hover:bg-course-accent/5 sm:gap-4 sm:px-3 sm:py-3">
        <span className="text-[10px] font-medium leading-snug sm:text-sm">{faq.question}</span>
        <ChevronDown className={`h-4 w-4 shrink-0 transition-transform sm:h-5 sm:w-5 ${open ? "rotate-180" : ""}`} />
      </Button>
      {open && <div className="border-t border-course-line px-2.5 py-2.5 text-[10px] leading-relaxed text-muted-foreground sm:px-3 sm:py-3 sm:text-xs">{faq.answer}</div>}
    </div>
  );
}
