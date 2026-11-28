import { z } from 'zod'

export const SendMessageSchema = z.object({
  chatbotId: z.string().uuid(),
  sessionId: z.string().uuid().optional(),
  content: z.string().min(1).max(4000),
  visitorId: z.string().optional(),
})

export type SendMessageInput = z.infer<typeof SendMessageSchema>
