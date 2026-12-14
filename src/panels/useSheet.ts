import { useEffect, useState } from "react";
import { isSheet } from "../scene/framing";

const coarse = () => window.matchMedia?.("(pointer: coarse)").matches ?? false;
/** Current panel layout: true for the phone bottom sheet. Same rule the camera uses (framing.isSheet). */
export const sheetNow = () => isSheet(window.innerWidth, coarse());

export function useSheet(): boolean {
  const [sheet, setSheet] = useState(sheetNow);
  useEffect(() => {
    const on = () => setSheet(sheetNow());
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return sheet;
}
