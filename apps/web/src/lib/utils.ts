import { createCn } from "cn/config";

/**
 * Class merger that knows the board's type-scale tokens (styles.css @theme).
 * Without this, `text-control` etc. look like colours and get dropped when
 * merged with `text-muted-foreground`.
 */
export const cn = createCn({
  extend: {
    classGroups: {
      "font-size": [{ text: ["title", "intro", "body", "control", "caption", "micro"] }],
      h: [{ h: ["control"] }],
      rounded: [{ rounded: ["card"] }],
    },
  },
});
