import { useState } from "react";

const MARQUEE_START_MS = Date.now();
const MARQUEE_DURATION_SEC = 60;

const Marquee = () => {
  const text = "STAY. EXPLORE. DISCOVER. EXPERIENCE.";
  const [offsetSec] = useState(
    () => ((Date.now() - MARQUEE_START_MS) / 1000) % MARQUEE_DURATION_SEC
  );

  return (
    <div className="sticky top-0 z-[100] h-8 bg-primary text-primary-foreground overflow-hidden flex items-center w-full">
      <div
        className="animate-marquee whitespace-nowrap flex w-max"
        style={{ animationDelay: `-${offsetSec.toFixed(3)}s` }}
      >
        {[...Array(20)].map((_, i) => (
          <span key={i} className="text-xs font-semibold tracking-wider mx-8">
            {text}
          </span>
        ))}
      </div>
    </div>
  );
};

export default Marquee;
