import { ReactNode } from "react";

export function Icon({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <span className={"inline-flex h-5 w-5 items-center justify-center " + className}>{children}</span>;
}
