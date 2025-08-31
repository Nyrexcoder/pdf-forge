'use server';
/**
 * @fileOverview An AI flow to parse natural language PDF editing instructions.
 *
 * - parsePdfInstructions - A function that converts a text prompt into a structured list of edit operations.
 * - ParsePdfInstructionsInput - The input type for the parsePdfInstructions function.
 * - ParsePdfInstructionsOutput - The return type for the parsePdfInstructions function.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';

const ParsePdfInstructionsInputSchema = z.object({
  prompt: z.string().describe('The natural language instructions for editing the PDF.'),
});
export type ParsePdfInstructionsInput = z.infer<typeof ParsePdfInstructionsInputSchema>;

const PositionSchema = z.object({
  x: z.number().describe('The x-coordinate.'),
  y: z.number().describe('The y-coordinate.'),
});

const SizeSchema = z.object({
  width: z.number().describe('The width of the element.'),
  height: z.number().describe('The height of the element.'),
});

const EditOperationSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('replaceText'),
    page: z.number().describe('The page number to apply the edit to.'),
    targetText: z.string().describe('The text to be replaced.'),
    newContent: z.string().describe('The new text content.'),
    position: PositionSchema.optional().describe('Approximate position for visual aid.'),
  }),
  z.object({
    type: z.literal('addImage'),
    page: z.number().describe('The page number to add the image to.'),
    imageUrl: z.string().url().describe('The URL of the image to add.'),
    position: PositionSchema.describe('The position to place the image.'),
    size: SizeSchema.describe('The desired size of the image.'),
  }),
  z.object({
    type: z.literal('addShape'),
    page: z.number().describe('The page number to add the shape to.'),
    shape: z.enum(['rectangle', 'ellipse']).describe('The type of shape to add.'),
    position: PositionSchema.describe('The position to place the shape.'),
    size: SizeSchema.describe('The size of the shape.'),
    color: z.string().optional().describe('The fill or border color of the shape (e.g., "red", "#FF0000").'),
    borderOnly: z.boolean().optional().describe('Whether to draw only the border of the shape.'),
  }),
  z.object({
    type: z.literal('whiteout'),
    page: z.number().describe('The page number to apply the whiteout to.'),
    position: PositionSchema.describe('The top-left corner of the area to whiteout.'),
    size: SizeSchema.describe('The size of the area to whiteout.'),
  }),
  z.object({
    type: z.literal('addLink'),
    page: z.number().describe('The page number to add the link to.'),
    targetText: z.string().describe('The text to turn into a hyperlink.'),
    url: z.string().url().describe('The target URL.'),
    position: PositionSchema.optional().describe('Approximate position for visual aid.'),
  }),
  z.object({
    type: z.literal('highlight'),
    page: z.number().describe('The page number to apply the highlight to.'),
    targetText: z.string().describe('The text to highlight.'),
    position: PositionSchema.optional().describe('Approximate position for visual aid.'),
    size: SizeSchema.optional().describe('Approximate size for visual aid.'),
  }),
  z.object({
    type: z.literal('addFormField'),
    page: z.number().describe('The page number to add the form field to.'),
    fieldType: z.enum(['text', 'checkbox', 'dropdown', 'signature']).describe('The type of form field.'),
    position: PositionSchema.describe('The position to place the form field.'),
    label: z.string().describe('The label for the form field.'),
    name: z.string().optional().describe('The name of the form field.'),
  }),
   z.object({
    type: z.literal('addSignature'),
    page: z.number().describe('The page number to add the signature to.'),
    position: PositionSchema.describe('The position to place the signature.'),
    signatureStyle: z.enum(['typed', 'drawn']).describe('The style of the signature.'),
    signatureText: z.string().optional().describe('The text for a typed signature.'),
  }),
  z.object({
    type: z.literal('findAndReplace'),
    find: z.string().describe('The text to find throughout the document.'),
    replace: z.string().describe('The text to replace it with.'),
    caseSensitive: z.boolean().optional().describe('Whether the search is case-sensitive.'),
    page: z.literal('global').describe('This operation applies to all pages.'),
  }),
]);
export type EditOperation = z.infer<typeof EditOperationSchema>;


const ParsePdfInstructionsOutputSchema = z.object({
  operations: z.array(EditOperationSchema).describe('A list of structured editing operations.'),
});
export type ParsePdfInstructionsOutput = z.infer<typeof ParsePdfInstructionsOutputSchema>;

export async function parsePdfInstructions(input: ParsePdfInstructionsInput): Promise<ParsePdfInstructionsOutput> {
  return parsePdfInstructionsFlow(input);
}

const prompt = ai.definePrompt({
  name: 'parsePdfInstructionsPrompt',
  input: { schema: ParsePdfInstructionsInputSchema },
  output: { schema: ParsePdfInstructionsOutputSchema },
  prompt: `You are an expert assistant for a PDF editing application. Your task is to parse a user's natural language request and convert it into a structured list of JSON objects representing editing operations.

  User Prompt:
  "{{prompt}}"

  Please analyze the prompt and generate a JSON array of operations. Adhere to the following guidelines:
  - For positional arguments like 'addImage' or 'addShape', use the exact coordinates and sizes provided.
  - For text-based operations like 'replaceText' or 'highlight', if coordinates are not provided, you can omit the 'position' and 'size' fields. The application will use these as visual aids if present.
  - For 'findAndReplace' operations, the page is always "global".
  - For 'addSignature', if the style is 'typed', populate the 'signatureText' field from the prompt.
  - Interpret common phrases. "cover the signature area" means 'whiteout'.
  - Be precise. If a user says "replace 'Client Name' with 'Ruby Singh'", the 'targetText' should be "Client Name" and 'newContent' should be "Ruby Singh".
  - If an image is mentioned, assume a placeholder URL unless a real one is provided. Use "https://picsum.photos/200/100".
`,
});

const parsePdfInstructionsFlow = ai.defineFlow(
  {
    name: 'parsePdfInstructionsFlow',
    inputSchema: ParsePdfInstructionsInputSchema,
    outputSchema: ParsePdfInstructionsOutputSchema,
  },
  async (input) => {
    const { output } = await prompt(input);
    return output!;
  }
);
