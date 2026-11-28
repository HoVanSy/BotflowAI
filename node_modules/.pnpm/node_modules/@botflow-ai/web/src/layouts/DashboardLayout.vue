<template>
  <div class="dashboard-layout">
    <header>
      <router-link to="/dashboard">BotFlow AI</router-link>
    </header>
    <main>
      <router-view />
    </main>
  </div>
</template>

<style scoped>
.dashboard-layout { min-height: 100vh; }
.dashboard-layout header { padding: 1rem 1.5rem; border-bottom: 1px solid #e5e7eb; }
.dashboard-layout main { padding: 1.5rem; }
</style>
