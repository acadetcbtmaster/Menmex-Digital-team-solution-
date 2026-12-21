import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Loader2,
  X,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  AlertCircle
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { downloadFromObjectUrl, normalizePreviewMime } from '../utils/fileActions.ts';

if (typeof window !== 'undefined' && pdfjsLib.GlobalWorkerOptions) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorkerUrl;
}

export interface PreviewDocumentState {
  url: string;
  mime: string;
  name: string;
  size?: number;
}

interface PdfCanvasViewerProps {
  url: string;
  name: string;
  maxHeightClass?: string;
}

export const PdfCanvasViewer: React.FC<PdfCanvasViewerProps> = ({
  url,
  name,
  maxHeightClass = 'max-h-[70vh]'
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [pageNumber, setPageNumber] = useState(1);
  const [zoom, setZoom] = useState(1.25);
  const pdfDocRef = useRef<any>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setPageCount(0);
    setPageNumber(1);

    const loadDoc = async () => {
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error('Unable to read PDF bytes.');
        const buf = await res.arrayBuffer();
        if (cancelled) return;
        const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buf) });
        const doc = await loadingTask.promise;
        if (cancelled) {
          (doc as any).destroy?.();
          return;
        }
        pdfDocRef.current = doc;
        setPageCount(doc.numPages);
        setLoading(false);
      } catch (err: any) {
        if (cancelled) return;
        setError(err?.message || 'Unable to render PDF inline.');
        setLoading(false);
      }
    };

    void loadDoc();
    return () => {
      cancelled = true;
      if (pdfDocRef.current?.destroy) {
        pdfDocRef.current.destroy();
      }
      pdfDocRef.current = null;
    };
  }, [url]);

  useEffect(() => {
    let cancelled = false;
    let renderTask: any = null;
    const renderPage = async () => {
      const doc = pdfDocRef.current;
      const canvas = canvasRef.current;
      if (!doc || !canvas || pageNumber < 1 || pageNumber > doc.numPages) return;
      try {
        const page = await doc.getPage(pageNumber);
        if (cancelled) return;
        const viewport = page.getViewport({ scale: zoom });
        const ratio = window.devicePixelRatio || 1;
        canvas.width = Math.floor(viewport.width * ratio);
        canvas.height = Math.floor(viewport.height * ratio);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, viewport.width, viewport.height);
        renderTask = page.render({ canvasContext: ctx, viewport });
        await renderTask.promise;
      } catch {
        // ignore aborted render tasks during page/zoom changes
      }
    };
    void renderPage();
    return () => {
      cancelled = true;
      if (renderTask?.cancel) {
        renderTask.cancel();
      }
    };
  }, [pageNumber, zoom, pageCount]);

  if (loading) {
    return (
      <div className="w-full h-[55vh] flex flex-col items-center justify-center gap-2 text-xs text-slate-600">
        <Loader2 className="w-6 h-6 animate-spin text-[#2563EB]" />
        <span>Rendering PDF preview...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="w-full space-y-3">
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <strong className="block">Inline canvas preview unavailable</strong>
            <span>{error} Showing browser fallback below — you can also click Save / Download to open the PDF.</span>
          </div>
        </div>
        <object
          data={url}
          type="application/pdf"
          className="w-full h-[60vh] rounded-xl border border-[#E5E7EB] bg-white"
        >
          <iframe
            src={url}
            title={name}
            className="w-full h-[60vh] rounded-xl border border-[#E5E7EB] bg-white"
          />
        </object>
      </div>
    );
  }

  return (
    <div className="w-full flex flex-col gap-3">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white border border-[#E5E7EB] text-xs">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={pageNumber <= 1}
            onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
            className="p-1.5 rounded-lg border border-[#E5E7EB] hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            title="Previous page"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="font-semibold text-[#111827] px-2 font-mono-nums">
            Page {pageNumber} / {pageCount}
          </span>
          <button
            type="button"
            disabled={pageNumber >= pageCount}
            onClick={() => setPageNumber((p) => Math.min(pageCount, p + 1))}
            className="p-1.5 rounded-lg border border-[#E5E7EB] hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            title="Next page"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
            className="p-1.5 rounded-lg border border-[#E5E7EB] hover:bg-slate-50 cursor-pointer"
            title="Zoom out"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="font-mono-nums font-semibold text-slate-600 min-w-[46px] text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
            className="p-1.5 rounded-lg border border-[#E5E7EB] hover:bg-slate-50 cursor-pointer"
            title="Zoom in"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1.25)}
            className="p-1.5 rounded-lg border border-[#E5E7EB] hover:bg-slate-50 cursor-pointer"
            title="Reset zoom"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Canvas Container */}
      <div
        className={`w-full overflow-auto rounded-xl border border-[#E5E7EB] bg-slate-200/70 p-4 flex justify-center ${maxHeightClass}`}
      >
        <canvas
          ref={canvasRef}
          className="shadow-md rounded-sm bg-white max-w-none"
          aria-label={name}
        />
      </div>
    </div>
  );
};

