// Reads the text in a screenshot or photo on the device itself (Tesseract, Arabic and English;
// Arabic first, which reads both scripts better than the other order).
// The image is never uploaded; only the text the resident then sends is processed, and redacted, by Ishara.
type Hook = (image: Blob) => Promise<string>;

export async function readImage(image: Blob, onProgress?: (share: number) => void): Promise<string> {
  const hook = (window as unknown as { __isharaOcr?: Hook }).__isharaOcr; // browser tests replace the engine
  if (hook) return hook(image);
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker(["ara", "eng"], 1, { logger: m => { if (m.status === "recognizing text") onProgress?.(m.progress); } });
  try {
    const { data } = await worker.recognize(image);
    // Join lines the screenshot wrapped mid-sentence; keep blank-line breaks between messages.
    return data.text.replace(/[ \t]+\n/g, "\n").replace(/([^\n])\n(?!\n)/g, "$1 ").replace(/\n{3,}/g, "\n\n").trim();
  } finally {
    await worker.terminate();
  }
}
