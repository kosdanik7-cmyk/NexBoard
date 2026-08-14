/**
 * Processes an image File for upload, capping resolution based on the user's plan.
 * Free: max 1920×1080. Pro/Ultra/Enterprise: max 3840×2160 (4K).
 */
export function processImageFile(file, userPlan) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => processImageDataURL(e.target.result, file.type, userPlan).then(resolve);
    reader.readAsDataURL(file);
  });
}

/**
 * Processes a raw dataURL (e.g. from clipboard paste).
 */
export function processImageDataURL(dataURL, mimeType = "image/png", userPlan = "free") {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const isPaid = ["pro", "ultra", "enterprise"].includes(userPlan);
      const maxW = isPaid ? 3840 : 1920;
      const maxH = isPaid ? 2160 : 1080;
      let w = img.naturalWidth;
      let h = img.naturalHeight;

      const needsResize = w > maxW || h > maxH;
      if (needsResize) {
        const scale = Math.min(maxW / w, maxH / h);
        w = Math.round(w * scale);
        h = Math.round(h * scale);
      }

      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, w, h);

      const fmt = mimeType === "image/png" ? "image/png" : "image/jpeg";
      const quality = fmt === "image/png" ? 1.0 : 0.97;
      resolve({ src: canvas.toDataURL(fmt, quality), naturalW: w, naturalH: h });
    };
    img.src = dataURL;
  });
}