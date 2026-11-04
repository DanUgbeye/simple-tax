import { Icon } from "@iconify/react";
import { cn } from "@/lib/utils";

/**
 * App-level icons (design-system rule D7): Lucide glyph names via the offline
 * Iconify collection registered in @/lib/icons.
 */
export function AppIcon({ name, className }: { name: string; className?: string }) {
  return <Icon icon={`lucide:${name}`} className={cn("size-4 shrink-0", className)} aria-hidden />;
}
