<template>
  <div class="botflow-widget">
    <!-- Chat widget UI renders here inside Shadow DOM -->
    <div class="chat-bubble" @click="toggleChat">💬</div>
    <div v-if="isOpen" class="chat-window">
      <div class="chat-header">
        <span>Chat with us</span>
        <button @click="toggleChat">✕</button>
      </div>
      <div class="chat-messages" ref="messagesRef">
        <div
          v-for="msg in messages"
          :key="msg.id"
          :class="['message', msg.role]"
        >
          {{ msg.content }}
        </div>
      </div>
      <div class="chat-input">
        <input
          v-model="input"
          placeholder="Type a message..."
          @keyup.enter="sendMessage"
        />
        <button @click="sendMessage">Send</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'

const props = defineProps<{ chatbotId: string }>()

const isOpen = ref(false)
const input = ref('')
const messages = ref<{ id: number; role: 'user' | 'bot'; content: string }[]>([])
let msgId = 0

function toggleChat() {
  isOpen.value = !isOpen.value
}

async function sendMessage() {
  if (!input.value.trim()) return
  messages.value.push({ id: ++msgId, role: 'user', content: input.value })
  const userMsg = input.value
  input.value = ''

  // SSE streaming call
  const es = new EventSource(`/api/chat/stream?chatbotId=${props.chatbotId}&message=${encodeURIComponent(userMsg)}`)
  const botMsg = { id: ++msgId, role: 'bot' as const, content: '' }
  messages.value.push(botMsg)

  es.onmessage = (e) => {
    botMsg.content += e.data
  }
  es.onerror = () => es.close()
}
</script>

<style scoped>
.botflow-widget { position: fixed; bottom: 24px; right: 24px; z-index: 9999; font-family: sans-serif; }
.chat-bubble { width: 56px; height: 56px; background: #4f46e5; border-radius: 50%; display: flex; align-items: center; justify-content: center; cursor: pointer; font-size: 24px; box-shadow: 0 4px 12px rgba(0,0,0,.2); }
.chat-window { width: 360px; height: 500px; background: #fff; border-radius: 16px; box-shadow: 0 8px 32px rgba(0,0,0,.2); display: flex; flex-direction: column; margin-bottom: 12px; }
.chat-header { padding: 12px 16px; background: #4f46e5; color: #fff; border-radius: 16px 16px 0 0; display: flex; justify-content: space-between; align-items: center; }
.chat-header button { background: transparent; border: none; color: #fff; cursor: pointer; font-size: 16px; }
.chat-messages { flex: 1; overflow-y: auto; padding: 12px; display: flex; flex-direction: column; gap: 8px; }
.message { max-width: 80%; padding: 8px 12px; border-radius: 12px; }
.message.user { background: #4f46e5; color: #fff; align-self: flex-end; }
.message.bot { background: #f3f4f6; color: #111; align-self: flex-start; }
.chat-input { padding: 12px; display: flex; gap: 8px; border-top: 1px solid #e5e7eb; }
.chat-input input { flex: 1; padding: 8px 12px; border: 1px solid #e5e7eb; border-radius: 8px; outline: none; }
.chat-input button { padding: 8px 16px; background: #4f46e5; color: #fff; border: none; border-radius: 8px; cursor: pointer; }
</style>
