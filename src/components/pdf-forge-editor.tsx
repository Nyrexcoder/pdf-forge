'use client';

import * as React from 'react';
import { useState, useRef, useCallback } from 'react';
import { FileText, Download, UploadCloud } from 'lucide-react';
import type { PDFDocumentProxy } from 'react-pdf/dist/cjs/shared/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { Document, Page, pdfjs } from 'react-pdf';
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';

pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

interface TextItem {
  str: string;
  width: number;
  height: number;
  transform: number[];
  fontName: string;
}

interface EditableText {
  id: string;
  page: number;
  text: string;
  originalText: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontName: string;
  transform: number[];
}

export function PdfForgeEditor() {
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [numPages, setNumPages] = useState<number>(0);
  const [pdfDocument, setPdfDocument] = useState<PDFDocumentProxy | null>(null);
  const [textItems, setTextItems] = useState<Record<number, TextItem[]>>({});
  const [edits, setEdits] = useState<Record<string, EditableText>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [hoverId, setHoverId] = useState<string | null>(null);

  const pdfInputRef = useRef<HTMLInputElement>(null);
  const viewerRef = useRef<HTMLDivElement>(null);
  const { toast } = useToast();

  const onDocumentLoadSuccess = (pdf: PDFDocumentProxy): void => {
    setPdfDocument(pdf);
    setNumPages(pdf.numPages);
    setTextItems({});
    setEdits({});
    setEditingId(null);
  };

  const onTextLayerSuccess = useCallback((pageIndex: number, items: any[]) => {
    setTextItems(prev => ({ ...prev, [pageIndex]: items }));
  }, []);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && file.type === 'application/pdf') {
      setPdfFile(file);
    } else {
      toast({
        variant: 'destructive',
        title: 'Invalid File Type',
        description: 'Please upload a valid PDF file.',
      });
    }
  };

  const handleDownload = async () => {
    if (!pdfFile || !pdfDocument) return;

    toast({ title: 'Applying Changes...', description: 'Preparing your PDF...' });

    try {
      const existingPdfBytes = await pdfFile.arrayBuffer();
      const pdfDoc = await PDFDocument.load(existingPdfBytes);
      const pages = pdfDoc.getPages();
      const helveticaFont = await pdfDoc.embedFont(StandardFonts.Helvetica);

      for (const edit of Object.values(edits)) {
        if (edit.text !== edit.originalText) {
          const page = pages[edit.page - 1];
          const pdfjsPage = await pdfDocument.getPage(edit.page);
          const viewport = pdfjsPage.getViewport({ scale: 1 });

          const textX = edit.x;
          const textY = viewport.height - edit.y - edit.height;

          // white-out old text
          page.drawRectangle({
            x: textX,
            y: textY,
            width: edit.width + 2,
            height: edit.height + 4,
            color: rgb(1, 1, 1),
          });

          // draw new text
          page.drawText(edit.text, {
            x: textX,
            y: textY,
            font: helveticaFont,
            size: edit.transform[0],
            color: rgb(0, 0, 0),
          });
        }
      }

      const pdfBytes = await pdfDoc.save();
      const blob = new Blob([pdfBytes], { type: 'application/pdf' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `edited_${pdfFile.name}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      toast({ title: 'Download Ready!', description: 'Edited PDF downloaded.' });
    } catch (error) {
      console.error("Error saving PDF:", error);
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Could not apply changes.',
      });
    }
  };

  const handleTextClick = (item: TextItem, page: number) => {
    const id = `p${page}-${item.transform[4]}-${item.transform[5]}`;
    if (!edits[id]) {
      setEdits(prev => ({
        ...prev,
        [id]: {
          id,
          page,
          text: item.str,
          originalText: item.str,
          x: item.transform[4],
          y: item.transform[5],
          width: item.width,
          height: item.height,
          fontName: item.fontName,
          transform: item.transform,
        },
      }));
    }
    setEditingId(id);
  };

  const handleEditChange = (id: string, newText: string) => {
    setEdits(prev => ({ ...prev, [id]: { ...prev[id], text: newText } }));
  };

  const handleEditBlur = () => setEditingId(null);

  const renderTextLayerOverlay = (pageNumber: number) => {
    if (!textItems[pageNumber]) return null;

    return (
      <>
        {Object.values(edits)
          .filter(e => e.page === pageNumber)
          .map(edit => (
            editingId !== edit.id && (
              <div
                key={edit.id}
                onMouseEnter={() => setHoverId(edit.id)}
                onMouseLeave={() => setHoverId(null)}
                onClick={() => setEditingId(edit.id)}
                className={`absolute cursor-text ${
                  hoverId === edit.id ? 'bg-yellow-200/50 border border-yellow-500' : ''
                }`}
                style={{
                  left: `${edit.x}px`,
                  top: `${edit.y}px`,
                  width: `${edit.width}px`,
                  height: `${edit.height}px`,
                  fontSize: `${edit.transform[0]}px`,
                  lineHeight: 1,
                }}
              >
                {edit.text}
              </div>
            )
          ))}
        {editingId && edits[editingId]?.page === pageNumber && (
          <textarea
            autoFocus
            value={edits[editingId].text}
            onChange={(e) => handleEditChange(editingId, e.target.value)}
            onBlur={handleEditBlur}
            className="absolute bg-blue-200/70 border border-blue-600 z-10 resize-none overflow-hidden"
            style={{
              left: `${edits[editingId].x}px`,
              top: `${edits[editingId].y}px`,
              width: `${edits[editingId].width}px`,
              height: `${edits[editingId].height}px`,
              fontSize: `${edits[editingId].transform[0]}px`,
              lineHeight: 1,
            }}
          />
        )}
      </>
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
            <CardDescription>Click below to select a PDF file.</CardDescription>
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
      <header className="flex h-16 items-center justify-between border-b bg-background px-4">
        <div className="flex items-center gap-2 text-primary">
          <FileText className="h-6 w-6" />
          <h1 className="text-xl font-bold">PDF Forge</h1>
        </div>
        <Button onClick={handleDownload}>
          <Download className="mr-2 h-4 w-4" /> Apply changes
        </Button>
      </header>

      <div className="flex-1 overflow-auto p-8" ref={viewerRef}>
        <Document file={pdfFile} onLoadSuccess={onDocumentLoadSuccess}>
          <div className="relative">
            {Array.from(new Array(numPages), (_, index) => (
              <Page
                key={`page_${index + 1}`}
                pageNumber={index + 1}
                width={800}
                className="relative mb-4 shadow-lg"
                onGetTextSuccess={(items) => onTextLayerSuccess(index + 1, items)}
                customTextRenderer={({ str, itemIndex }) => {
                  const pageItems = textItems[index + 1] || [];
                  const item = pageItems[itemIndex];
                  if (!item) return str;

                  const id = `p${index + 1}-${item.transform[4]}-${item.transform[5]}`;
                  const currentText = edits[id]?.text || str;

                  return (
                    <span
                      onClick={() => handleTextClick(item, index + 1)}
                      onMouseEnter={() => setHoverId(id)}
                      onMouseLeave={() => setHoverId(null)}
                      className={hoverId === id ? "bg-yellow-200 cursor-pointer" : ""}
                    >
                      {currentText}
                    </span>
                  );
                }}
              />
            ))}
            <div className="absolute inset-0 pointer-events-none">
              {Array.from(new Array(numPages), (_, index) => renderTextLayerOverlay(index + 1))}
            </div>
          </div>
        </Document>
      </div>
    </div>
  );
}