interface DocumentPreviewModalProps {
  preview: PreviewDocumentState | null;
  onClose: () => void;
  titleOverride?: string;
}

export const DocumentPreviewModal: React.FC<DocumentPreviewModalProps> = ({
  preview,
  onClose,
  titleOverride
}) => {
  const [textContent, setTextContent] = useState<string | null>(null);
  const [imgZoomed, setImgZoomed] = useState(false);

  const normalizedMime = preview ? normalizePreviewMime(preview.mime, preview.name) : '';
  const isPdf = normalizedMime === 'application/pdf';
  const isImage = normalizedMime.startsWith('image/');
  const isText =
    normalizedMime.startsWith('text/') ||
    normalizedMime === 'application/json' ||
    normalizedMime === 'application/xml';

  useEffect(() => {
    setImgZoomed(false);
    setTextContent(null);
    if (!preview || !isText) return;
    let active = true;
    fetch(preview.url)
      .then((r) => r.text())
      .then((txt) => {
        if (active) setTextContent(txt);
      })
      .catch(() => {
        if (active) setTextContent('Unable to display file text.');
      });
    return () => {
      active = false;
    };
  }, [preview?.url, isText]);

  if (!preview) return null;

  const handleClose = () => {
    if (preview.url) {
      URL.revokeObjectURL(preview.url);
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div className="bg-white rounded-3xl border border-[#E5E7EB] max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#E5E7EB] flex items-center justify-between gap-3 bg-white">
          <div className="min-w-0 flex-1">
            <span className="text-sm font-bold text-[#111827] block truncate">
              {titleOverride || preview.name}
            </span>
            <span className="text-[11px] text-slate-500 block truncate">
              {normalizedMime.toUpperCase()}
              {preview.size ? ` · ${Math.max(1, Math.round(preview.size / 1024))} KB` : ''}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isImage && (
              <button
                type="button"
                onClick={() => setImgZoomed((z) => !z)}
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#111827] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {imgZoomed ? <ZoomOut className="w-3.5 h-3.5" /> : <ZoomIn className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">{imgZoomed ? 'Fit' : 'Zoom'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => downloadFromObjectUrl(preview.url, preview.name)}
              className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Save / Download</span>
            </button>
            <button
              type="button"
              onClick={handleClose}
              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
              aria-label="Close preview"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-4 bg-slate-50 flex items-start justify-center">
          {isPdf ? (
            <PdfCanvasViewer url={preview.url} name={preview.name} maxHeightClass="max-h-[68vh]" />
          ) : isImage ? (
            <div className="w-full flex items-center justify-center min-h-[40vh]">
              <img
                src={preview.url}
                alt={preview.name}
                onClick={() => setImgZoomed((z) => !z)}
                className={`rounded-xl bg-white border border-[#E5E7EB] shadow-sm cursor-zoom-in ${
                  imgZoomed
                    ? 'max-w-none w-auto h-auto cursor-zoom-out'
                    : 'max-w-full max-h-[72vh] object-contain'
                }`}
              />
            </div>
          ) : isText ? (
            <pre className="w-full max-h-[70vh] overflow-auto p-4 rounded-xl bg-white border border-[#E5E7EB] text-xs text-[#111827] whitespace-pre-wrap font-mono">
              {textContent ?? 'Loading file content...'}
            </pre>
          ) : (
            <div className="my-auto py-12 px-6 text-center max-w-md space-y-4">
              <div className="w-16 h-16 rounded-2xl bg-[#EFF6FF] border border-sky-200 flex items-center justify-center mx-auto text-[#2563EB]">
                <FileText className="w-8 h-8" />
              </div>
              <div className="space-y-1">
                <h4 className="text-sm font-bold text-[#111827] break-words">{preview.name}</h4>
                <p className="text-xs text-slate-600">
                  This file format ({normalizedMime}) cannot be rendered directly inside the browser. Click below to save it to your device and open it.
                </p>
              </div>
              <button
                type="button"
                onClick={() => downloadFromObjectUrl(preview.url, preview.name)}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Download {preview.name}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
