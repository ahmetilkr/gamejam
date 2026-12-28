import { cache } from "react";
import { getDb } from "@/db/client";
import { getEventPage } from "@/modules/events/public-page";
import { getActor } from "@/server/request";

export const loadPage = cache(async (slug: string) => getEventPage(getDb(), await getActor(), slug));
