import { useState, useRef, useCallback } from 'react';
import * as htmlToImage from 'html-to-image';

interface UseVideoRecorderOptions {
  fps?: number;
  videoBitsPerSecond?: number;
}

interface UseVideoRecorderReturn {
  isRecording: boolean;
  isPreparing: boolean;
  startRecording: (element: HTMLElement) => Promise<void>;
  stopRecording: () => Promise<Blob | null>;
  cancelRecording: () => void;
}

export const useVideoRecorder = (
  options: UseVideoRecorderOptions = {}
): UseVideoRecorderReturn => {
  const { fps = 30, videoBitsPerSecond = 2500000 } = options;

  const [isRecording, setIsRecording] = useState(false);
  const [isPreparing, setIsPreparing] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const elementRef = useRef<HTMLElement | null>(null);

  const captureFrame = useCallback(async () => {
    if (!elementRef.current || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    try {
      // Capture the element as a data URL using html-to-image
      const dataUrl = await htmlToImage.toPng(elementRef.current, {
        quality: 1,
        pixelRatio: 1,
        cacheBust: true,
      });

      // Create an image and draw it on the canvas
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      };
      img.src = dataUrl;
    } catch (error) {
      console.error('Error capturing frame:', error);
    }
  }, []);

  const renderLoop = useCallback(() => {
    if (!isRecording) return;

    captureFrame().then(() => {
      // Schedule next frame
      animationFrameRef.current = window.setTimeout(() => {
        renderLoop();
      }, 1000 / fps);
    });
  }, [isRecording, fps, captureFrame]);

  const startRecording = useCallback(
    async (element: HTMLElement): Promise<void> => {
      try {
        setIsPreparing(true);
        elementRef.current = element;

        // Get element dimensions
        const rect = element.getBoundingClientRect();
        const width = rect.width;
        const height = rect.height;

        // Create canvas
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        canvasRef.current = canvas;

        // Get stream from canvas
        const stream = canvas.captureStream(fps);
        streamRef.current = stream;

        // Create MediaRecorder
        const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
          ? 'video/webm;codecs=vp9'
          : MediaRecorder.isTypeSupported('video/webm')
          ? 'video/webm'
          : 'video/mp4';

        const mediaRecorder = new MediaRecorder(stream, {
          mimeType,
          videoBitsPerSecond,
        });

        chunksRef.current = [];

        mediaRecorder.ondataavailable = (event) => {
          if (event.data.size > 0) {
            chunksRef.current.push(event.data);
          }
        };

        mediaRecorder.start(100); // Collect data every 100ms
        mediaRecorderRef.current = mediaRecorder;

        setIsPreparing(false);
        setIsRecording(true);

        // Start the render loop
        renderLoop();
      } catch (error) {
        console.error('Error starting recording:', error);
        setIsPreparing(false);
        throw error;
      }
    },
    [fps, videoBitsPerSecond, renderLoop]
  );

  const stopRecording = useCallback(async (): Promise<Blob | null> => {
    return new Promise((resolve) => {
      if (!mediaRecorderRef.current) {
        resolve(null);
        return;
      }

      const mediaRecorder = mediaRecorderRef.current;

      mediaRecorder.onstop = () => {
        const mimeType = mediaRecorder.mimeType;
        const blob = new Blob(chunksRef.current, { type: mimeType });

        // Cleanup
        if (animationFrameRef.current) {
          clearTimeout(animationFrameRef.current);
          animationFrameRef.current = null;
        }
        if (streamRef.current) {
          streamRef.current.getTracks().forEach(track => track.stop());
          streamRef.current = null;
        }

        canvasRef.current = null;
        elementRef.current = null;
        chunksRef.current = [];
        mediaRecorderRef.current = null;

        setIsRecording(false);
        resolve(blob);
      };

      mediaRecorder.stop();
    });
  }, []);

  const cancelRecording = useCallback(() => {
    if (animationFrameRef.current) {
      clearTimeout(animationFrameRef.current);
      animationFrameRef.current = null;
    }

    if (mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }

    canvasRef.current = null;
    elementRef.current = null;
    chunksRef.current = [];
    mediaRecorderRef.current = null;

    setIsRecording(false);
    setIsPreparing(false);
  }, []);

  return {
    isRecording,
    isPreparing,
    startRecording,
    stopRecording,
    cancelRecording,
  };
};
