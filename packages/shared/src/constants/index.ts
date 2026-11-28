export const API_VERSION = 'v1'
export const API_PREFIX = `/api/${API_VERSION}`

export const CHATBOT_MODELS = ['gpt-4o', 'gpt-4o-mini', 'gpt-4-turbo'] as const
export type ChatbotModel = (typeof CHATBOT_MODELS)[number]

export const DEFAULT_MODEL: ChatbotModel = 'gpt-4o-mini'

export const QUEUE_NAMES = {
  CHAT: 'chat-queue',
  TRAIN: 'train-queue',
} as const

export const SSE_EVENTS = {
  MESSAGE: 'message',
  DONE: 'done',
  ERROR: 'error',
} as const

export const HTTP_STATUS = {
  OK: 200,
  CREATED: 201,
  NO_CONTENT: 204,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  INTERNAL_SERVER_ERROR: 500,
} as const
