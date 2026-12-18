"use client";

import { useEffect, useState } from "react";

/**
 * Is this logo too pale to be read on a light page?
 *
 * Some companies' only logo is white or light grey line art, made for a dark
 * header: on v2's pale one it cannot be seen. The picture is drawn small, and
 * the pixels that are really there are measured. A logo we may not read (a host
 * without CORS) or cannot load counts as fine, and is shown as it always was.
 */
const known = new Map<string, boolean>();

function measure(image: HTMLImageElement): boolean {
  const width = 128;
  const height = Math.max(1, Math.round((image.naturalHeight / Math.max(1, image.naturalWidth)) * width));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return false;
  context.drawImage(image, 0, 0, width, height);
  const { data } = context.getImageData(0, 0, width, height);
  let seen = 0;
  let pale = 0;
  let dark = 0;
  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3] / 255;
    if (alpha < 0.15) continue;
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
    const brightness = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    // Yellow and sky blue are bright and still read well on white, so only washed-out colours count.
    const colour = (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
    seen += alpha;
    if (brightness > 0.6 && colour < 0.45) pale += alpha;
    if (brightness < 0.35) dark += alpha;
  }
  // A logo that fills its whole box brings its own ground. One with dark parts would lose those instead.
  const filled = seen / (width * height);
  return seen > 12 && filled < 0.9 && pale / seen > 0.25 && dark / seen < 0.05;
}

export function usePaleLogo(url: string | null | undefined): boolean {
  const [pale, setPale] = useState(() => (url ? (known.get(url) ?? false) : false));
  useEffect(() => {
    if (!url) return setPale(false);
    const before = known.get(url);
    if (before !== undefined) return setPale(before);
    let live = true;
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
      let answer = false;
      try {
        answer = measure(image);
      } catch {
        answer = false;
      }
      known.set(url, answer);
      if (live) setPale(answer);
    };
    image.src = url;
    return () => {
      live = false;
    };
  }, [url]);
  return pale;
}
