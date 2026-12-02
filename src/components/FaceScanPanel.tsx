import { useEffect, useRef, useState } from 'react';
import { Camera, CameraOff, Loader2, RefreshCw, Sparkles, X } from 'lucide-react';
import type { FaceAnalysisResult } from '../types';

interface FaceScanPanelProps {
  onClose: () => void;
  onEmotionDetected: (result: FaceAnalysisResult) => void;
}

export function FaceScanPanel({ onClose, onEmotionDetected }: FaceScanPanelProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraState, setCameraState] = useState<'starting' | 'ready' | 'unavailable'>('starting');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState<FaceAnalysisResult | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  const startCamera = async () => {
    stopStream();
    setCameraState('starting');
    setCameraError(null);
    setApiError(null);

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraState('unavailable');
      setCameraError(
        'Webcam access is not supported in this browser or context. You can still share your feelings via text or voice.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }
      setCameraState('ready');
    } catch (err) {
      setCameraState('unavailable');
      if (err instanceof DOMException && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')) {
        setCameraError(
          'Camera permission was denied. Please allow camera access in your browser settings if you want to scan your facial expression.'
        );
      } else if (err instanceof DOMException && err.name === 'NotFoundError') {
        setCameraError('No webcam was found on this device.');
      } else {
        setCameraError('Unable to access your webcam right now.');
      }
    }
  };

  useEffect(() => {
    void startCamera();
    return () => {
      stopStream();
    };
  }, []);

  const handleCaptureAndAnalyze = async () => {
    const video = videoRef.current;
    if (!video || cameraState !== 'ready' || video.videoWidth === 0) {
      setApiError('Camera feed is not ready yet. Please wait a second and try again.');
      return;
    }

    setAnalyzing(true);
    setApiError(null);

    try {
      const canvas = document.createElement('canvas');
      const targetWidth = Math.min(480, video.videoWidth);
      const targetHeight = Math.round((video.videoHeight / video.videoWidth) * targetWidth);
      canvas.width = targetWidth;
      canvas.height = targetHeight;

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Could not prepare image frame.');
      }
      ctx.drawImage(video, 0, 0, targetWidth, targetHeight);
      const imageDataUrl = canvas.toDataURL('image/jpeg', 0.82);

      const response = await fetch('/api/analyze-face', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: imageDataUrl }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Facial expression analysis failed.');
      }

      const parsedResult = data as FaceAnalysisResult;
      setResult(parsedResult);
      if (parsedResult.faceDetected) {
        onEmotionDetected(parsedResult);
      }
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Could not analyze expression.');
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="mb-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm animate-slide-down">
      <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <Camera className="w-4 h-4 text-rose-600 dark:text-rose-400" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Facial Expression Detection
          </h2>
        </div>
        <button
          type="button"
          onClick={() => {
            stopStream();
            onClose();
          }}
          aria-label="Close webcam panel"
          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Close</span>
        </button>
      </div>

      <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
        <div className="relative aspect-video rounded-lg overflow-hidden bg-slate-900 flex items-center justify-center border border-slate-200 dark:border-slate-800">
          <video
            ref={videoRef}
            muted
            playsInline
            className={`w-full h-full object-cover -scale-x-100 transition-opacity duration-200 ${
              cameraState === 'ready' ? 'opacity-100' : 'opacity-0 pointer-events-none absolute inset-0'
            }`}
          />
          {cameraState === 'starting' && (
            <div className="flex flex-col items-center gap-2 text-slate-300 p-4 text-center">
              <Loader2 className="w-6 h-6 animate-spin" />
              <span className="text-xs">Requesting webcam permission...</span>
            </div>
          )}
          {cameraState === 'unavailable' && (
            <div className="flex flex-col items-center gap-2 text-slate-300 p-4 text-center">
              <CameraOff className="w-6 h-6 text-rose-400" />
              <p className="text-xs leading-relaxed max-w-xs">{cameraError}</p>
              <button
                type="button"
                onClick={startCamera}
                className="mt-1 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-800 hover:bg-slate-700 text-white transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry Camera</span>
              </button>
            </div>
          )}
        </div>

        <div className="space-y-3">
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Your camera stays private in your browser until you click{' '}
            <strong className="font-semibold text-slate-800 dark:text-slate-200">Scan Expression</strong>.
            One still frame is analyzed to understand how you are feeling right now.
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={cameraState !== 'ready' || analyzing}
              onClick={handleCaptureAndAnalyze}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              {analyzing ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Analyzing Expression...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Scan Expression</span>
                </>
              )}
            </button>
          </div>

          {apiError && (
            <div className="text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-lg px-3 py-2">
              {apiError}
            </div>
          )}

          {result && (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-3">
              <div className="flex items-center gap-2.5">
                <span className="text-2xl animate-float-emoji" aria-hidden="true">
                  {result.emoji}
                </span>
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {result.faceDetected ? `Detected: ${result.emotion}` : 'No Clear Face Detected'}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                    {result.explanation}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
