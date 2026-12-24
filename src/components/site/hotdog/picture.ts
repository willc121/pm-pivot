import { photo } from "@/content/photo";

export type Shot = {
  /** What fills the screen. */
  src: string;
  alt: string;
  credit?: string;
  /** Width over height. */
  ratio: number;
  /** The same picture, small enough to send. */
  send: Promise<string>;
  /** The point it's cut around, when it was cut to the shape of the screen. It always fills the screen then. */
  peak?: string;
  /** Shows until the picture has loaded. */
  preview?: string;
  /** Already on screen, as the last frame of the live view. */
  frozen?: boolean;
};

/** The longest side of what gets sent, in pixels. */
const LONGEST = 1024;

async function load(src: string) {
  const image = new Image();
  await new Promise((resolve, reject) => {
    image.onload = resolve;
    image.onerror = reject;
    image.src = src;
  });
  // Decodes off the main thread where it can. Drawing does it anyway if this fails.
  await image.decode().catch(() => {});
  return image;
}

type Cut = { ratio?: number; peak?: readonly [number, number]; mirrored?: boolean; longest?: number };

/** Draws a picture, cut to a shape around a point in percent from the top left. */
function draw(source: CanvasImageSource, width: number, height: number, cut: Cut = {}) {
  const { ratio = width / height, peak = [50, 50], mirrored = false, longest = Infinity } = cut;
  const [w, h] = width / height > ratio ? [height * ratio, height] : [width, width / ratio];
  const scale = Math.min(1, longest / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const g = canvas.getContext("2d")!;
  g.imageSmoothingQuality = "high";
  if (mirrored) g.transform(-1, 0, 0, 1, canvas.width, 0);
  g.drawImage(source, ((width - w) * peak[0]) / 100, ((height - h) * peak[1]) / 100, w, h, 0, 0, canvas.width, canvas.height);
  return canvas;
}

const pack = (canvas: HTMLCanvasElement) => canvas.toDataURL("image/jpeg", 0.85);

/** Throws if the browser can't open it. */
export async function fromFile(file: Blob): Promise<Shot> {
  const src = URL.createObjectURL(file);
  try {
    // The browser turns phone photos the right way up as it opens them.
    const image = await load(src);
    const [width, height] = [image.naturalWidth, image.naturalHeight];
    const send = pack(draw(image, width, height, { longest: LONGEST }));
    return { src, alt: "Your photo.", ratio: width / height, send: Promise.resolve(send) };
  } catch (error) {
    URL.revokeObjectURL(src);
    throw error;
  }
}

/** The last frame of the live view, cut to what was on screen. */
export async function fromVideo(video: HTMLVideoElement, mirrored: boolean): Promise<Shot> {
  const ratio = video.clientWidth / video.clientHeight;
  const frame = draw(video, video.videoWidth, video.videoHeight, { ratio, mirrored });
  const file = await new Promise<Blob | null>((resolve) => frame.toBlob(resolve, "image/jpeg", 0.92));
  return { ...(await fromFile(file!)), frozen: true };
}

/** The homepage's photo, for anyone without one. It's cut to the shape of the screen, then checked like any other. */
export function mountain({ width, height }: { width: number; height: number }): Shot {
  const ratio = width / height;
  const shape = ratio <= 0.8 ? "tall" : "wide";
  const crop = photo[shape];
  const need = Math.max(width, height * crop.ratio) * devicePixelRatio;
  const src = photo.file("opening", shape, crop.widths.find((w) => w >= need) ?? crop.widths.at(-1)!);
  return {
    src,
    alt: photo.alt,
    credit: `${photo.subject}. Photo by ${photo.by}.`,
    ratio,
    peak: `${crop.peak[0]}% ${crop.peak[1]}%`,
    preview: crop.preview,
    send: load(src).then((image) =>
      pack(draw(image, image.naturalWidth, image.naturalHeight, { ratio, peak: crop.peak, longest: LONGEST })),
    ),
  };
}

/** A picture fills the screen if at least this much of it stays in view. Otherwise it's shown whole. */
const ENOUGH = 0.88;

/** How a picture sits on the screen, and where, as an object-position. `words` is where the words over it begin. */
export function fit({ ratio, peak }: Shot, { width, height }: { width: number; height: number }, words: number) {
  const screen = width / height;
  if (peak || Math.min(ratio / screen, screen / ratio) >= ENOUGH)
    return { fit: "fill", position: peak ?? "center", under: true };
  if (ratio < screen) return { fit: "side", position: "right", under: true };
  // Tall ones start at the top. Short ones float above the words.
  const tall = width / ratio;
  const top = tall > height * 0.55 ? 0 : height * 0.4 - tall / 2;
  return {
    fit: top ? "middle" : "top",
    position: `center ${((top / (height - tall)) * 100).toFixed(2)}%`,
    // The letters start a little below the top of their box.
    under: top + tall > words + width * 0.01,
  };
}
