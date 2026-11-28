import { z } from 'zod';
export declare const WidgetConfigSchema: z.ZodObject<{
    primaryColor: z.ZodDefault<z.ZodString>;
    position: z.ZodDefault<z.ZodEnum<["bottom-right", "bottom-left"]>>;
    welcomeMessage: z.ZodDefault<z.ZodString>;
    placeholder: z.ZodDefault<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    primaryColor: string;
    position: "bottom-right" | "bottom-left";
    welcomeMessage: string;
    placeholder: string;
}, {
    primaryColor?: string | undefined;
    position?: "bottom-right" | "bottom-left" | undefined;
    welcomeMessage?: string | undefined;
    placeholder?: string | undefined;
}>;
export declare const CreateChatbotSchema: z.ZodObject<{
    name: z.ZodString;
    description: z.ZodOptional<z.ZodString>;
    systemPrompt: z.ZodString;
    model: z.ZodDefault<z.ZodString>;
    widgetConfig: z.ZodOptional<z.ZodObject<{
        primaryColor: z.ZodDefault<z.ZodString>;
        position: z.ZodDefault<z.ZodEnum<["bottom-right", "bottom-left"]>>;
        welcomeMessage: z.ZodDefault<z.ZodString>;
        placeholder: z.ZodDefault<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        primaryColor: string;
        position: "bottom-right" | "bottom-left";
        welcomeMessage: string;
        placeholder: string;
    }, {
        primaryColor?: string | undefined;
        position?: "bottom-right" | "bottom-left" | undefined;
        welcomeMessage?: string | undefined;
        placeholder?: string | undefined;
    }>>;
}, "strip", z.ZodTypeAny, {
    name: string;
    systemPrompt: string;
    model: string;
    description?: string | undefined;
    widgetConfig?: {
        primaryColor: string;
        position: "bottom-right" | "bottom-left";
        welcomeMessage: string;
        placeholder: string;
    } | undefined;
}, {
    name: string;
    systemPrompt: string;
    description?: string | undefined;
    model?: string | undefined;
    widgetConfig?: {
        primaryColor?: string | undefined;
        position?: "bottom-right" | "bottom-left" | undefined;
        welcomeMessage?: string | undefined;
        placeholder?: string | undefined;
    } | undefined;
}>;
export declare const UpdateChatbotSchema: z.ZodObject<{
    name: z.ZodOptional<z.ZodString>;
    description: z.ZodOptional<z.ZodOptional<z.ZodString>>;
    systemPrompt: z.ZodOptional<z.ZodString>;
    model: z.ZodOptional<z.ZodDefault<z.ZodString>>;
    widgetConfig: z.ZodOptional<z.ZodOptional<z.ZodObject<{
        primaryColor: z.ZodDefault<z.ZodString>;
        position: z.ZodDefault<z.ZodEnum<["bottom-right", "bottom-left"]>>;
        welcomeMessage: z.ZodDefault<z.ZodString>;
        placeholder: z.ZodDefault<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        primaryColor: string;
        position: "bottom-right" | "bottom-left";
        welcomeMessage: string;
        placeholder: string;
    }, {
        primaryColor?: string | undefined;
        position?: "bottom-right" | "bottom-left" | undefined;
        welcomeMessage?: string | undefined;
        placeholder?: string | undefined;
    }>>>;
}, "strip", z.ZodTypeAny, {
    name?: string | undefined;
    description?: string | undefined;
    systemPrompt?: string | undefined;
    model?: string | undefined;
    widgetConfig?: {
        primaryColor: string;
        position: "bottom-right" | "bottom-left";
        welcomeMessage: string;
        placeholder: string;
    } | undefined;
}, {
    name?: string | undefined;
    description?: string | undefined;
    systemPrompt?: string | undefined;
    model?: string | undefined;
    widgetConfig?: {
        primaryColor?: string | undefined;
        position?: "bottom-right" | "bottom-left" | undefined;
        welcomeMessage?: string | undefined;
        placeholder?: string | undefined;
    } | undefined;
}>;
export type CreateChatbotInput = z.infer<typeof CreateChatbotSchema>;
export type UpdateChatbotInput = z.infer<typeof UpdateChatbotSchema>;
