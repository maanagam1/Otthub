import { deleteObject, getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { storage } from '../lib/firebase';

export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const ALLOWED_EXTENSIONS = /\.(jpe?g|png|webp)$/i;

export function validateImageFile(file: File): { ok: boolean; error?: string } {
  if (!file) return { ok: false, error: 'Please select an image file.' };
  const hasValidMime = ALLOWED_IMAGE_MIME_TYPES.has(file.type.toLowerCase());
  const hasValidExt = ALLOWED_EXTENSIONS.test(file.name);
  if (!hasValidMime && !hasValidExt) {
    return { ok: false, error: 'Unsupported format. Please choose a JPG, JPEG, PNG, or WEBP image.' };
  }
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    return { ok: false, error: 'File is too large. Maximum allowed size is 5 MB.' };
  }
  return { ok: true };
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected image file.'));
    reader.readAsDataURL(file);
  });
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode the selected image.'));
    img.src = src;
  });
}

/**
 * Crops, zooms, pans, resizes, and compresses an image using HTML5 Canvas.
 * Outputs a WebP (or JPEG fallback) Blob strictly under 5 MB.
 */
export async function renderCroppedImageBlob(params: {
  imageSrc: string;
  viewportWidth: number;
  viewportHeight: number;
  outputWidth: number;
  outputHeight: number;
  zoom: number;
  offsetX: number;
  offsetY: number;
  quality?: number;
}): Promise<Blob> {
  const {
    imageSrc,
    viewportWidth,
    viewportHeight,
    outputWidth,
    outputHeight,
    zoom,
    offsetX,
    offsetY,
    quality = 0.86,
  } = params;

  const img = await loadImageElement(imageSrc);
  const canvas = document.createElement('canvas');
  canvas.width = outputWidth;
  canvas.height = outputHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Your browser does not support image cropping.');

  ctx.fillStyle = '#09090F';
  ctx.fillRect(0, 0, outputWidth, outputHeight);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Compute cover base dimensions inside the preview viewport
  const imgAspect = img.naturalWidth / img.naturalHeight;
  const viewAspect = viewportWidth / viewportHeight;
  let baseW: number;
  let baseH: number;
  if (imgAspect > viewAspect) {
    baseH = viewportHeight;
    baseW = baseH * imgAspect;
  } else {
    baseW = viewportWidth;
    baseH = baseW / imgAspect;
  }

  const drawW = baseW * zoom;
  const drawH = baseH * zoom;
  const scaleX = outputWidth / viewportWidth;
  const scaleY = outputHeight / viewportHeight;

  const x = (viewportWidth - drawW) / 2 + offsetX;
  const y = (viewportHeight - drawH) / 2 + offsetY;

  ctx.drawImage(img, x * scaleX, y * scaleY, drawW * scaleX, drawH * scaleY);

  const exportBlob = (type: string, q: number): Promise<Blob | null> =>
    new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), type, q));

  let blob = await exportBlob('image/webp', quality);
  if (!blob || blob.type !== 'image/webp') {
    blob = await exportBlob('image/jpeg', quality);
  }
  if (!blob) throw new Error('Failed to compress cropped image.');
  if (blob.size > MAX_IMAGE_SIZE_BYTES) {
    const smaller = await exportBlob('image/jpeg', 0.7);
    if (!smaller || smaller.size > MAX_IMAGE_SIZE_BYTES) {
      throw new Error('Compressed image still exceeds 5 MB. Please choose a smaller photo.');
    }
    return smaller;
  }
  return blob;
}

