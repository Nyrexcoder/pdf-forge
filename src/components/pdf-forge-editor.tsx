
'use client';

import { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import Image from 'next/image';
import { FileText, Download, UploadCloud, Type, Image as ImageIcon, MousePointer, Highlighter, Sparkles } from 'lucide-react';
import type { PDFDocumentProxy, PageViewport, TextItem } from 'react-pdf/dist/cjs/shared/types';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { Document, Page, pdfjs } from 'react-pdf';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover';

pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

type Tool = 'select' | 'text' | 'image' | 'highlight';

interface PdfObject {
  id: string;
  page: number;
  type: 'text' | 'image';
  x: number;
  y: number;
  width: number;
  height: number;
  content: string; // For text, this is the text content. For images, the data URL.
  rotation: number;
}

export function PdfForgeEditor() {
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [numPages, setNumPages] = useState<number>();
  const [pageNumber, setPageNumber] = useState<number>(1);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  
  const [objects, setObjects] = useState<Record<string, PdfObject>>({});
  const [activeObjectId, setActiveObjectId] = useState<string | null>(null);
  const [activeTool, setActiveTool] = useState<Tool>('select');

  const pdfInputRef = useRef<HTMLInputElement>(null);
  const viewerRef = useRef<HTMLDivElement>(null);
  const { toast } = useToast();
  
  const [inlineEditorState, setInlineEditorState] = useState({
    visible: false,
    top: 0,
    left: 0,
  });

  const pdfDocument = useMemo(() => {
    if (!pdfFile) return null;
    return pdfjs.getDocument(URL.createObjectURL(pdfFile)).promise;
  }, [pdfFile]);

  const onDocumentLoadSuccess = (doc: PDFDocumentProxy): void => {
    setNumPages(doc.numPages);
    setPageNumber(1);
    setObjects({});
  };

  const onTextLayerSuccess = useCallback(async (textLayer: any) => {
    if (!viewerRef.current || !pdfDocument) return;
  
    const page = textLayer.pageNumber;
    const { width: viewerWidth, height: viewerHeight } = viewerRef.current.getBoundingClientRect();
  
    // The viewport needs to be fetched from the loaded PDF document promise.
    const pdfPage = await pdfDocument.then(doc => doc.getPage(page));
    const viewport = pdfPage.getViewport({ scale: 1 });
    const scaleX = viewerWidth / viewport.width;
    const scaleY = viewerHeight / viewport.height;
  
    const newObjects: Record<string, PdfObject> = {};
    for (const item of textLayer.items as (TextItem & { width: number; height: number; transform: number[] })[]) {
      const id = `page${page}-item${Math.random()}`;
      const [fontHeight, , , , x, y] = item.transform;
      
      const rotation = Math.atan2(item.transform[1], item.transform[0]) * (180 / Math.PI);
  
      newObjects[id] = {
        id,
        page,
        type: 'text',
        x: x * scaleX,
        y: (viewport.height - y) * scaleY - (fontHeight * scaleY),
        width: item.width * scaleX,
        height: fontHeight * scaleY,
        content: item.str,
        rotation,
      };
    }
  
    setObjects(prev => ({ ...prev, ...newObjects }));
  }, [pdfDocument]);
  

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setPdfFile(file);
      setObjects({});
    }
  };

  const handleDownload = () => {
    toast({
      title: 'Download Started',
      description: 'Your PDF is being prepared for download.',
    });
    // In a real app, this would trigger a backend process to generate the final PDF
  };

  const handleObjectMouseDown = (id: string, e: React.MouseEvent) => {
    if (activeTool === 'select') {
      setActiveObjectId(id);
      const obj = objects[id];
       if (obj.type === 'text') {
        setInlineEditorState({
          visible: true,
          top: e.clientY,
          left: e.clientX,
        });
      } else {
        setInlineEditorState({ visible: false, top: 0, left: 0 });
      }
    }
  };
  
  const handleCanvasClick = (e: React.MouseEvent) => {
    // If we click outside an active object, deactivate it.
    if (activeObjectId && e.target === viewerRef.current) {
      setActiveObjectId(null);
      setInlineEditorState({ visible: false, top: 0, left: 0 });
    }
  };

  const handleTextChange = (id: string, newContent: string) => {
    setObjects(prev => ({
      ...prev,
      [id]: {
        ...prev[id],
        content: newContent,
      },
    }));
  };

  const renderObjectsForPage = (page: number) => {
    return Object.values(objects)
      .filter(obj => obj.page === page)
      .map(obj => {
        const style: React.CSSProperties = {
          position: 'absolute',
          left: `${obj.x}px`,
          top: `${obj.y}px`,
          width: `${obj.width}px`,
          height: `${obj.height}px`,
          transform: `rotate(${obj.rotation}deg)`,
          transformOrigin: 'top left',
        };

        const isActive = activeObjectId === obj.id;

        if (obj.type === 'text') {
          return (
            <div
              key={obj.id}
              style={style}
              className={cn(
                'text-black whitespace-nowrap',
                'cursor-pointer hover:outline-blue-400 hover:outline-dashed hover:outline-1',
                { 'outline-blue-500 outline-2 outline': isActive && activeTool === 'select' }
              )}
              onMouseDown={(e) => handleObjectMouseDown(obj.id, e)}
              contentEditable={isActive && activeTool === 'select'}
              suppressContentEditableWarning
              onBlur={(e) => handleTextChange(obj.id, e.currentTarget.textContent || '')}
            >
              {obj.content}
            </div>
          );
        }

        return null;
      });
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
          <div className="p-6 pt-0">
            <Button size="lg" onClick={() => pdfInputRef.current?.click()}>
              Upload PDF
            </Button>
            <input type="file" ref={pdfInputRef} onChange={handleFileUpload} accept=".pdf" className="hidden" />
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen flex-col bg-muted/40">
      <header className="flex h-16 shrink-0 items-center justify-between border-b bg-background px-4">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <FileText className="h-6 w-6 text-primary" />
            <h1 className="text-xl font-bold text-primary">PDF Forge</h1>
          </div>
           <div className="flex items-center gap-1 rounded-md bg-muted p-1">
            <Button variant={activeTool === 'select' ? 'secondary' : 'ghost'} size="icon" onClick={() => setActiveTool('select')}>
              <MousePointer className="h-4 w-4" />
            </Button>
            <Button variant={activeTool === 'text' ? 'secondary' : 'ghost'} size="icon" onClick={() => setActiveTool('text')}>
              <Type className="h-4 w-4" />
            </Button>
            <Button variant={activeTool === 'image' ? 'secondary' : 'ghost'} size="icon" onClick={() => setActiveTool('image')}>
              <ImageIcon className="h-4 w-4" />
            </Button>
             <Button variant={activeTool === 'highlight' ? 'secondary' : 'ghost'} size="icon" onClick={() => setActiveTool('highlight')}>
              <Highlighter className="h-4 w-4" />
            </Button>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={handleDownload} disabled={Object.keys(objects).length === 0}>
            <Download className="mr-2 h-4 w-4" /> Download
          </Button>
        </div>
      </header>
      <main className="flex-1 overflow-auto p-8" onClick={handleCanvasClick}>
          <div className="mx-auto w-fit">
            <div ref={viewerRef} className="relative h-[1131px] w-[800px] bg-white shadow-lg">
              <Document file={pdfFile} onLoadSuccess={onDocumentLoadSuccess}>
                <Page 
                  pageNumber={pageNumber} 
                  width={800} 
                  renderTextLayer={true}
                  onGetTextSuccess={onTextLayerSuccess}
                  className="!bg-transparent"
                />
              </Document>
              <div className="absolute inset-0">
                {renderObjectsForPage(pageNumber)}
              </div>
            </div>
          </div>
          {numPages && (
            <div className="mt-4 flex justify-center items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
                disabled={pageNumber <= 1}
              >
                Previous
              </Button>
              <span>
                Page {pageNumber} of {numPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPageNumber((p) => Math.min(numPages, p + 1))}
                disabled={pageNumber >= numPages}
              >
                Next
              </Button>
            </div>
          )}
        </main>
         <Popover open={inlineEditorState.visible} onOpenChange={(isOpen) => setInlineEditorState(prev => ({...prev, visible: isOpen}))}>
          <PopoverTrigger asChild>
            <div style={{ top: inlineEditorState.top, left: inlineEditorState.left, position: 'fixed' }} />
          </PopoverTrigger>
          <PopoverContent className="w-auto p-1" side="top" align="center" sideOffset={5}>
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="sm">
                <Sparkles className="h-4 w-4 mr-2" /> Replace with AI
              </Button>
            </div>
          </PopoverContent>
        </Popover>
    </div>
  );
}
