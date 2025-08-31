'use client';

import { useState, useEffect, useMemo } from 'react';
import { suggestSoftReturns } from '@/ai/flows/suggest-soft-returns';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Skeleton } from './ui/skeleton';

interface TextBlock {
  id: string;
  type: 'text';
  content: string;
}

interface TextEditDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  textBlock: TextBlock;
  onSave: (updatedBlock: TextBlock) => void;
}

export function TextEditDialog({ isOpen, onOpenChange, textBlock, onSave }: TextEditDialogProps) {
  const [editedText, setEditedText] = useState(textBlock.content);
  const [suggestedText, setSuggestedText] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setEditedText(textBlock.content);
      setSuggestedText('');
    }
  }, [isOpen, textBlock.content]);
  
  const debouncedSuggest = useMemo(() => {
    let timer: NodeJS.Timeout;
    return (text: string) => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        if (text.trim().length === 0) {
          setSuggestedText('');
          return;
        }
        setIsLoading(true);
        try {
          const result = await suggestSoftReturns({
            text,
            maxWidth: 500, // Mock value
            fontName: 'Inter', // Mock value
            fontSize: 16, // Mock value
          });

          if (result && result.suggestions) {
            let newText = '';
            let lastIndex = 0;
            const sortedSuggestions = [...result.suggestions].sort((a, b) => a - b);
            
            for (const index of sortedSuggestions) {
              newText += text.substring(lastIndex, index) + '\n';
              lastIndex = index;
            }
            newText += text.substring(lastIndex);
            setSuggestedText(newText);
          }
        } catch (error) {
          console.error('Error getting suggestions:', error);
          setSuggestedText('Could not retrieve suggestions.');
        } finally {
          setIsLoading(false);
        }
      }, 1000);
    };
  }, []);

  useEffect(() => {
    if (isOpen) {
      debouncedSuggest(editedText);
    }
  }, [editedText, isOpen, debouncedSuggest]);

  const handleSave = () => {
    onSave({ ...textBlock, content: editedText });
    onOpenChange(false);
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-4xl grid-cols-1 md:grid-cols-2">
        <div>
          <DialogHeader>
            <DialogTitle>Edit Text</DialogTitle>
            <DialogDescription>
              Modify the text below. Changes will be reflected in the document.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <Textarea
              value={editedText}
              onChange={(e) => setEditedText(e.target.value)}
              className="h-80 resize-none"
              placeholder="Enter your text..."
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" onClick={handleSave}>Save Changes</Button>
          </DialogFooter>
        </div>
        <div className="mt-8 md:mt-0">
          <Card className="h-full">
            <CardHeader>
              <CardTitle>AI Layout Suggestion</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground mb-4">
                Here's how AI suggests formatting your text for better readability and layout.
              </p>
              <div className="h-80 w-full rounded-md border bg-muted/50 p-4">
                {isLoading ? (
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-3/4" />
                  </div>
                ) : (
                  <pre className="whitespace-pre-wrap text-sm font-sans">{suggestedText || 'Type to see suggestions...'}</pre>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </DialogContent>
    </Dialog>
  );
}
