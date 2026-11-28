export declare const API_VERSION = "v1";
export declare const API_PREFIX = "/api/v1";
export declare const CHATBOT_MODELS: readonly ["gpt-4o", "gpt-4o-mini", "gpt-4-turbo"];
export type ChatbotModel = (typeof CHATBOT_MODELS)[number];
export declare const DEFAULT_MODEL: ChatbotModel;
export declare const QUEUE_NAMES: {
    readonly CHAT: "chat-queue";
    readonly TRAIN: "train-queue";
};
export declare const SSE_EVENTS: {
    readonly MESSAGE: "message";
    readonly DONE: "done";
    readonly ERROR: "error";
};
export declare const HTTP_STATUS: {
    readonly OK: 200;
    readonly CREATED: 201;
    readonly NO_CONTENT: 204;
    readonly BAD_REQUEST: 400;
    readonly UNAUTHORIZED: 401;
    readonly FORBIDDEN: 403;
    readonly NOT_FOUND: 404;
    readonly INTERNAL_SERVER_ERROR: 500;
};
