import { useRef } from 'react';
import { View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import type { PdfPage } from '@/features/finance/statement-parser';
import { makeStyles } from '@/theme/theme';

/**
 * Reads a PDF on the device using PDF.js inside a WebView.
 * It shows a preview of the first page and sends back the text of every page,
 * grouped into lines with each piece's horizontal position (for columns).
 *
 * PDF.js is loaded from a CDN, so the first use needs an internet connection.
 */

const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build';
const MAX_PAGES = 40;

export type PdfReaderEvent =
  | { type: 'progress'; stage: 'loading' | 'reading'; page?: number; pages?: number }
  | { type: 'preview'; pages: number }
  | { type: 'done'; pages: PdfPage[]; pageCount: number }
  | { type: 'error'; code: 'password' | 'invalid' | 'library' | 'unknown'; message?: string };

const html = `<!DOCTYPE html>
<html><head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
<style>
  html, body { margin: 0; padding: 0; background: transparent; }
  canvas { display: block; width: 100%; height: auto; border-radius: 10px; }
</style>
<script src="${PDFJS}/pdf.min.js"></script>
</head><body>
<canvas id="preview"></canvas>
<script>
  const send = (msg) => window.ReactNativeWebView.postMessage(JSON.stringify(msg));

  function toBytes(base64) {
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  // Group text pieces into lines (same y), split wide gaps into separate cells.
  function toLines(items) {
    const pieces = [];
    for (const it of items) {
      if (!it.str || !it.str.trim()) continue;
      const x = it.transform[4], y = it.transform[5];
      const parts = it.str.split(/\\s{2,}/);
      const step = (it.width || 0) / Math.max(it.str.length, 1);
      let offset = 0;
      for (const p of parts) {
        const idx = it.str.indexOf(p, offset);
        if (p.trim()) pieces.push({ x: x + idx * step, y, str: p.trim() });
        offset = idx + p.length;
      }
    }
    pieces.sort((a, b) => b.y - a.y || a.x - b.x);
    const lines = [];
    for (const p of pieces) {
      const line = lines[lines.length - 1];
      if (line && Math.abs(line.y - p.y) < 3) line.cells.push({ x: p.x, str: p.str });
      else lines.push({ y: p.y, cells: [{ x: p.x, str: p.str }] });
    }
    return lines.map((l) => ({ cells: l.cells.sort((a, b) => a.x - b.x) }));
  }

  async function read(base64) {
    if (!window.pdfjsLib) return send({ type: 'error', code: 'library' });
    pdfjsLib.GlobalWorkerOptions.workerSrc = '${PDFJS}/pdf.worker.min.js';
    send({ type: 'progress', stage: 'loading' });
    let pdf;
    try {
      pdf = await pdfjsLib.getDocument({ data: toBytes(base64) }).promise;
    } catch (e) {
      const code = e && e.name === 'PasswordException' ? 'password' : 'invalid';
      return send({ type: 'error', code, message: String(e && e.message) });
    }
    try {
      const first = await pdf.getPage(1);
      const viewport = first.getViewport({ scale: 1 });
      const scale = (window.innerWidth * (window.devicePixelRatio || 2)) / viewport.width;
      const scaled = first.getViewport({ scale });
      const canvas = document.getElementById('preview');
      canvas.width = scaled.width;
      canvas.height = scaled.height;
      await first.render({ canvasContext: canvas.getContext('2d'), viewport: scaled }).promise;
      send({ type: 'preview', pages: pdf.numPages });

      const pages = [];
      const count = Math.min(pdf.numPages, ${MAX_PAGES});
      for (let i = 1; i <= count; i++) {
        send({ type: 'progress', stage: 'reading', page: i, pages: count });
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        pages.push({ lines: toLines(content.items) });
      }
      send({ type: 'done', pages, pageCount: pdf.numPages });
    } catch (e) {
      send({ type: 'error', code: 'unknown', message: String(e && e.message) });
    }
  }

  function onMessage(event) {
    try {
      const msg = JSON.parse(event.data);
      if (msg.type === 'load') read(msg.base64);
    } catch (e) {}
  }
  window.addEventListener('message', onMessage);
  document.addEventListener('message', onMessage);
  window.addEventListener('load', () => send({ type: 'ready' }));
</script>
</body></html>`;

export function PdfReader({
  base64,
  onEvent,
  height,
}: {
  /** The PDF file's contents, base64-encoded. */
  base64: string;
  onEvent: (event: PdfReaderEvent) => void;
  /** Height of the visible preview. */
  height: number;
}) {
  const styles = useStyles();
  // WebView's default type parameter (undefined) makes its props `never`; pass an empty one.
  const webview = useRef<WebView<object>>(null);

  const onMessage = (e: WebViewMessageEvent) => {
    let msg: { type: string } & Record<string, unknown>;
    try {
      msg = JSON.parse(e.nativeEvent.data);
    } catch {
      return;
    }
    if (msg.type === 'ready') {
      webview.current?.postMessage(JSON.stringify({ type: 'load', base64 }));
      return;
    }
    onEvent(msg as PdfReaderEvent);
  };

  return (
    <View style={[styles.frame, { height }]}>
      <WebView<object>
        ref={webview}
        source={{ html, baseUrl: 'https://localhost/' }}
        originWhitelist={['*']}
        onMessage={onMessage}
        onError={() => onEvent({ type: 'error', code: 'library' })}
        javaScriptEnabled
        scrollEnabled
        style={styles.webview}
        containerStyle={styles.webview}
      />
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  frame: {
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: c.paper(0.7),
  },
  webview: {
    flex: 1,
    backgroundColor: 'transparent',
  },
}));
