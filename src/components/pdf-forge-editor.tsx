
'use client';

import { useState, useRef, useMemo } from 'react';
import Image from 'next/image';
import { FileText, Wand2, Download, UploadCloud } from 'lucide-react';
import type { PDFDocumentProxy } from 'react-pdf/dist/cjs/shared/types';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { Document, Page, pdfjs } from 'react-pdf';
import { Textarea } from '@/components/ui/textarea';
import { parsePdfInstructions, type EditOperation } from '@/ai/flows/parse-pdf-instructions';
import { ScrollArea } from '@/components/ui/scroll-area';

pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

export function PdfForgeEditor() {
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [prompt, setPrompt] = useState<string>('');
  const [numPages, setNumPages] = useState<number>();
  const [pageNumber, setPageNumber] = useState<number>(1);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [edits, setEdits] = useState<EditOperation[]>([]);

  const pdfInputRef = useRef<HTMLInputElement>(null);
  const viewerRef = useRef<HTMLDivElement>(null);
  const { toast } = useToast();

  const pdfDocument = useMemo(() => {
    if (!pdfFile) return null;
    return pdfjs.getDocument(URL.createObjectURL(pdfFile)).promise;
  }, [pdfFile]);

  const onDocumentLoadSuccess = (doc: PDFDocumentProxy): void => {
    setNumPages(doc.numPages);
    setPageNumber(1);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setPdfFile(file);
      setEdits([]);
      setPrompt('');
    }
  };

  const handleApplyEdits = async () => {
    if (!prompt) {
      toast({
        title: 'Prompt is empty',
        description: 'Please describe the edits you want to make.',
        variant: 'destructive',
      });
      return;
    }
    setIsProcessing(true);
    toast({
      title: 'Processing Edits',
      description: 'The AI is analyzing your instructions. This may take a moment.',
    });
    try {
      const result = await parsePdfInstructions({ prompt });
      setEdits(result.operations);
      toast({
        title: 'Edits Applied',
        description: 'The requested edits have been applied to the preview.',
      });
    } catch (error) {
      console.error(error);
      toast({
        title: 'Error Processing Edits',
        description: 'An unexpected error occurred while parsing your instructions.',
        variant: 'destructive',
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDownload = () => {
    toast({
      title: 'Download Started',
      description: 'Your PDF is being prepared for download.',
    });
    // In a real app, this would trigger a backend process to generate the final PDF
  };

  const renderEditsForPage = (page: number) => {
    if (!viewerRef.current) return null;

    const pageEdits = edits.filter(edit => 'page' in edit && edit.page === page);
    const globalEdits = edits.filter(edit => 'page' in edit && edit.page === 'global');

    return [...pageEdits, ...globalEdits].map((edit, index) => {
      const hasPosition = 'position' in edit && !!edit.position;
      const style: React.CSSProperties = {
        position: 'absolute',
        left: hasPosition ? `${edit.position!.x}px` : '10px',
        top: hasPosition ? `${edit.position!.y}px` : `${10 + index * 40}px`,
        width: edit.size ? `${edit.size.width}px` : undefined,
        height: edit.size ? `${edit.size.height}px` : undefined,
      };

      if (!hasPosition && (edit.type === 'findAndReplace' || edit.type === 'replaceText' || edit.type === 'highlight' || edit.type === 'addLink')) {
         style.backgroundColor = 'rgba(255, 255, 0, 0.3)';
         style.border = '1px dashed #cccc00';
         style.padding = '2px 5px';
         style.borderRadius = '3px';
         style.width = 'auto';
      }

      switch (edit.type) {
        case 'replaceText':
          return (
            <div key={index} style={style} className="bg-blue-200 p-1 rounded">
              <p className="text-xs text-blue-800">REPLACE "{edit.targetText}" WITH:</p>
              <p className="text-sm font-bold">{edit.newContent}</p>
            </div>
          );
        case 'addImage':
          if (!hasPosition) return null;
          return (
            <div key={index} style={style} className="border-2 border-dashed border-green-500">
              <Image src={edit.imageUrl} alt="New Image" layout="fill" objectFit="contain" data-ai-hint="placeholder image" />
            </div>
          );
        case 'addShape':
           if (!hasPosition) return null;
          return (
            <div
              key={index}
              style={{
                ...style,
                backgroundColor: !edit.borderOnly && edit.color ? edit.color : 'transparent',
                border: `2px solid ${edit.color || 'red'}`,
                borderRadius: edit.shape === 'ellipse' ? '50%' : '0',
              }}
            />
          );
        case 'whiteout':
          if (!hasPosition) return null;
          return <div key={index} style={{ ...style, backgroundColor: 'white' }} />;
        case 'addLink':
          return (
            <div key={index} style={style} className="p-1 bg-gray-200 rounded">
              <a href={edit.url} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-600 underline">
                Link: {edit.targetText}
              </a>
            </div>
          );
        case 'highlight':
          return <div key={index} style={{...style, backgroundColor: 'yellow', opacity: 0.5 }}>
             <p className="text-xs text-yellow-800">HIGHLIGHT: "{edit.targetText}"</p>
          </div>;
        case 'addFormField':
          if (!hasPosition) return null;
          if (edit.fieldType === 'checkbox') {
            return (
              <div key={index} style={style} className="flex items-center gap-2">
                <input type="checkbox" className="h-4 w-4" />
                <label className="text-sm">{edit.label}</label>
              </div>
            );
          }
          return (
             <div key={index} style={style} className="p-1 border border-dashed border-gray-400">
              <p className="text-xs text-gray-600">FORM FIELD: {edit.label} ({edit.fieldType})</p>
            </div>
          );
        case 'addSignature':
           if (!hasPosition) return null;
          return (
            <div key={index} style={style} className="p-1 border border-dashed border-black">
              <p style={{ fontFamily: 'cursive', fontSize: '24px' }}>{edit.signatureText}</p>
            </div>
          );
        case 'findAndReplace':
          return (
             <div key={index} style={style}>
              <p className="text-xs text-purple-800">FIND "{edit.find}" and REPLACE with "{edit.replace}"</p>
            </div>
          )
        default:
          return null;
      }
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
        <div className="flex items-center gap-2">
          <FileText className="h-6 w-6 text-primary" />
          <h1 className="text-xl font-bold text-primary">PDF Forge</h1>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={handleDownload} disabled={edits.length === 0}>
            <Download className="mr-2 h-4 w-4" /> Download
          </Button>
        </div>
      </header>
      <div className="flex flex-1 overflow-hidden">
        <aside className="w-[400px] flex flex-col border-r bg-background p-4">
          <h2 className="text-lg font-semibold mb-2">Editing Instructions</h2>
          <p className="text-sm text-muted-foreground mb-4">
            Describe the changes you want to make to the PDF. You can modify text, add images, and more.
          </p>
          <ScrollArea className="flex-1 -mx-4">
            <Textarea
              placeholder="e.g., On page 2, replace 'John Doe' with 'Jane Smith'."
              className="h-full w-full resize-none border-0 rounded-none focus-visible:ring-0"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
            />
          </ScrollArea>
          <Button onClick={handleApplyEdits} disabled={isProcessing} className="mt-4 w-full">
            <Wand2 className="mr-2 h-4 w-4" />
            {isProcessing ? 'Processing...' : 'Apply Edits'}
          </Button>
        </aside>
        <main className="flex-1 overflow-auto p-8">
          <div className="mx-auto w-fit">
            <div ref={viewerRef} className="relative h-[1131px] w-[800px] bg-white shadow-lg">
              <Document file={pdfFile} onLoadSuccess={onDocumentLoadSuccess}>
                <Page
                  pageNumber={pageNumber}
                  width={800}
                  renderTextLayer={true}
                  className="!bg-transparent"
                />
              </Document>
              {renderEditsForPage(pageNumber)}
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
      </div>
    </div>
  );
}
