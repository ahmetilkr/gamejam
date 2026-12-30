import autumnDay from "@/components/home/images/mevsim-guz.png";
import summerDay from "@/components/home/images/mevsim-yaz.png";
import winterDay from "@/components/home/images/mevsim-kis.png";
import type { Season } from "@/modules/events/home-page";
import springDay from "./images/bahce-bahar-gunduz.png";
import springNight from "./images/bahce-bahar-gece.png";
import autumnNight from "./images/bahce-guz-gece.png";
import winterNight from "./images/bahce-kis-gece.png";
import summerNight from "./images/bahce-yaz-gece.png";

const GARDENS: Record<Season, { day: typeof springDay; night: typeof springDay }> = {
  bahar: { day: springDay, night: springNight }, yaz: { day: summerDay, night: summerNight }, guz: { day: autumnDay, night: autumnNight }, kis: { day: winterDay, night: winterNight },
};
/** Mevsimin ağaçlı sahnesi: başvuru sayfasının zemini, etkinlik sayfasının büyük kutusu. */
export const gardenImage = (season: Season, isDay: boolean) => `url("${GARDENS[season][isDay ? "day" : "night"].src}")`;
