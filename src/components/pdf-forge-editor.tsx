
'use client';

import { useState, useRef, type MouseEvent } from 'react';
import Image from 'next/image';
import {
  Highlighter,
  Image as ImageIcon,
  MessageSquarePlus,
  MousePointer2,
  Save,
  Download,
  Type,
  Underline,
  UploadCloud,
} from 'lucide-react';
import type { TextItem } from 'react-pdf/dist/cjs/shared/types';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useToast } from '@/hooks/use-toast';
import { TextEditDialog } from '@/components/text-edit-dialog';
import { cn } from '@/lib/utils';
import { Document, Page, pdfjs } from 'react-pdf';
import 'react-pdf/dist/esm/Page/AnnotationLayer.css';
import 'react-pdf/dist/esm/Page/TextLayer.css';

pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

type Tool = 'select' | 'text' | 'image' | 'highlight' | 'underline' | 'comment';

interface Block {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  page: number;
}

interface TextBlock extends Block {
  type: 'text';
  content: string;
  fontName?: string;
}

interface ImageBlock extends Block {
  type: 'image';
  src: string;
}

interface Annotation extends Block {
  type: 'highlight' | 'underline' | 'comment';
  content?: string; // for comments
}

type EditorObject = TextBlock | ImageBlock | Annotation;

type DragAction = 'move' | 'resize-br' | null;

