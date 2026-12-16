import { Link } from "@tanstack/react-router";

export function LogoMark({ className = "h-11 w-11" }: { className?: string }) {
  return <img src="/favicon.svg" alt="" className={className} width={44} height={44} />;
}

export function Brand() {
  return (
    <Link to="/" className="flex min-w-0 items-center gap-3">
      <LogoMark className="h-11 w-11 shrink-0 rounded-2xl shadow-(--shadow-glow)" />
      <span className="min-w-0">
        <span className="block truncate text-lg leading-tight font-black text-navy">14-Maktab</span>
        <span className="block truncate text-xs font-semibold text-muted-foreground">Bilim – kelajak kaliti!</span>
      </span>
    </Link>
  );
}
