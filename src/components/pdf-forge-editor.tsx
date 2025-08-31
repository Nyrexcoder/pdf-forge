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
}

interface TextBlock extends Block {
  type: 'text';
  content: string;
}

interface ImageBlock extends Block {
  type: 'image';
  src: string;
}

interface Annotation extends Block {
  type: 'highlight' | 'underline' | 'comment';
  content?: string; // for comments
}

type EditorObject = TextBlock | ImageBlock;

const initialTextBlocks: TextBlock[] = [
  { id: 'text-1', x: 10, y: 10, width: 80, height: 15, type: 'text', content: 'This is a sample document title. You can edit this text.' },
  { id: 'text-2', x: 10, y: 30, width: 80, height: 20, type: 'text', content: 'This is a paragraph. Click here to open the text editor and see AI-powered suggestions for line breaks to improve layout.' },
];

const initialImageBlocks: ImageBlock[] = [
  { id: 'image-1', x: 10, y: 55, width: 40, height: 30, type: 'image', src: 'https://picsum.photos/400/300' },
];

export function PdfForgeEditor() {
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [activeTool, setActiveTool] = useState<Tool>('select');
  const [textBlocks, setTextBlocks] = useState<TextBlock[]>(initialTextBlocks);
  const [imageBlocks, setImageBlocks] = useState<ImageBlock[]>(initialImageBlocks);
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [isTextEditorOpen, setIsTextEditorOpen] = useState(false);
  const [editingText, setEditingText] = useState<TextBlock | null>(null);
  const [numPages, setNumPages] = useState<number>();
  const [pageNumber, setPageNumber] = useState<number>(1);

  const imageInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setPdfFile(file);
    }
  };
  
  const handleImageReplace = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && editingImageId) {
        const reader = new FileReader();
        reader.onloadend = () => {
            setImageBlocks(prev => prev.map(img => img.id === editingImageId ? {...img, src: reader.result as string} : img));
        };
        reader.readAsDataURL(file);
        setEditingImageId(null);
    }
  };

  const [editingImageId, setEditingImageId] = useState<string | null>(null);

  const openImagePicker = (imageId: string) => {
    setEditingImageId(imageId);
    imageInputRef.current?.click();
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
  
  const handleTextClick = (block: TextBlock) => {
    if (activeTool === 'text' || activeTool === 'select') {
      setEditingText(block);
      setIsTextEditorOpen(true);
    }
  };
  
  const handleTextSave = (updatedBlock: TextBlock) => {
    setTextBlocks(prev => prev.map(b => b.id === updatedBlock.id ? updatedBlock : b));
  };
  
  const handleViewerClick = (e: MouseEvent<HTMLDivElement>) => {
    if (activeTool !== 'comment') return;
    
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;

    const newComment: Annotation = {
      id: `comment-${Date.now()}`,
      x,
      y,
      width: 3,
      height: 4,
      type: 'comment',
      content: 'New comment'
    };
    setAnnotations(prev => [...prev, newComment]);
  };

  const tools: { id: Tool; icon: React.ElementType; name: string }[] = [
    { id: 'select', icon: MousePointer2, name: 'Select' },
    { id: 'text', icon: Type, name: 'Edit Text' },
    { id: 'image', icon: ImageIcon, name: 'Replace Image' },
    { id: 'highlight', icon: Highlighter, name: 'Highlight' },
    { id: 'underline', icon: Underline, name: 'Underline' },
    { id: 'comment', icon: MessageSquarePlus, name: 'Add Comment' },
  ];
  
    const onDocumentLoadSuccess = ({ numPages }: { numPages: number }): void => {
    setNumPages(numPages);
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
                className="relative h-[1131px] w-[800px] bg-white shadow-lg"
                onClick={handleViewerClick}
                >
                <Document file={pdfFile} onLoadSuccess={onDocumentLoadSuccess}>
                    <Page pageNumber={pageNumber} width={800} />
                </Document>
                
                {textBlocks.map(block => (
                  <div
                    key={block.id}
                    className={cn("absolute cursor-pointer border-2 border-transparent hover:border-blue-400 hover:border-dashed", {'cursor-text': activeTool === 'text'})}
                    style={{ left: `${block.x}%`, top: `${block.y}%`, width: `${block.width}%`, height: `${block.height}%` }}
                    onClick={() => handleTextClick(block)}
                  />
                ))}

                {imageBlocks.map(block => (
                  <div
                    key={block.id}
                    className={cn("absolute cursor-pointer border-2 border-transparent hover:border-green-400 hover:border-dashed", {'cursor-pointer': activeTool === 'image'})}
                    style={{ left: `${block.x}%`, top: `${block.y}%`, width: `${block.width}%`, height: `${block.height}%` }}
                    onClick={() => activeTool === 'image' && openImagePicker(block.id)}
                  >
                     <Image src={block.src} alt="PDF Image" layout="fill" objectFit="cover" data-ai-hint="placeholder graphic" />
                  </div>
                ))}
                
                {annotations.map(anno => (
                  <div key={anno.id} style={{ left: `${anno.x}%`, top: `${anno.y}%` }} className="absolute">
                    {anno.type === 'comment' && <MessageSquarePlus className="h-5 w-5 text-yellow-500 fill-yellow-300" />}
                  </div>
                ))}
              </div>
            </div>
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
      <input type="file" ref={imageInputRef} onChange={handleImageReplace} accept="image/*" className="hidden" />
    </TooltipProvider>
  );
}
