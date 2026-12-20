/**
 * Image compressor utility to resize high-resolution camera photos
 * before sending to Gemini API or storing in IndexedDB / localStorage
 * Uses HTML5 Canvas API (max 1280px, JPEG quality 0.80) with zero external dependencies.
 */

export interface CompressedImageResult {
  data: string;            // base64 without data URI prefix
  mimeType: string;        // 'image/jpeg'
  previewUrl: string;      // full data URL for <img> src
  originalBytes: number;   // original size in bytes
  compressedBytes: number; // compressed JPEG size in bytes
  width: number;
  height: number;
  savedPercent: number;    // percentage saved (0~100)
  qualityScore?: number;   // 0~100 local brightness + sharpness score
  qualityLabel?: string;   // '양호' | '보통' | '주의(흐림/어두움)'
  avgBrightness?: number;  // 0~255 average luminance
  qualityWarning?: string | null; // Optional single-line calm tip for low-res/dark/overexposed
}

function evaluateCanvasPhotoQuality(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  naturalWidth: number,
  naturalHeight: number
): { qualityScore: number; qualityLabel: string; avgBrightness: number; qualityWarning: string | null } {
  try {
    // Sample down to a lightweight grid for fast mobile execution
    const stepX = Math.max(1, Math.floor(width / 80));
    const stepY = Math.max(1, Math.floor(height / 80));
    const imgData = ctx.getImageData(0, 0, width, height).data;

    let lumSum = 0;
    let edgeSum = 0;
    let sampleCount = 0;

    for (let y = 0; y < height - stepY; y += stepY) {
      for (let x = 0; x < width - stepX; x += stepX) {
        const idx = (y * width + x) * 4;
        const lum = 0.299 * imgData[idx] + 0.587 * imgData[idx + 1] + 0.114 * imgData[idx + 2];
        const idxR = (y * width + (x + stepX)) * 4;
        const lumR = 0.299 * imgData[idxR] + 0.587 * imgData[idxR + 1] + 0.114 * imgData[idxR + 2];
        const idxD = ((y + stepY) * width + x) * 4;
        const lumD = 0.299 * imgData[idxD] + 0.587 * imgData[idxD + 1] + 0.114 * imgData[idxD + 2];

        lumSum += lum;
        edgeSum += Math.abs(lum - lumR) + Math.abs(lum - lumD);
        sampleCount++;
      }
    }

    if (sampleCount === 0) {
      return { qualityScore: 70, qualityLabel: '보통', avgBrightness: 128, qualityWarning: null };
    }

    const avgBrightness = lumSum / sampleCount; // 0~255 (ideal ~70~195)
    const avgEdge = edgeSum / sampleCount;      // higher = sharper detail

    // Brightness score (0~50)
    let brightnessScore = 50;
    if (avgBrightness < 45) brightnessScore = Math.max(10, (avgBrightness / 45) * 35);
    else if (avgBrightness < 70) brightnessScore = 35 + ((avgBrightness - 45) / 25) * 15;
    else if (avgBrightness > 220) brightnessScore = Math.max(15, 50 - ((avgBrightness - 220) / 35) * 30);
    else if (avgBrightness > 195) brightnessScore = 50 - ((avgBrightness - 195) / 25) * 12;

    // Sharpness score (0~50)
    const sharpnessScore = Math.min(50, Math.max(10, (avgEdge / 28) * 50));

    const qualityScore = Math.round(Math.min(100, Math.max(15, brightnessScore + sharpnessScore)));
    const qualityLabel =
      qualityScore >= 72 ? '양호' : qualityScore >= 50 ? '보통' : '주의(흐림/어두움)';

    let qualityWarning: string | null = null;
    if (Math.min(naturalWidth, naturalHeight) < 480) {
      qualityWarning = '해상도가 다소 낮습니다(480px 미만). 세부 특징이 뭉개질 수 있습니다.';
    } else if (avgBrightness < 55) {
      qualityWarning = '조명이 다소 어둡습니다 · 잎맥 확인이 어려울 수 있습니다';
    } else if (avgBrightness > 215) {
      qualityWarning = '빛이 강해 과노출되었습니다 · 색감과 무늬 구분이 어려울 수 있습니다';
    }

    return { qualityScore, qualityLabel, avgBrightness: Math.round(avgBrightness), qualityWarning };
  } catch {
    return { qualityScore: 70, qualityLabel: '보통', avgBrightness: 128, qualityWarning: null };
  }
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0B';
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)}MB`;
}

function estimateBase64Bytes(base64: string): number {
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

export function compressImageFile(
  file: File,
  maxDimension = 1280,
  quality = 0.8
): Promise<CompressedImageResult> {
  return new Promise((resolve, reject) => {
    const originalBytes = file.size;
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const naturalWidth = img.width;
        const naturalHeight = img.height;
        let width = naturalWidth;
        let height = naturalHeight;

        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          const rawDataUrl = e.target?.result as string;
          const base64 = rawDataUrl.split(',')[1] || '';
          const fallbackBytes = estimateBase64Bytes(base64);
          return resolve({
            data: base64,
            mimeType: file.type || 'image/jpeg',
            previewUrl: rawDataUrl,
            originalBytes,
            compressedBytes: fallbackBytes,
            width,
            height,
            savedPercent: 0
          });
        }

        // Draw and compress to JPEG
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        const { qualityScore, qualityLabel, avgBrightness, qualityWarning } =
          evaluateCanvasPhotoQuality(ctx, width, height, naturalWidth, naturalHeight);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        const base64 = dataUrl.split(',')[1] || '';
        const compressedBytes = estimateBase64Bytes(base64);
        const savedPercent =
          originalBytes > 0
            ? Math.max(0, Math.round(((originalBytes - compressedBytes) / originalBytes) * 100))
            : 0;

        console.log(
          `[이미지 자동 압축] ${formatBytes(originalBytes)} → ${formatBytes(compressedBytes)} (-${savedPercent}%, ${width}×${height}, JPEG ${quality}, 품질 ${qualityScore}점/${qualityLabel})`
        );

        resolve({
          data: base64,
          mimeType: 'image/jpeg',
          previewUrl: dataUrl,
          originalBytes,
          compressedBytes,
          width,
          height,
          savedPercent,
          qualityScore,
          qualityLabel,
          avgBrightness,
          qualityWarning
        });
      };
      img.onerror = () => reject(new Error('이미지 디코딩에 실패했습니다.'));
      img.src = e.target?.result as string;
    };
    reader.onerror = () => reject(new Error('이미지 파일을 읽을 수 없습니다.'));
    reader.readAsDataURL(file);
  });
}

export function compressBase64Image(
  base64Data: string,
  mimeType = 'image/jpeg',
  maxDimension = 1280,
  quality = 0.8
): Promise<CompressedImageResult> {
  return new Promise((resolve, reject) => {
    const cleanBase64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
    const originalBytes = estimateBase64Bytes(cleanBase64);
    const dataUrlInput = base64Data.startsWith('data:')
      ? base64Data
      : `data:${mimeType || 'image/jpeg'};base64,${cleanBase64}`;

    const img = new Image();
    img.onload = () => {
      let width = img.width;
      let height = img.height;

      if (width > maxDimension || height > maxDimension) {
        if (width > height) {
          height = Math.round((height * maxDimension) / width);
          width = maxDimension;
        } else {
          width = Math.round((width * maxDimension) / height);
          height = maxDimension;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        return resolve({
          data: cleanBase64,
          mimeType: mimeType || 'image/jpeg',
          previewUrl: dataUrlInput,
          originalBytes,
          compressedBytes: originalBytes,
          width,
          height,
          savedPercent: 0
        });
      }

      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);

      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      const base64 = dataUrl.split(',')[1] || '';
      const compressedBytes = estimateBase64Bytes(base64);
      const savedPercent =
        originalBytes > 0
          ? Math.max(0, Math.round(((originalBytes - compressedBytes) / originalBytes) * 100))
          : 0;

      console.log(
        `[저장 이미지 최적화] ${formatBytes(originalBytes)} → ${formatBytes(compressedBytes)} (-${savedPercent}%, ${width}×${height}, JPEG ${quality})`
      );

      resolve({
        data: base64,
        mimeType: 'image/jpeg',
        previewUrl: dataUrl,
        originalBytes,
        compressedBytes,
        width,
        height,
        savedPercent
      });
    };
    img.onerror = () => reject(new Error('이미지 최적화 디코딩에 실패했습니다.'));
    img.src = dataUrlInput;
  });
}
