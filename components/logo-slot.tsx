export function LogoSlot({ hasLogo }: { hasLogo: boolean }) {
  return (
    <div
      className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-lg border border-dashed border-[#E6C35C] bg-[#13315C]"
      aria-label={hasLogo ? "Swiss Realty Group" : "Logo slot"}
    >
      {hasLogo ? (
        // The slot stays in the header. Drop a file at public/logo.svg to fill it.
        // eslint-disable-next-line @next/next/no-img-element
        <img src="/logo.svg" alt="" className="h-10 w-10 object-contain" />
      ) : (
        <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#E6C35C]">Logo</span>
      )}
    </div>
  );
}
