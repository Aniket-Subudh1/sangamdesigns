"use client";

import { Flip } from "gsap/Flip";
import { gsap } from "./gsap";

/* Only for pages that rearrange photos or cards, so the others don't download it. */
if (typeof window !== "undefined") gsap.registerPlugin(Flip);

export { Flip };
