import { addCollection } from "@iconify/react";
import lucide from "@iconify-json/lucide/icons.json";

// Registers the full offline Lucide collection on both server and client so
// <Icon> renders synchronously with no network fetch (design-system rule D7).
addCollection(lucide);
