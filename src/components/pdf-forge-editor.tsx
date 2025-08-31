
'use client';

import { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import {
  FileText,
  Download,
  UploadCloud,
  Type,
  Image as ImageIcon,
  MousePointer,
  Highlighter,
  Pen,
  Square,
  Circle,
  ArrowRight,
  Minus,
} from 'lucide-react';
import type { PDFDocumentProxy } from 'react-pdf/dist/cjs/shared/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { Document, Page, pdfjs } from 'react-pdf';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';

pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

type Tool = 'select' | 'text' | 'image' | 'draw' | 'shape' | 'highlight';
type ShapeType = 'rectangle' | 'circle' | 'line' | 'arrow';

interface PdfObject {
  id: string;
  page: number;
  type: 'text' | 'image' | 'drawing' | 'shape';
  x: number;
  y: number;
  width?: number;
  height?: number;
  content: string; // Text content, image data URL, or drawing path data
  rotation?: number;
  // Drawing specific
  path?: string; 
  strokeWidth?: number;
  stroke?: string;
  // Shape specific
  shape?: ShapeType;
  fill?: string;
}

export function PdfForgeEditor() {
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [numPages, setNumPages] = useState<number>(0);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  
  const [objects, setObjects] = useState<Record<string, PdfObject>>({});
  const [activeObjectId, setActiveObjectId] = useState<string | null>(null);
  const [activeTool, setActiveTool] = useState<Tool>('select');

  const pdfInputRef = useRef<HTMLInputElement>(null);
  const viewerRef = useRef<HTMLDivElement>(null);
  const drawingCanvasRef = useRef<SVGSVGElement>(null);
  
  const [isDrawing, setIsDrawing] = useState(false);
  const [currentPath, setCurrentPath] = useState('');

  const { toast } = useToast();

  const onDocumentLoadSuccess = ({ numPages: nextNumPages }: PDFDocumentProxy): void => {
    setNumPages(nextNumPages);
    setObjects({});
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && file.type === 'application/pdf') {
      setPdfFile(file);
      setObjects({});
    } else {
      toast({
        variant: 'destructive',
        title: 'Invalid File Type',
        description: 'Please upload a valid PDF file.',
      });
    }
  };
  
  const handleDownload = () => {
    toast({
      title: 'Download Started',
      description: 'Your PDF is being prepared for download.',
    });
    // In a real app, this would trigger a backend process to generate the final PDF
  };

  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (activeTool !== 'draw' || !viewerRef.current) return;

    setIsDrawing(true);
    const { left, top } = viewerRef.current.getBoundingClientRect();
    const x = e.clientX - left;
    const y = e.clientY - top;
    setCurrentPath(`M ${x} ${y}`);
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDrawing || activeTool !== 'draw' || !viewerRef.current) return;

    const { left, top } = viewerRef.current.getBoundingClientRect();
    const x = e.clientX - left;
    const y = e.clientY - top;
    setCurrentPath(prev => `${prev} L ${x} ${y}`);
  };

  const handleCanvasMouseUp = () => {
    if (!isDrawing || activeTool !== 'draw') return;
    
    setIsDrawing(false);
    const newObjectId = `draw_${Date.now()}`;
    const newObject: PdfObject = {
      id: newObjectId,
      page: 1, // This needs to be dynamic based on current page
      type: 'drawing',
      x: 0,
      y: 0,
      path: currentPath,
      stroke: 'black',
      strokeWidth: 2,
      content: '',
    };
    setObjects(prev => ({ ...prev, [newObjectId]: newObject }));
    setCurrentPath('');
  };


  const renderPageThumbnails = () => {
    return Array.from(new Array(numPages), (el, index) => (
      <div key={`thumb-${index + 1}`} className="mb-2 p-1 border-2 border-transparent hover:border-primary cursor-pointer">
        <Document file={pdfFile} loading="">
          <Page pageNumber={index + 1} width={100} renderTextLayer={false} renderAnnotationLayer={false} />
        </Document>
        <p className="text-center text-sm">Page {index + 1}</p>
      </div>
    ));
  };

  const renderObjectsForPage = (pageNumber: number) => {
    return Object.values(objects).filter(obj => obj.page === pageNumber).map(obj => {
      if (obj.type === 'drawing' && obj.path) {
        return (
          <path
            key={obj.id}
            d={obj.path}
            stroke={obj.stroke}
            strokeWidth={obj.strokeWidth}
            fill="none"
          />
        );
      }
      return null;
    });
  };

  const renderCurrentPage = () => {
    if (!pdfFile) return null;
    return (
      <div
        ref={viewerRef}
        className="relative h-[1131px] w-[800px] bg-white shadow-lg mx-auto"
        onMouseDown={handleCanvasMouseDown}
        onMouseMove={handleCanvasMouseMove}
        onMouseUp={handleCanvasMouseUp}
        onMouseLeave={handleCanvasMouseUp} // End drawing if mouse leaves canvas
      >
        <Document file={pdfFile} onLoadSuccess={onDocumentLoadSuccess} loading="">
          {Array.from(new Array(numPages), (el, index) => (
            <Page
              key={`page_${index + 1}`}
              pageNumber={index + 1}
              width={800}
              className="!bg-transparent mb-4 shadow-lg"
            />
          ))}
        </Document>
        <svg
          ref={drawingCanvasRef}
          className="absolute inset-0 w-full h-full pointer-events-none"
        >
          {isDrawing && <path d={currentPath} stroke="black" strokeWidth={2} fill="none" />}
          {renderObjectsForPage(1)}
        </svg>
      </div>
    );
  };


  if (!pdfFile) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-background">
        <Card className="w-[450px] text-center shadow-xl">
          <CardHeader>
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-primary/10">
              <UploadCloud className="h-8 w-8 text-primary" />
            </div>
            <CardTitle>Upload your PDF</CardTitle>
            <CardDescription>Drag and drop your file here or click to browse.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button size="lg" onClick={() => pdfInputRef.current?.click()}>
              Upload PDF
            </Button>
            <input type="file" ref={pdfInputRef} onChange={handleFileUpload} accept=".pdf" className="hidden" />
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen flex-col bg-muted/40">
      <header className="flex h-16 shrink-0 items-center justify-between border-b bg-background px-4">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 text-primary">
            <FileText className="h-6 w-6" />
            <h1 className="text-xl font-bold">PDF Forge</h1>
          </div>
        </div>
        <div className="flex items-center gap-1 rounded-md bg-muted p-1">
            <Button variant={activeTool === 'select' ? 'secondary' : 'ghost'} size="icon" onClick={() => setActiveTool('select')} title="Select"><MousePointer className="h-4 w-4" /></Button>
            <Button variant={activeTool === 'text' ? 'secondary' : 'ghost'} size="icon" onClick={() => setActiveTool('text')} title="Add Text"><Type className="h-4 w-4" /></Button>
            <Button variant={activeTool === 'image' ? 'secondary' : 'ghost'} size="icon" onClick={() => setActiveTool('image')} title="Add Image"><ImageIcon className="h-4 w-4" /></Button>
            <Button variant={activeTool === 'draw' ? 'secondary' : 'ghost'} size="icon" onClick={() => setActiveTool('draw')} title="Draw"><Pen className="h-4 w-4" /></Button>
            <Button variant={activeTool === 'highlight' ? 'secondary' : 'ghost'} size="icon" onClick={() => setActiveTool('highlight')} title="Highlight"><Highlighter className="h-4 w-4" /></Button>
            <Button variant={activeTool === 'shape' ? 'secondary' : 'ghost'} size="icon" onClick={() => setActiveTool('shape')} title="Add Shape"><Square className="h-4 w-4" /></Button>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={handleDownload} disabled={isProcessing}>
            <Download className="mr-2 h-4 w-4" /> Apply changes
          </Button>
        </div>
      </header>
      <div className="flex flex-1 overflow-hidden">
        <aside className="w-64 flex-shrink-0 border-r bg-background overflow-y-auto p-4">
            <h2 className="text-lg font-semibold mb-4">Pages</h2>
            {pdfFile && numPages > 0 ? (
                 <ScrollArea className="h-full">
                    {renderPageThumbnails()}
                 </ScrollArea>
            ) : <p className="text-sm text-muted-foreground">No pages found.</p>}
        </aside>
        <main className="flex-1 overflow-auto p-8">
            {renderCurrentPage()}
        </main>
      </div>
    </div>
  );
}
