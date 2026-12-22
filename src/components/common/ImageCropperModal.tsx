import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Camera, ImagePlus, RotateCcw, Upload, X, ZoomIn, ZoomOut } from 'lucide-react';
import {
  readFileAsDataUrl,
  renderCroppedImageBlob,
  validateImageFile,
} from '../../services/storage';

interface ImageCropperModalProps {
  open: boolean;
  shape: 'circle' | 'poster';
  title: string;
  subtitle?: string;
  confirmLabel?: string;
  initialImageSrc?: string | null;
  uploadProgress?: number | null;
  busy?: boolean;
  error?: string | null;
  onClose: () => void;
  onConfirm: (blob: Blob, previewDataUrl: string) => Promise<void> | void;
}

export function ImageCropperModal({
  open,
  shape,
  title,
  subtitle,
  confirmLabel = 'Save Image',
  initialImageSrc = null,
  uploadProgress = null,
  busy = false,
  error = null,
  onClose,
  onConfirm,
}: ImageCropperModalProps) {
  const viewportW = shape === 'circle' ? 248 : 220;
  const viewportH = shape === 'circle' ? 248 : 330;
  const outputW = shape === 'circle' ? 512 : 600;
  const outputH = shape === 'circle' ? 512 : 900;

  const [imageSrc, setImageSrc] = useState<string | null>(initialImageSrc);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [localError, setLocalError] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);

  const draggingRef = useRef(false);
  const dragStartRef = useRef({ x: 0, y: 0, ox: 0, oy: 0 });
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (open) {
      setImageSrc(initialImageSrc);
      setZoom(1);
      setOffset({ x: 0, y: 0 });
      setLocalError(null);
    } else {
      stopCamera();
    }
    return () => stopCamera();
  }, [open, initialImageSrc]);

  const handleFilePick = async (file?: File | null) => {
    if (!file) return;
    setLocalError(null);
    const check = validateImageFile(file);
    if (!check.ok) {
      setLocalError(check.error || 'Invalid image file.');
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      stopCamera();
      setImageSrc(dataUrl);
      setZoom(1);
      setOffset({ x: 0, y: 0 });
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Unable to read image.');
    }
  };

  const startCamera = async () => {
    setLocalError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      cameraInputRef.current?.click();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: shape === 'circle' ? 'user' : 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      });
    } catch {
      cameraInputRef.current?.click();
    }
  };

  const captureFromCamera = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    stopCamera();
    setImageSrc(dataUrl);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!imageSrc || busy) return;
    draggingRef.current = true;
    dragStartRef.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setOffset({
      x: Math.max(-220, Math.min(220, dragStartRef.current.ox + dx)),
      y: Math.max(-220, Math.min(220, dragStartRef.current.oy + dy)),
    });
  };

  const handlePointerUp = () => {
    draggingRef.current = false;
  };

  const handleApply = async () => {
    if (!imageSrc || busy) return;
    setLocalError(null);
    try {
      const blob = await renderCroppedImageBlob({
        imageSrc,
        viewportWidth: viewportW,
        viewportHeight: viewportH,
        outputWidth: outputW,
        outputHeight: outputH,
        zoom,
        offsetX: offset.x,
        offsetY: offset.y,
        quality: 0.86,
      });
      const previewUrl = URL.createObjectURL(blob);
      await onConfirm(blob, previewUrl);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Failed to process image.');
    }
  };

  const displayError = localError || error;

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[75] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !busy && onClose()}
            className="absolute inset-0 bg-black/80 backdrop-blur-sm"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            className="relative w-full max-w-lg rounded-2xl bg-[#11111A] border border-white/10 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
          >
            <div className="px-5 py-4 border-b border-white/[0.06] flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-semibold text-white">{title}</h3>
                {subtitle && <p className="text-xs text-[#8D8DA6] mt-0.5">{subtitle}</p>}
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={onClose}
                aria-label="Close"
                className="p-1.5 rounded-lg text-[#8D8DA6] hover:text-white hover:bg-white/[0.06] disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {/* Source selection buttons */}
              <div className="flex flex-wrap gap-2.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    void handleFilePick(e.target.files?.[0]);
                    e.currentTarget.value = '';
                  }}
                />
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  capture={shape === 'circle' ? 'user' : 'environment'}
                  className="hidden"
                  onChange={(e) => {
                    void handleFilePick(e.target.files?.[0]);
                    e.currentTarget.value = '';
                  }}
                />

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#171724] hover:bg-[#1E1E2E] border border-white/10 px-3.5 py-2 text-xs font-semibold text-white transition-colors disabled:opacity-50"
                >
                  <ImagePlus className="h-4 w-4 text-[#8B5CF6]" />
                  Choose from Gallery
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void startCamera()}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#171724] hover:bg-[#1E1E2E] border border-white/10 px-3.5 py-2 text-xs font-semibold text-white transition-colors disabled:opacity-50"
                >
                  <Camera className="h-4 w-4 text-[#E50914]" />
                  Capture with Camera
                </button>
              </div>

              {/* Crop/Camera viewport */}
              <div className="flex flex-col items-center justify-center rounded-xl bg-[#09090F] border border-white/[0.06] py-5 px-4">
                {cameraActive ? (
                  <div className="flex flex-col items-center gap-3">
                    <div
                      className={`relative overflow-hidden border-2 border-[#8B5CF6] bg-black ${
                        shape === 'circle' ? 'rounded-full' : 'rounded-xl'
                      }`}
                      style={{ width: viewportW, height: viewportH }}
                    >
                      <video
                        ref={videoRef}
                        playsInline
                        muted
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={captureFromCamera}
                        className="rounded-lg bg-[#E50914] hover:bg-[#F4111D] px-4 py-2 text-xs font-semibold text-white"
                      >
                        Take Photo
                      </button>
                      <button
                        type="button"
                        onClick={stopCamera}
                        className="rounded-lg bg-white/10 hover:bg-white/15 px-3 py-2 text-xs font-semibold text-white"
                      >
                        Cancel Camera
                      </button>
                    </div>
                  </div>
                ) : imageSrc ? (
                  <>
                    <div
                      onPointerDown={handlePointerDown}
                      onPointerMove={handlePointerMove}
                      onPointerUp={handlePointerUp}
                      onPointerCancel={handlePointerUp}
                      className={`relative overflow-hidden border-2 border-[#8B5CF6]/70 bg-[#141422] cursor-grab active:cursor-grabbing touch-none shadow-xl ${
                        shape === 'circle' ? 'rounded-full' : 'rounded-xl'
                      }`}
                      style={{ width: viewportW, height: viewportH }}
                    >
                      <img
                        src={imageSrc}
                        alt="Crop preview"
                        draggable={false}
                        className="absolute inset-0 w-full h-full object-cover select-none pointer-events-none"
                        style={{
                          transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})`,
                          transformOrigin: 'center center',
                        }}
                      />
                    </div>
                    <p className="mt-2.5 text-[11px] text-[#8D8DA6]">
                      Drag to reposition · JPG, PNG, WEBP up to 5 MB
                    </p>

                    <div className="mt-3 w-full max-w-xs flex items-center gap-3">
                      <ZoomOut className="h-4 w-4 text-[#8D8DA6] shrink-0" />
                      <input
                        type="range"
                        min={1}
                        max={3}
                        step={0.05}
                        value={zoom}
                        onChange={(e) => setZoom(Number(e.target.value))}
                        aria-label="Zoom"
                        className="flex-1 accent-[#8B5CF6]"
                      />
                      <ZoomIn className="h-4 w-4 text-[#8D8DA6] shrink-0" />
                      <button
                        type="button"
                        onClick={() => {
                          setZoom(1);
                          setOffset({ x: 0, y: 0 });
                        }}
                        title="Reset position"
                        className="p-1.5 rounded-lg text-[#8D8DA6] hover:text-white hover:bg-white/[0.06]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className={`flex flex-col items-center justify-center gap-2 border-2 border-dashed border-white/15 hover:border-[#8B5CF6]/60 text-[#8D8DA6] hover:text-white transition-colors ${
                      shape === 'circle' ? 'rounded-full' : 'rounded-xl'
                    }`}
                    style={{ width: viewportW, height: viewportH }}
                  >
                    <Upload className="h-7 w-7 text-[#8B5CF6]" />
                    <span className="text-xs font-medium text-center px-4">
                      Tap to select an image
                    </span>
                    <span className="text-[10px] text-[#707089]">JPG, JPEG, PNG, WEBP · Max 5 MB</span>
                  </button>
                )}
              </div>

              {uploadProgress !== null && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-[#C4B5FD]">
                    <span>Uploading to Firebase Storage...</span>
                    <span className="tabular-nums font-semibold">{uploadProgress}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#8B5CF6] to-[#E50914] transition-all duration-150"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}

              {displayError && (
                <div className="rounded-lg bg-[#E50914]/15 border border-[#E50914]/35 px-3.5 py-2.5 text-xs text-[#FCA5A5]">
                  {displayError}
                </div>
              )}
            </div>

            <div className="px-5 py-4 border-t border-white/[0.06] flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={onClose}
                className="rounded-lg bg-white/[0.06] hover:bg-white/[0.1] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!imageSrc || busy}
                onClick={() => void handleApply()}
                className="rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                {busy ? (uploadProgress !== null ? `Uploading ${uploadProgress}%` : 'Processing...') : confirmLabel}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
