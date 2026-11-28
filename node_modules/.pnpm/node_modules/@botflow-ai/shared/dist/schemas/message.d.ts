import { z } from 'zod';
export declare const SendMessageSchema: z.ZodObject<{
    chatbotId: z.ZodString;
    sessionId: z.ZodOptional<z.ZodString>;
    content: z.ZodString;
    visitorId: z.ZodOptional<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    chatbotId: string;
    content: string;
    sessionId?: string | undefined;
    visitorId?: string | undefined;
}, {
    chatbotId: string;
    content: string;
    sessionId?: string | undefined;
    visitorId?: string | undefined;
}>;
export type SendMessageInput = z.infer<typeof SendMessageSchema>;
