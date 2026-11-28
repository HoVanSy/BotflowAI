import { z } from 'zod'

export const WidgetConfigSchema = z.object({
  primaryColor: z.string().default('#4f46e5'),
  position: z.enum(['bottom-right', 'bottom-left']).default('bottom-right'),
  welcomeMessage: z.string().default('Hi! How can I help you?'),
  placeholder: z.string().default('Type a message...'),
})

export const CreateChatbotSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
  systemPrompt: z.string().min(1),
  model: z.string().default('gpt-4o-mini'),
  widgetConfig: WidgetConfigSchema.optional(),
})

export const UpdateChatbotSchema = CreateChatbotSchema.partial()

export type CreateChatbotInput = z.infer<typeof CreateChatbotSchema>
export type UpdateChatbotInput = z.infer<typeof UpdateChatbotSchema>
