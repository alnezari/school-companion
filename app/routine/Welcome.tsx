import { useLayoutEffect, useState } from "react";
import { mascot } from "./model";
import "./welcome.css";

const sessionKey = "home.welcome";
const pilot = mascot("free");
type Phase = "checking" | "boarding" | "flying" | "landed" | null;

// A new browsing session is the web app's closest signal for a cold start.
// Never wait for the routine fetch, and never trap a family behind a splash.
export function useWelcome() {
  const [phase, setPhase] = useState<Phase>("checking");
  const skip = () => setPhase(null);
  useLayoutEffect(() => {
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const navigation = performance.getEntriesByType("navigation")[0] as
      | PerformanceNavigationTiming
      | undefined;
    try {
      if (sessionStorage.getItem(sessionKey)) return setPhase(null);
      sessionStorage.setItem(sessionKey, "1");
    } catch {
      return setPhase(null);
    }
    if (
      motion.matches ||
      document.hidden ||
      (navigation &&
        (navigation.type !== "navigate" ||
          new URL(navigation.name).pathname !== "/"))
    )
      return setPhase(null);

    let cancelled = false;
    const stop = () => {
      cancelled = true;
      setPhase(null);
    };
    const image = new Image();
    image.src = pilot;
    setPhase("boarding");
    let limit = window.setTimeout(stop, 1100);
    image.decode().then(() => {
      if (cancelled) return;
      clearTimeout(limit);
      limit = window.setTimeout(stop, 3800);
      setPhase((value) => (value === "boarding" ? "flying" : value));
    }, stop);
    motion.addEventListener("change", stop);
    document.addEventListener("visibilitychange", stop);
    window.addEventListener("pagehide", stop);
    return () => {
      cancelled = true;
      clearTimeout(limit);
      motion.removeEventListener("change", stop);
      document.removeEventListener("visibilitychange", stop);
      window.removeEventListener("pagehide", stop);
    };
  }, []);
  return { phase, skip, land: () => setPhase("landed") };
}

export function Welcome({
  ar,
  phase,
  skip,
}: {
  ar: boolean;
  phase: Phase;
  skip: () => void;
}) {
  if (!phase || phase === "landed") return null;
  return (
    <button
      type="button"
      className="rt-welcome"
      onClick={skip}
      aria-label={ar ? "تخطّي الترحيب" : "Skip welcome"}
    >
      {phase === "flying" && (
        <span className="rt-takeoff" aria-hidden="true">
          <span className="rt-shadow" />
          <span className="rt-launch">
            <PilotJump />
          </span>
        </span>
      )}
    </button>
  );
}

// The existing illustration supplies every moving part. All the masks share
// its 1092 by 728 coordinate system. The near fold hides the pilot's landing.
function PilotJump() {
  return (
    <svg viewBox="0 0 1092 728" className="rt-jump">
      <defs>
        <image id="rt-art" href={pilot} width="1092" height="728" />
        <clipPath id="rt-hull">
          <path d="M0 418L227 370L324 350L325 467L469 450L581 412L663 338L683 313L1092 254V728H0Z" />
        </clipPath>
        <clipPath id="rt-scarf">
          <path d="M0 152L210 172L359 275L416 288L405 323L346 338L198 357L0 383Z" />
        </clipPath>
        <clipPath id="rt-wing">
          <path d="M-400 -400H1092V259L724 346Q478 423 207 435L-400 780Z" />
        </clipPath>
        <clipPath id="rt-body">
          <path d="M265 0H665V225L690 224L723 251L662 321L572 389L469 418Q461 453 436 442Q420 451 404 439Q380 449 377 425L340 426L335 403L350 374L367 351L389 323L412 290L368 265L263 243Z" />
        </clipPath>
        <clipPath id="rt-hand">
          <path d="M663 234L669 127H814V263L702 272Z" />
        </clipPath>
        <linearGradient id="rt-seat">
          <stop stopColor="#ffc834" />
          <stop offset=".6" stopColor="#a54700" />
          <stop offset="1" stopColor="#e08c08" />
        </linearGradient>
        <linearGradient id="rt-coat">
          <stop stopColor="#056c54" />
          <stop offset=".5" stopColor="#1aba93" />
          <stop offset="1" stopColor="#077b60" />
        </linearGradient>
      </defs>
      <g className="rt-parts">
        <use href="#rt-art" clipPath="url(#rt-hull)" />
        <path fill="#ffd439" d="M216 379L744 310L672 370L267 445Z" />
        <path
          fill="url(#rt-seat)"
          d="M203 438L547 318L663 345L579 397L446 434Z"
        />
        <path
          fill="#ffb20a"
          d="M302 426L646 377L610 433L375 471L325 455L307 479Z"
        />
        <path fill="#ffe991" d="M281 430Q435 426 627 375L618 410L281 461Z" />
        <g clipPath="url(#rt-wing)">
          <g className="rt-hop">
            <g className="rt-flutter">
              <use href="#rt-art" clipPath="url(#rt-scarf)" />
            </g>
            <ellipse cx="457" cy="419" rx="106" ry="103" fill="url(#rt-coat)" />
            <ellipse cx="500" cy="432" rx="53" ry="89" fill="#f6dc9d" />
            <g className="rt-wave">
              <use href="#rt-art" clipPath="url(#rt-hand)" />
            </g>
            <use href="#rt-art" clipPath="url(#rt-body)" />
          </g>
        </g>
      </g>
      <use className="rt-seated" href="#rt-art" />
    </svg>
  );
}

export function Arrival({ phase, skip, land }: ReturnType<typeof useWelcome>) {
  if (phase !== "flying" && phase !== "landed") return null;
  return (
    <img
      src={pilot}
      alt=""
      className="rt-arrival"
      onAnimationEnd={(e) => {
        if (e.animationName === "rt-arrive") land();
        if (e.animationName === "rt-depart") skip();
      }}
    />
  );
}
