export type ChatbotStatus = 'active' | 'inactive' | 'training';
export interface Chatbot {
    id: string;
    userId: string;
    name: string;
    description: string | null;
    systemPrompt: string;
    model: string;
    status: ChatbotStatus;
    widgetConfig: WidgetConfig;
    createdAt: Date;
    updatedAt: Date;
}
export interface WidgetConfig {
    primaryColor: string;
    position: 'bottom-right' | 'bottom-left';
    welcomeMessage: string;
    placeholder: string;
}
