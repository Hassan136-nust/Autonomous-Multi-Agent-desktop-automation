type Pose = "THUMBS_UP" | "OPEN_PALM";

// Count time supported by matching frames. Brief uncertain frames pause the hold.
export function createPoseHold() {
  let pose: Pose | undefined;
  let lastSeen = -Infinity;
  let previousMatched = false;
  let held = 0;
  let fired = false;
  return (candidate: string, now: number) => {
    const gap = now - lastSeen;
    if (gap > 240) {
      pose = undefined;
      held = 0;
      fired = false;
    }
    const matched = candidate === "THUMBS_UP" || candidate === "OPEN_PALM";
    let confirmed: Pose | undefined;
    if (matched) {
      if (candidate !== pose) {
        pose = candidate;
        held = 0;
        fired = false;
      } else if (previousMatched) {
        held += gap;
      }
      lastSeen = now;
      if (!fired && held >= (pose === "OPEN_PALM" ? 650 : 1500)) {
        confirmed = pose;
        fired = true;
      }
    } else if (candidate !== "NONE") {
      pose = undefined;
      held = 0;
      fired = false;
    }
    previousMatched = matched;
    return { confirmed, progress: Math.min(100, Math.floor(100 * held / (pose === "OPEN_PALM" ? 650 : 1500))) };
  };
}
