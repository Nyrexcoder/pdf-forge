'use server';

/**
 * @fileOverview AI flow to suggest soft returns for maintaining PDF layout consistency during text editing.
 *
 * - suggestSoftReturns - A function that suggests soft returns for the text.
 * - SuggestSoftReturnsInput - The input type for the suggestSoftReturns function.
 * - SuggestSoftReturnsOutput - The return type for the suggestSoftReturns function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const SuggestSoftReturnsInputSchema = z.object({
  text: z.string().describe('The text to analyze for soft return suggestions.'),
  maxWidth: z.number().describe('The maximum width of the text area in pixels.'),
  fontName: z.string().describe('The name of the font being used.'),
  fontSize: z.number().describe('The size of the font in points.'),
});
export type SuggestSoftReturnsInput = z.infer<typeof SuggestSoftReturnsInputSchema>;

const SuggestSoftReturnsOutputSchema = z.object({
  suggestions: z
    .array(z.number())
    .describe('An array of character indices where soft returns should be added.'),
});
export type SuggestSoftReturnsOutput = z.infer<typeof SuggestSoftReturnsOutputSchema>;

export async function suggestSoftReturns(input: SuggestSoftReturnsInput): Promise<SuggestSoftReturnsOutput> {
  return suggestSoftReturnsFlow(input);
}

const prompt = ai.definePrompt({
  name: 'suggestSoftReturnsPrompt',
  input: {schema: SuggestSoftReturnsInputSchema},
  output: {schema: SuggestSoftReturnsOutputSchema},
  prompt: `You are an AI assistant that helps suggest soft returns in a text to maintain layout consistency.

  Given the following text, maximum width, font name, and font size, suggest the character indices where soft returns should be added to ensure the text fits within the specified width without altering existing fonts or styles.

  Text: {{{text}}}
  Maximum Width: {{{maxWidth}}} pixels
  Font Name: {{{fontName}}}
  Font Size: {{{fontSize}}} points

  Provide the suggestions as an array of character indices.
  {
    "suggestions": [index1, index2, ...]
  }`,
});

const suggestSoftReturnsFlow = ai.defineFlow(
  {
    name: 'suggestSoftReturnsFlow',
    inputSchema: SuggestSoftReturnsInputSchema,
    outputSchema: SuggestSoftReturnsOutputSchema,
  },
  async input => {
    const {output} = await prompt(input);
    return output!;
  }
);
