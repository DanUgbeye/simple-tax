/**
 * Single icon pipeline for the app (design-system rule D7): Lucide glyphs via
 * Iconify, loaded from the offline @iconify-json/lucide collection — never
 * lucide-react, never hand-drawn SVGs. shadcn primitives import their icons
 * from here so there is exactly one source.
 */
import { Icon } from "@iconify/react";
import type { ComponentProps } from "react";

export type LucideIconProps = Omit<ComponentProps<typeof Icon>, "icon">;

function make(name: string) {
  function LucideIcon(props: LucideIconProps) {
    return <Icon icon={`lucide:${name}`} aria-hidden {...props} />;
  }
  return LucideIcon;
}

export const CheckIcon = make("check");
export const ChevronDownIcon = make("chevron-down");
export const ChevronUpIcon = make("chevron-up");
export const ChevronRight = make("chevron-right");
export const MoreHorizontal = make("ellipsis");
export const XIcon = make("x");
export const PanelLeftIcon = make("panel-left");
export const CircleIcon = make("circle");
export const MinusIcon = make("minus");
export const CircleCheckIcon = make("circle-check");
export const InfoIcon = make("info");
export const Loader2Icon = make("loader-circle");
export const OctagonXIcon = make("octagon-x");
export const TriangleAlertIcon = make("triangle-alert");