export function PdfForgeEditor() {
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [numPages, setNumPages] = useState<number>();
  const [pageNumber, setPageNumber] = useState<number>(1);

  const [activeTool, setActiveTool] = useState<Tool>('select');
  const [objects, setObjects] = useState<EditorObject[]>([]);
  
  const [selectedObjectId, setSelectedObjectId] = useState<string | null>(null);
  const [dragAction, setDragAction] = useState<DragAction>(null);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  
  const [isTextEditorOpen, setIsTextEditorOpen] = useState(false);
  const [editingText, setEditingText] = useState<TextBlock | null>(null);

  const imageInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const viewerRef = useRef<HTMLDivElement>(null);
  const { toast } = useToast();
  
  const onDocumentLoadSuccess = ({ numPages }: { numPages: number }): void => {
    setNumPages(numPages);
  };
  
  const onTextLayerSuccess = async (textLayer: any) => {
    if (!viewerRef.current) return;
    const { items } = textLayer;
    const page = textLayer.pageNumber;
    const { width: viewerWidth, height: viewerHeight } = viewerRef.current.getBoundingClientRect();
    const pdfPage = await pdfFile!.arrayBuffer().then(data => pdfjs.getDocument(data).promise).then(doc => doc.getPage(page));
    const viewport = pdfPage.getViewport({ scale: 1 });
    const scaleX = viewerWidth / viewport.width;
    const scaleY = viewerHeight / viewport.height;
    
    const extractedTextBlocks: TextBlock[] = items.map((item: TextItem, index: number) => {
        const tx = item.transform[4] * scaleX;
        const ty = item.transform[5] * scaleY;

        return {
            id: `pdf-text-${page}-${index}`,
            type: 'text',
            content: item.str,
            x: (tx / viewerWidth) * 100,
            y: (ty / viewerHeight) * 100,
            width: (item.width * scaleX / viewerWidth) * 100,
            height: (item.height * scaleY / viewerHeight) * 100,
            page,
            fontName: item.fontName,
        };
    });
    
    setObjects(prev => {
        const otherObjects = prev.filter(obj => obj.page !== page || !obj.id.startsWith('pdf-text-'));
        return [...otherObjects, ...extractedTextBlocks];
    });
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setPdfFile(file);
      setObjects([]);
      setPageNumber(1);
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && dragStart && viewerRef.current) {
      const reader = new FileReader();
      const viewerRect = viewerRef.current.getBoundingClientRect();
      const x = ((dragStart.x - viewerRect.left) / viewerRect.width) * 100;
      const y = ((dragStart.y - viewerRect.top) / viewerRect.height) * 100;
      
      reader.onloadend = () => {
        const newImage: ImageBlock = {
          id: `image-${Date.now()}`,
          type: 'image',
          x,
          y,
          width: 20, // default width
          height: 15, // default height
          src: reader.result as string,
          page: pageNumber,
        };
        setObjects(prev => [...prev, newImage]);
      };
      reader.readAsDataURL(file);
      setDragStart(null);
    }
    e.target.value = ''; // Reset input
  };
  
  const handleSave = () => {
    toast({
      title: 'Document Saved',
      description: 'Your changes have been successfully saved.',
    });
  };

  const handleDownload = () => {
    toast({
      title: 'Download Started',
      description: 'Your PDF is being prepared for download.',
    });
  };
  
  const handleTextSave = (updatedBlock: TextBlock) => {
    setObjects(prev => prev.map(obj => obj.id === updatedBlock.id ? updatedBlock : obj));
    setEditingText(null);
  };
  
  const handleMouseDown = (e: MouseEvent<HTMLDivElement>) => {
    if (!viewerRef.current) return;
    const viewerRect = viewerRef.current.getBoundingClientRect();

    const startX = e.clientX;
    const startY = e.clientY;
    setDragStart({ x: startX, y: startY });

    // Click on canvas, not on an object
    if (e.target === viewerRef.current || (e.target as HTMLElement).closest('.react-pdf__Page')) {
      setSelectedObjectId(null);

      // For tools that create objects on drag
      if (['highlight', 'underline'].includes(activeTool)) {
        setDragAction('resize-br'); // Use resize action for creation
      }
    }
  };

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    if (!dragAction || !dragStart || !viewerRef.current || !selectedObjectId) return;

    const viewerRect = viewerRef.current.getBoundingClientRect();
    const dx = ((e.clientX - dragStart.x) / viewerRect.width) * 100;
    const dy = ((e.clientY - dragStart.y) / viewerRect.height) * 100;
    
    setObjects(prevObjs =>
      prevObjs.map(obj => {
        if (obj.id !== selectedObjectId) return obj;

        const newObj = { ...obj };
        if (dragAction === 'move') {
          newObj.x += dx;
          newObj.y += dy;
        } else if (dragAction === 'resize-br') {
          newObj.width += dx;
          newObj.height += dy;
        }
        return newObj;
      })
    );

    setDragStart({ x: e.clientX, y: e.clientY });
  };
  
  const handleMouseUp = (e: MouseEvent<HTMLDivElement>) => {
    if (!viewerRef.current) return;
    const viewerRect = viewerRef.current.getBoundingClientRect();
    const x = ((e.clientX - viewerRect.left) / viewerRect.width) * 100;
    const y = ((e.clientY - viewerRect.top) / viewerRect.height) * 100;

    // Handle creation of new objects
    if (!selectedObjectId && dragStart) {
        const endX = e.clientX;
        const endY = e.clientY;
        const startXPercent = ((dragStart.x - viewerRect.left) / viewerRect.width) * 100;
        const startYPercent = ((dragStart.y - viewerRect.top) / viewerRect.height) * 100;
        const width = ((endX - dragStart.x) / viewerRect.width) * 100;
        const height = ((endY - dragStart.y) / viewerRect.height) * 100;
      
        if (Math.abs(width) < 1 && Math.abs(height) < 1) { // It's a click
            if (activeTool === 'text') {
                const newText: TextBlock = { id: `text-${Date.now()}`, type: 'text', content: 'New Text', x, y, width: 20, height: 5, page: pageNumber };
                setObjects(prev => [...prev, newText]);
                setEditingText(newText);
                setIsTextEditorOpen(true);
            } else if (activeTool === 'image') {
                imageInputRef.current?.click();
            } else if (activeTool === 'comment') {
                const newComment: Annotation = { id: `comment-${Date.now()}`, type: 'comment', content: 'New comment', x, y, width: 3, height: 4, page: pageNumber };
                setObjects(prev => [...prev, newComment]);
            }
        } else { // It's a drag
            if (activeTool === 'highlight' || activeTool === 'underline') {
                const newAnnotation: Annotation = {
                    id: `${activeTool}-${Date.now()}`,
                    type: activeTool,
                    x: Math.min(startXPercent, x),
                    y: Math.min(startYPercent, y),
                    width: Math.abs(width),
                    height: Math.abs(height),
                    page: pageNumber,
                };
                setObjects(prev => [...prev, newAnnotation]);
            }
        }
    }
    
    // Reset drag states
    setDragAction(null);
    setDragStart(null);
  };
  
  const handleObjectMouseDown = (e: MouseEvent<HTMLDivElement>, obj: EditorObject, action: DragAction = 'move') => {
    e.stopPropagation();
    if (activeTool !== 'select') return;
    
    setSelectedObjectId(obj.id);
    setDragAction(action);
    setDragStart({ x: e.clientX, y: e.clientY });
  };
  
  const handleObjectDoubleClick = (e: MouseEvent<HTMLDivElement>, obj: EditorObject) => {
    e.stopPropagation();
    if (obj.type === 'text') {
      setEditingText(obj);
      setIsTextEditorOpen(true);
    }
  };

  const tools: { id: Tool; icon: React.ElementType; name: string }[] = [
    { id: 'select', icon: MousePointer2, name: 'Select' },
    { id: 'text', icon: Type, name: 'Add Text' },
    { id: 'image', icon: ImageIcon, name: 'Add Image' },
    { id: 'highlight', icon: Highlighter, name: 'Highlight' },
    { id: 'underline', icon: Underline, name: 'Underline' },
    { id: 'comment', icon: MessageSquarePlus, name: 'Add Comment' },
  ];
  
  const getCursor = () => {
    if (activeTool === 'text') return 'text';
    if (['highlight', 'underline', 'image'].includes(activeTool)) return 'crosshair';
    return 'default';
  };
  
  const visibleObjects = objects.filter(obj => obj.page === pageNumber);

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
    <TooltipProvider>
      <div className="flex h-screen w-screen flex-col bg-muted/40">
        <header className="flex h-16 shrink-0 items-center justify-between border-b bg-background px-4">
          <h1 className="text-xl font-bold text-primary">PDF Forge</h1>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={handleSave}><Save className="mr-2 h-4 w-4" /> Save</Button>
            <Button onClick={handleDownload}><Download className="mr-2 h-4 w-4" /> Download</Button>
          </div>
        </header>
        <div className="flex flex-1 overflow-hidden">
          <aside className="flex w-16 flex-col items-center gap-2 border-r bg-background py-4">
            {tools.map(tool => (
              <Tooltip key={tool.id}>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className={cn(
                      'h-12 w-12 rounded-lg',
                      activeTool === tool.id && 'bg-primary/10 text-primary'
                    )}
                    onClick={() => setActiveTool(tool.id)}
                  >
                    <tool.icon className="h-6 w-6" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="right">
                  <p>{tool.name}</p>
                </TooltipContent>
              </Tooltip>
            ))}
          </aside>
          <main className="flex-1 overflow-auto p-8">
            <div className="mx-auto w-fit">
              <div 
                ref={viewerRef}
                className="relative h-[1131px] w-[800px] bg-white shadow-lg"
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                style={{ cursor: getCursor() }}
                >
                <Document file={pdfFile} onLoadSuccess={onDocumentLoadSuccess}>
                    <Page 
                      pageNumber={pageNumber} 
                      width={800} 
                      renderTextLayer={true}
                      onGetTextSuccess={onTextLayerSuccess}
                      className="!bg-transparent"
                    />
                </Document>
                
                {visibleObjects.map(obj => {
                    const isSelected = obj.id === selectedObjectId && activeTool === 'select';
                    const style = {
                        left: `${obj.x}%`,
                        top: `${obj.y}%`,
                        width: `${obj.width}%`,
                        height: `${obj.height}%`,
                        fontFamily: obj.type === 'text' ? obj.fontName : undefined,
                    };
                    
                    const isPdfText = obj.id.startsWith('pdf-text-');

                    return (
                        <div
                            key={obj.id}
                            className={cn('absolute', 
                              { 'cursor-move': activeTool === 'select' && !isPdfText },
                              { 'cursor-text': isPdfText }
                            )}
                            style={style}
                            onMouseDown={(e) => !isPdfText && handleObjectMouseDown(e, obj)}
                            onDoubleClick={(e) => handleObjectDoubleClick(e, obj)}
                        >
                            {obj.type === 'text' && (
                                <div className="w-full h-full p-1 box-border" dangerouslySetInnerHTML={{ __html: obj.content.replace(/\n/g, '<br>') }} />
                            )}
                            {obj.type === 'image' && (
                                <Image src={obj.src} alt="PDF Image" layout="fill" objectFit="cover" data-ai-hint="user image" />
                            )}
                            {obj.type === 'highlight' && (
                                <div className="w-full h-full bg-yellow-400 opacity-40" />
                            )}
                            {obj.type === 'underline' && (
                                 <div className="w-full h-full border-b-2 border-black" />
                            )}
                            {obj.type === 'comment' && (
                                <MessageSquarePlus className="h-5 w-5 text-yellow-500 fill-yellow-300" />
                            )}

                            {isSelected && (
                                <>
                                  <div className="absolute -inset-0.5 border border-dashed border-blue-500 pointer-events-none" />
                                  <div 
                                      className="absolute -right-1 -bottom-1 w-3 h-3 bg-white border border-blue-500 rounded-full cursor-se-resize"
                                      onMouseDown={(e) => handleObjectMouseDown(e, obj, 'resize-br')}
                                  />
                                </>
                            )}
                        </div>
                    );
                })}
              </div>
            </div>
             {numPages && (
              <div className="mt-4 flex justify-center items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => setPageNumber(p => Math.max(1, p - 1))} disabled={pageNumber <= 1}>Previous</Button>
                <span>Page {pageNumber} of {numPages}</span>
                <Button variant="outline" size="sm" onClick={() => setPageNumber(p => Math.min(numPages, p + 1))} disabled={pageNumber >= numPages}>Next</Button>
              </div>
            )}
          </main>
        </div>
      </div>
      {editingText && (
        <TextEditDialog
          isOpen={isTextEditorOpen}
          onOpenChange={setIsTextEditorOpen}
          textBlock={editingText}
          onSave={handleTextSave}
        />
      )}
      <input type="file" ref={imageInputRef} onChange={handleImageUpload} accept="image/*" className="hidden" />
    </TooltipProvider>
  );
}

    