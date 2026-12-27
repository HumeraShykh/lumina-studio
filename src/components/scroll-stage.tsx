"use client";

import { useEffect } from "react";
import gsap from "gsap";
import * as ScrollTriggerModule from "gsap/ScrollTrigger";

// Namespace import keeps this working whether the runtime loads the ESM or the CommonJS build.
const ScrollTrigger =
  (ScrollTriggerModule as unknown as { ScrollTrigger?: typeof ScrollTriggerModule.ScrollTrigger }).ScrollTrigger ??
  (ScrollTriggerModule as unknown as { default: typeof ScrollTriggerModule.ScrollTrigger }).default;

export function ScrollStage() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    gsap.registerPlugin(ScrollTrigger);
    const context = gsap.context(() => {
      gsap.utils.toArray<HTMLElement>("[data-reveal]").forEach((element) => {
        const alreadyVisible = element.getBoundingClientRect().top < window.innerHeight * 0.85;
        gsap.fromTo(
          element,
          alreadyVisible ? { y: 0, opacity: 1, rotateX: 0 } : { y: 56, opacity: 0.15, rotateX: 8 },
          {
            y: 0,
            opacity: 1,
            rotateX: 0,
            ease: "none",
            scrollTrigger: {
              trigger: element,
              start: "top 92%",
              end: "top 58%",
              scrub: 0.45,
            },
          },
        );
      });
      gsap.utils.toArray<HTMLElement>("[data-parallax]").forEach((element) => {
        const depth = Number(element.dataset.parallax || "24");
        gsap.fromTo(
          element,
          { y: depth },
          {
            y: -depth,
            ease: "none",
            scrollTrigger: {
              trigger: element,
              start: "top bottom",
              end: "bottom top",
              scrub: 0.6,
            },
          },
        );
      });
    });
    return () => context.revert();
  }, []);
  return null;
}