export function formatStorageErrorMessage(error: unknown): string {
  const code = (error as { code?: string })?.code || '';
  const msg = error instanceof Error ? error.message : String(error);
  if (code === 'storage/unauthorized' || msg.includes('storage/unauthorized')) {
    return 'Storage upload denied. Please ensure Firebase Storage is enabled and storage.rules are deployed in the Firebase Console.';
  }
  if (code === 'storage/quota-exceeded' || msg.includes('quota')) {
    return 'Firebase Storage quota exceeded. Please try again later or upgrade your Firebase plan.';
  }
  if (code === 'storage/canceled') {
    return 'Upload was cancelled.';
  }
  if (code === 'storage/retry-limit-exceeded') {
    return 'Network connection timed out during upload. Please try again.';
  }
  if (code === 'storage/bucket-not-found' || msg.includes('bucket')) {
    return 'Firebase Storage bucket is not initialized yet. Enable Storage in the Firebase Console.';
  }
  return msg || 'Failed to upload image. Please try again.';
}

export interface UploadImageResult {
  downloadURL: string;
  storagePath: string;
}

function uploadBlobWithProgress(
  storagePath: string,
  blob: Blob,
  onProgress?: (percent: number) => void
): Promise<UploadImageResult> {
  return new Promise((resolve, reject) => {
    const storageRef = ref(storage, storagePath);
    const contentType = blob.type && ALLOWED_IMAGE_MIME_TYPES.has(blob.type) ? blob.type : 'image/webp';
    const task = uploadBytesResumable(storageRef, blob, {
      contentType,
      cacheControl: 'public, max-age=86400',
    });

    task.on(
      'state_changed',
      (snapshot) => {
        if (snapshot.totalBytes > 0 && onProgress) {
          const pct = Math.min(100, Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100));
          onProgress(pct);
        }
      },
      (error) => {
        reject(new Error(formatStorageErrorMessage(error)));
      },
      async () => {
        try {
          const downloadURL = await getDownloadURL(task.snapshot.ref);
          resolve({ downloadURL, storagePath });
        } catch (err) {
          reject(new Error(formatStorageErrorMessage(err)));
        }
      }
    );
  });
}

export async function uploadProfilePicture(
  userId: string,
  blob: Blob,
  onProgress?: (percent: number) => void
): Promise<UploadImageResult> {
  const ext = blob.type === 'image/jpeg' ? 'jpg' : blob.type === 'image/png' ? 'png' : 'webp';
  const storagePath = `profilePictures/${userId}/profile_${Date.now()}.${ext}`;
  return uploadBlobWithProgress(storagePath, blob, onProgress);
}

export async function uploadRequestPoster(
  userId: string,
  requestId: string,
  blob: Blob,
  onProgress?: (percent: number) => void
): Promise<UploadImageResult> {
  const ext = blob.type === 'image/jpeg' ? 'jpg' : blob.type === 'image/png' ? 'png' : 'webp';
  const storagePath = `movieRequests/${userId}/${requestId}/poster_${Date.now()}.${ext}`;
  return uploadBlobWithProgress(storagePath, blob, onProgress);
}

export async function uploadUpiQrCode(
  file: File,
  onProgress?: (percent: number) => void
): Promise<UploadImageResult> {
  const check = validateImageFile(file);
  if (!check.ok) throw new Error(check.error);
  const ext = file.type === 'image/jpeg' ? 'jpg' : file.type === 'image/png' ? 'png' : 'webp';
  const storagePath = `paymentSettings/upi_qr_${Date.now()}.${ext}`;
  return uploadBlobWithProgress(storagePath, file, onProgress);
}

export async function uploadPaymentScreenshot(
  userId: string,
  paymentRequestId: string,
  file: File,
  onProgress?: (percent: number) => void
): Promise<UploadImageResult> {
  const check = validateImageFile(file);
  if (!check.ok) throw new Error(check.error);
  const ext = file.type === 'image/jpeg' ? 'jpg' : file.type === 'image/png' ? 'png' : 'webp';
  const storagePath = `paymentScreenshots/${userId}/${paymentRequestId}/proof_${Date.now()}.${ext}`;
  return uploadBlobWithProgress(storagePath, file, onProgress);
}

export async function deleteStorageAssetSafely(storagePath?: string): Promise<void> {
  if (!storagePath || storagePath.trim() === '') return;
  try {
    await deleteObject(ref(storage, storagePath));
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code !== 'storage/object-not-found') {
      console.warn('Storage cleanup skipped:', code || err);
    }
  }
}
