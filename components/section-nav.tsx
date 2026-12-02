export function SectionNav({ current }: { current: "pipeline" | "goals" | "summary" | "people" | "emails" }) {
  const links: Array<{ href: string; id: "pipeline" | "goals" | "summary" | "people" | "emails"; label: string }> = [
    { href: "/", id: "pipeline", label: "Pipeline" },
    { href: "/people", id: "people", label: "People" },
    { href: "/emails", id: "emails", label: "Emails" },
    { href: "/goals", id: "goals", label: "Goals" },
    { href: "/summary", id: "summary", label: "This week" },
  ];
  return (
    <nav className="flex flex-wrap gap-2" aria-label="Sections">
      {links.map((link) => (
        <a
          key={link.id}
          href={link.href}
          aria-current={current === link.id ? "page" : undefined}
          className={`rounded-full px-3 py-1.5 text-sm font-semibold ${
            current === link.id ? "bg-[#C9A227] text-[#0B2545]" : "border border-white/30 text-white"
          }`}
        >
          {link.label}
        </a>
      ))}
    </nav>
  );
}
