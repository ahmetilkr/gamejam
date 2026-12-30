import type { Season } from "@/modules/events/home-page";
import autumn from "./images/mevsim-guz.png";
import spring from "./images/mevsim-bahar.png";
import summer from "./images/mevsim-yaz.png";
import winter from "./images/mevsim-kis.png";

export const SEASONS: Record<Season, { image: typeof spring; colors: [string, string] }> = {
  bahar: { image: spring, colors: ["#ff8fc0", "#ffffff"] }, yaz: { image: summer, colors: ["#fff3b8", "#ffffff"] },
  guz: { image: autumn, colors: ["#ffcf4a", "#d9482a"] }, kis: { image: winter, colors: ["#ffffff", "#ffffff"] },
};
