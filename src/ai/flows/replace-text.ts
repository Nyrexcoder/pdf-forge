'use server';

/**
 * @fileOverview AI flow to suggest text replacements.
 *
 * - replaceText - A function that suggests replacements for a given text.
 * - ReplaceTextInput - The input type for the replaceText function.
 * - ReplaceTextOutput - The return type for the replaceText function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const ReplaceTextInputSchema = z.object({
  textToReplace: z.string().describe('The text to be replaced.'),
  context: z.string().describe('The surrounding text to provide context for the replacement.'),
});
export type ReplaceTextInput = z.infer<typeof ReplaceTextInputSchema>;

const ReplaceTextOutputSchema = z.object({
  suggestions: z.array(z.string()).describe('An array of suggested text replacements.'),
});
export type ReplaceTextOutput = z.infer<typeof ReplaceTextOutputSchema>;

export async function replaceText(input: ReplaceTextInput): Promise<ReplaceTextOutput> {
  return replaceTextFlow(input);
}

const prompt = ai.definePrompt({
  name: 'replaceTextPrompt',
  input: {schema: ReplaceTextInputSchema},
  output: {schema: ReplaceTextOutputSchema},
  prompt: `You are an expert copy editor. Your task is to suggest replacements for a piece of text, given the surrounding context.

  Provide a few diverse and high-quality suggestions for replacing the following text: "{{textToReplace}}"

  Here is the surrounding context to help you understand the meaning and tone:
  "{{context}}"

  Return your suggestions as a JSON object with a "suggestions" array.
  `,
});

const replaceTextFlow = ai.defineFlow(
  {
    name: 'replaceTextFlow',
    inputSchema: ReplaceTextInputSchema,
    outputSchema: ReplaceTextOutputSchema,
  },
  async input => {
    const {output} = await prompt(input);
    return output!;
  }
);
