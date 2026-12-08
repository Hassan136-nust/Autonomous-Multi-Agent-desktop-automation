// Both entry points ask the mounted workspace for its current review when the dock opens.
export const openCameraGate = "orrery:open-camera-gate";
export const requestCameraReview = "orrery:request-camera-review";

export type CameraReview = {
  label: string;
  instructions?: string;
  signal: AbortSignal;
  decide: (gesture: "thumbs_up" | "open_palm") => void;
};

export function currentCameraReview(): CameraReview | undefined {
  let review: CameraReview | undefined;
  window.dispatchEvent(new CustomEvent(requestCameraReview, {
    detail: (current: CameraReview) => { review = current; },
  }));
  return review;
}
