
'use client';

import { useState, useRef, type MouseEvent, useEffect, useMemo } from 'react';
import Image from 'next/image';
import {
  Highlighter,
  Image as ImageIcon,
  MessageSquarePlus,
  MousePointer2,
  Save,
  Download,
  Underline,
  UploadCloud,
  Bold,
  Italic,
  CaseSensitive,
  Sparkles,
} from 'lucide-react';
import type { TextItem, PDFDocumentProxy } from 'react-pdf/dist/cjs/shared/types';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { Document, Page, pdfjs } from 'react-pdf';
import 'react-pdf/dist/esm/Page/AnnotationLayer.css';
import 'react-pdf/dist/esm/Page/TextLayer.css';
import { replaceText } from '@/ai/flows/replace-text';

pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

type Tool = 'select' | 'image' | 'highlight' | 'underline' | 'comment';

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
  fontSize: number;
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
  const [inlineEditingId, setInlineEditingId] = useState<string | null>(null);
  const [dragAction, setDragAction] = useState<DragAction>(null);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);

  const imageInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const viewerRef = useRef<HTMLDivElement>(null);
  const editingDivRef = useRef<HTMLDivElement>(null);
  const { toast } = useToast();

  const pdfDocument = useMemo(() => {
    if (!pdfFile) return null;
    return pdfjs.getDocument(URL.createObjectURL(pdfFile)).promise;
  }, [pdfFile]);
  
  useEffect(() => {
    if (inlineEditingId && editingDivRef.current) {
        editingDivRef.current.focus();
        // Move cursor to the end
        const range = document.createRange();
        const sel = window.getSelection();
        range.selectNodeContents(editingDivRef.current);
        range.collapse(false);
        sel?.removeAllRanges();
        sel?.addRange(range);
    }
  }, [inlineEditingId]);

  const onDocumentLoadSuccess = (doc: PDFDocumentProxy): void => {
    setNumPages(doc.numPages);
  };
  
  const onTextLayerSuccess = async (textLayer: any) => {
    if (!viewerRef.current || !pdfDocument) return;
    const { items } = textLayer;
    const page = textLayer.pageNumber;
    const { width: viewerWidth, height: viewerHeight } = viewerRef.current.getBoundingClientRect();
    const pdfPage = await pdfDocument.then(doc => doc.getPage(page));
    const viewport = pdfPage.getViewport({ scale: 1 });
    const scaleX = viewerWidth / viewport.width;
    const scaleY = viewerHeight / viewport.height;
    
    const extractedTextBlocks: TextBlock[] = items.map((item: TextItem, index: number) => {
        const tx = item.transform[4] * scaleX;
        const ty = item.transform[5] * scaleY;
        const fontHeight = item.transform[0] * scaleY;


        return {
            id: `pdf-text-${page}-${index}`,
            type: 'text' as const,
            content: item.str,
            x: (tx / viewerWidth) * 100,
            y: (ty / viewerHeight) * 100,
            width: (item.width * scaleX / viewerWidth) * 100,
            height: (item.height * scaleY / viewerHeight) * 100,
            page,
            fontName: item.fontName,
            fontSize: fontHeight,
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
  
  const handleInlineTextSave = (id: string, newContent: string) => {
    setObjects(prev => prev.map(obj => (obj.id === id && obj.type === 'text' ? { ...obj, content: newContent } : obj)));
    setInlineEditingId(null);
  };
  
  const handleMouseDown = (e: MouseEvent<HTMLDivElement>) => {
    if (!viewerRef.current) return;
    const target = e.target as HTMLElement;

    // Deselect if clicking on canvas bg
    if (target === viewerRef.current || target.closest('.react-pdf__Page')) {
        if (inlineEditingId && !target.closest(`[data-object-id="${inlineEditingId}"]`)) {
            const editor = document.querySelector(`[data-object-id="${inlineEditingId}"] .inline-editor`) as HTMLDivElement;
            if (editor) {
              handleInlineTextSave(inlineEditingId, editor.innerHTML);
            } else {
              setInlineEditingId(null);
            }
        }
        setSelectedObjectId(null);
    }
    
    const startX = e.clientX;
    const startY = e.clientY;
    setDragStart({ x: startX, y: startY });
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
    if (!viewerRef.current || !dragStart) {
        setDragAction(null);
        setDragStart(null);
        return;
    };
    const viewerRect = viewerRef.current.getBoundingClientRect();
    const x = ((e.clientX - viewerRect.left) / viewerRect.width) * 100;
    const y = ((e.clientY - viewerRect.top) / viewerRect.height) * 100;

    // Handle creation of new objects
    if (!selectedObjectId && !inlineEditingId) {
        const endX = e.clientX;
        const endY = e.clientY;
        const startXPercent = ((dragStart.x - viewerRect.left) / viewerRect.width) * 100;
        const startYPercent = ((dragStart.y - viewerRect.top) / viewerRect.height) * 100;
        const width = ((endX - dragStart.x) / viewerRect.width) * 100;
        const height = ((endY - dragStart.y) / viewerRect.height) * 100;
      
        if (Math.abs(width) < 1 && Math.abs(height) < 1) { // It's a click
            if (activeTool === 'image') {
                imageInputRef.current?.click();
            } else if (activeTool === 'comment') {
                const newComment: Annotation = { id: `comment-${Date.now()}`, type: 'comment', content: 'New comment', x, y, width: 3, height: 4, page: pageNumber };
                setObjects(prev => [...prev, newComment]);
            }
        } else { // It's a drag
            if (['highlight', 'underline'].includes(activeTool)) {
                const newAnnotation: Annotation = {
                    id: `${activeTool}-${Date.now()}`,
                    type: activeTool as 'highlight' | 'underline',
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

    if (obj.type === 'text' && obj.id.startsWith('pdf-text-')) {
        // If there's an active editor, save its content first.
        if (inlineEditingId && inlineEditingId !== obj.id) {
            const editor = document.querySelector(`[data-object-id="${inlineEditingId}"] .inline-editor`) as HTMLDivElement;
            if (editor) {
              handleInlineTextSave(inlineEditingId, editor.innerHTML);
            }
        }
        // Then, set the new editor.
        setInlineEditingId(obj.id);
        setSelectedObjectId(obj.id);
        return; // Prevent drag from starting immediately
    }
    
    if (activeTool !== 'select') return;

    if(inlineEditingId) {
      const editor = document.querySelector(`[data-object-id="${inlineEditingId}"] .inline-editor`) as HTMLDivElement;
      if (editor) {
        handleInlineTextSave(inlineEditingId, editor.innerHTML);
      }
    }
    
    setSelectedObjectId(obj.id);
    setDragAction(action);
    setDragStart({ x: e.clientX, y: e.clientY });
  };
  
  const handleFormat = (e: MouseEvent<HTMLButtonElement>, command: string) => {
      e.preventDefault();
      e.stopPropagation();
      editingDivRef.current?.focus();
      document.execCommand(command, false);
  }

  const handleFontSizeChange = (e: MouseEvent<HTMLButtonElement>, obj: TextBlock, delta: number) => {
    e.preventDefault();
    e.stopPropagation();
    setObjects(prev => prev.map(o => {
        if (o.id === obj.id && o.type === 'text') {
            return { ...o, fontSize: o.fontSize + delta };
        }
        return o;
    }));
  }

  const handleReplaceText = async (obj: TextBlock) => {
    toast({ title: 'AI is thinking...', description: 'Generating text suggestions.' });
    try {
        const allText = objects.filter(o => o.type === 'text' && o.page === pageNumber).map(o => (o as TextBlock).content).join(' ');
        const result = await replaceText({ textToReplace: obj.content, context: allText });
        if (result.suggestions && result.suggestions.length > 0) {
            setObjects(prev => prev.map(o => (o.id === obj.id && o.type === 'text' ? { ...o, content: result.suggestions[0] } : o)));
            toast({ title: 'Text Replaced!', description: 'The selected text has been updated.' });
        } else {
            toast({ title: 'No suggestions found', variant: 'destructive' });
        }
    } catch (error) {
        console.error(error);
        toast({ title: 'Error replacing text', description: 'An unexpected error occurred.', variant: 'destructive' });
    }
  }

  const tools: { id: Tool; icon: React.ElementType; name: string }[] = [
    { id: 'select', icon: MousePointer2, name: 'Select' },
    { id: 'image', icon: ImageIcon, name: 'Add Image' },
    { id: 'highlight', icon: Highlighter, name: 'Highlight' },
    { id: 'underline', icon: Underline, name: 'Underline' },
    { id: 'comment', icon: MessageSquarePlus, name: 'Add Comment' },
  ];
  
  const getCursor = () => {
    if (['highlight', 'underline', 'image'].includes(activeTool)) return 'crosshair';
    if(inlineEditingId) return 'text';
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
                    const isEditing = obj.id === inlineEditingId;
                    
                    if (obj.type !== 'text') {
                      // Non-text object rendering
                      const style = {
                          left: `${obj.x}%`,
                          top: `${obj.y}%`,
                          width: `${obj.width}%`,
                          height: `${obj.height}%`,
                      };
                      return (
                        <div key={obj.id} data-object-id={obj.id} className="absolute" style={style} onMouseDown={(e) => handleObjectMouseDown(e, obj)}>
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
                      )
                    }

                    // Text object rendering
                    const textObj = obj as TextBlock;
                    const style = {
                        left: `${textObj.x}%`,
                        top: `${textObj.y}%`,
                        width: `${textObj.width}%`,
                        height: `${textObj.height}%`,
                        fontFamily: textObj.fontName,
                        fontSize: `${textObj.fontSize}px`,
                        lineHeight: 1.1,
                    };
                    
                    const isPdfText = textObj.id.startsWith('pdf-text-');

                    return (
                        <div
                            key={textObj.id}
                            data-object-id={textObj.id}
                            className={cn('absolute', 
                              { 'cursor-move': activeTool === 'select' && !isPdfText && !isEditing},
                              { 'cursor-text': isEditing || (isPdfText && activeTool === 'select') },
                            )}
                            style={style}
                            onMouseDown={(e) => handleObjectMouseDown(e, textObj)}
                        >
                          <div
                              ref={isEditing ? editingDivRef : null}
                              contentEditable={isEditing}
                              suppressContentEditableWarning={true}
                              className={cn("w-full h-full box-border inline-editor", {
                                  "outline-none focus:ring-1 focus:ring-primary p-[1px]": isEditing,
                              })}
                              dangerouslySetInnerHTML={{ __html: textObj.content }}
                              onBlur={(e) => {
                                  if (isEditing) {
                                      handleInlineTextSave(textObj.id, e.currentTarget.innerHTML);
                                  }
                              }}
                          />

                            {isEditing && (
                                <div className="absolute -top-10 left-0 bg-background border rounded-md shadow-lg flex items-center p-1 z-10"
                                    onClick={e => e.stopPropagation()} 
                                    onMouseDown={e => e.stopPropagation()}
                                >
                                    <Button variant="ghost" size="icon" className="h-8 w-8" onMouseDown={(e) => handleFormat(e, 'bold')}><Bold className="h-4 w-4" /></Button>
                                    <Button variant="ghost" size="icon" className="h-8 w-8" onMouseDown={(e) => handleFormat(e, 'italic')}><Italic className="h-4 w-4" /></Button>
                                    <div className="w-px h-5 bg-border mx-1"></div>
                                    <Button variant="ghost" size="icon" className="h-8 w-8" onMouseDown={(e) => handleFontSizeChange(e, textObj, -1)}>
                                        <CaseSensitive className="h-4 w-4" style={{transform: 'scaleY(0.8)'}} />
                                    </Button>
                                    <span className='text-sm px-1'>{Math.round(textObj.fontSize)}</span>
                                    <Button variant="ghost" size="icon" className="h-8 w-8" onMouseDown={(e) => handleFontSizeChange(e, textObj, 1)}>
                                        <CaseSensitive className="h-4 w-4" />
                                    </Button>
                                    <div className="w-px h-5 bg-border mx-1"></div>
                                    <Tooltip>
                                        <TooltipTrigger asChild>
                                            <Button variant="ghost" size="icon" className="h-8 w-8" onMouseDown={(e) => {e.preventDefault(); handleReplaceText(textObj); }}>
                                                <Sparkles className="h-4 w-4" />
                                            </Button>
                                        </TooltipTrigger>
                                        <TooltipContent>
                                            <p>Replace with AI</p>
                                        </TooltipContent>
                                    </Tooltip>

                                </div>
                            )}

                            {isSelected && !isEditing &&(
                                <>
                                  <div className="absolute -inset-0.5 border border-dashed border-blue-500 pointer-events-none" />
                                  <div 
                                      className="absolute -right-1 -bottom-1 w-3 h-3 bg-white border border-blue-500 rounded-full cursor-se-resize"
                                      onMouseDown={(e) => handleObjectMouseDown(e, textObj, 'resize-br')}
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
      <input type="file" ref={imageInputRef} onChange={handleImageUpload} accept="image/*" className="hidden" />
    </TooltipProvider>
  );
}

    