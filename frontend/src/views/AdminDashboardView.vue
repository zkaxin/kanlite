<template>
  <div class="admin-page">
    <PublicNav />

    <main class="admin-shell">
      <section class="admin-hero">
        <div>
          <span class="eyebrow">Admin Dashboard</span>
          <h1>管理员 Dashboard</h1>
          <p>轻量查看 KanLite 平台用户、注册趋势、会话状态和用户库文件概况。该页面只展示账号与存储元信息，不读取用户项目、任务、评论等业务内容。</p>
        </div>
        <button class="refresh-btn" :disabled="loading" @click="loadDashboard">
          <i class="bi bi-arrow-clockwise"></i>
          刷新
        </button>
      </section>

      <section v-if="loading" class="state-panel">
        <i class="bi bi-hourglass-split"></i>
        <p>正在加载管理员统计...</p>
      </section>

      <section v-else-if="errorMessage" class="state-panel error">
        <i class="bi bi-shield-exclamation"></i>
        <h2>无法访问管理员 Dashboard</h2>
        <p>{{ errorMessage }}</p>
        <small>需要在后端环境变量中配置 <code>ADMIN_EMAILS</code>，并使用白名单邮箱登录。</small>
      </section>

      <template v-else-if="dashboard">
        <section class="metric-grid">
          <article class="metric-card">
            <span>总用户数</span>
            <strong>{{ dashboard.summary.total_users }}</strong>
            <p>今日 +{{ dashboard.summary.new_today }} · 7 日 +{{ dashboard.summary.new_7_days }} · 30 日 +{{ dashboard.summary.new_30_days }}</p>
          </article>
          <article class="metric-card">
            <span>今日访问</span>
            <strong>{{ visitSummary.today.pv }} / {{ visitSummary.today.uv }}</strong>
            <p>PV / UV</p>
          </article>
          <article class="metric-card">
            <span>近 7 日访问</span>
            <strong>{{ visitSummary.last_7_days.pv }} / {{ visitSummary.last_7_days.uv }}</strong>
            <p>PV / UV</p>
          </article>
          <article class="metric-card">
            <span>近 30 日访问</span>
            <strong>{{ visitSummary.last_30_days.pv }} / {{ visitSummary.last_30_days.uv }}</strong>
            <p>PV / UV</p>
          </article>
          <article class="metric-card">
            <span>登录方式</span>
            <strong>{{ dashboard.summary.email_users }} / {{ dashboard.summary.google_users }}</strong>
            <p>邮箱用户 / Google 用户</p>
          </article>
          <article class="metric-card">
            <span>邮箱验证</span>
            <strong>{{ verifiedRate }}%</strong>
            <p>已验证 {{ dashboard.summary.verified_users }} · 未验证 {{ dashboard.summary.unverified_users }}</p>
          </article>
          <article class="metric-card">
            <span>用户库概况</span>
            <strong>{{ dashboard.summary.user_db_files }}</strong>
            <p>总计 {{ dashboard.summary.user_db_total_size }} · 平均 {{ dashboard.storage.average_label }}</p>
          </article>
        </section>

        <section class="dashboard-grid">
          <article class="panel trend-panel">
            <header>
              <div>
                <span>近 14 天</span>
                <h2>访问趋势</h2>
              </div>
              <p>PV / UV</p>
            </header>
            <div class="trend-chart">
              <div v-for="day in visitTrend" :key="day.date" class="trend-bar">
                <div class="bar-track visit">
                  <span :style="{ height: visitHeight(day.pv) }"></span>
                </div>
                <small>{{ shortDate(day.date) }}</small>
                <strong>{{ day.pv }}/{{ day.uv }}</strong>
              </div>
            </div>
          </article>

          <article class="panel trend-panel">
            <header>
              <div>
                <span>近 14 天</span>
                <h2>注册趋势</h2>
              </div>
            </header>
            <div class="trend-chart">
              <div v-for="day in dashboard.registration_trend" :key="day.date" class="trend-bar">
                <div class="bar-track">
                  <span :style="{ height: trendHeight(day.count) }"></span>
                </div>
                <small>{{ shortDate(day.date) }}</small>
                <strong>{{ day.count }}</strong>
              </div>
            </div>
          </article>

          <article class="panel">
            <header>
              <div>
                <span>账号结构</span>
                <h2>登录方式与会话</h2>
              </div>
            </header>
            <div class="stack-row">
              <span class="email" :style="{ width: providerWidth('email') }"></span>
              <span class="google" :style="{ width: providerWidth('google') }"></span>
            </div>
            <div class="legend">
              <span><i class="dot email"></i> 邮箱 {{ dashboard.summary.email_users }}</span>
              <span><i class="dot google"></i> Google {{ dashboard.summary.google_users }}</span>
            </div>
            <div class="mini-stats">
              <div>
                <span>Refresh Token</span>
                <strong>{{ dashboard.refresh_tokens.active }}</strong>
                <small>有效 / 总 {{ dashboard.refresh_tokens.total }}</small>
              </div>
              <div>
                <span>验证码</span>
                <strong>{{ dashboard.verify_codes.active }}</strong>
                <small>有效 / 总 {{ dashboard.verify_codes.total }}</small>
              </div>
            </div>
          </article>
        </section>

        <section class="panel users-panel">
          <header>
            <div>
              <span>最近注册</span>
              <h2>最近用户</h2>
            </div>
            <p>邮箱已脱敏，仅展示平台管理所需元信息。</p>
          </header>
          <div class="user-table">
            <div class="table-head">
              <span>用户</span>
              <span>登录方式</span>
              <span>验证</span>
              <span>用户库</span>
              <span>注册时间</span>
            </div>
            <div v-for="user in dashboard.recent_users" :key="user.id" class="table-row">
              <span>
                <strong>{{ user.display_name || '未命名用户' }}</strong>
                <small>{{ user.email }}</small>
              </span>
              <span>{{ providerLabel(user.provider) }}</span>
              <span :class="user.email_verified ? 'ok' : 'warn'">{{ user.email_verified ? '已验证' : '未验证' }}</span>
              <span>{{ user.db_exists ? user.db_size_label : '未创建' }}</span>
              <span>{{ formatDateTime(user.created_at) }}</span>
            </div>
          </div>
        </section>
      </template>
    </main>

    <PublicFooter />
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { adminApi } from '../api'
import PublicFooter from '../components/PublicFooter.vue'
import PublicNav from '../components/PublicNav.vue'

const dashboard = ref(null)
const loading = ref(true)
const errorMessage = ref('')

const maxTrendCount = computed(() => {
  const values = dashboard.value?.registration_trend?.map(day => day.count) || [0]
  return Math.max(1, ...values)
})

const maxVisitPv = computed(() => {
  const values = visitTrend.value.map(day => day.pv) || [0]
  return Math.max(1, ...values)
})

const emptyVisits = {
  today: { pv: 0, uv: 0 },
  last_7_days: { pv: 0, uv: 0 },
  last_30_days: { pv: 0, uv: 0 }
}

const visitSummary = computed(() => ({
  today: dashboard.value?.visits?.today || emptyVisits.today,
  last_7_days: dashboard.value?.visits?.last_7_days || emptyVisits.last_7_days,
  last_30_days: dashboard.value?.visits?.last_30_days || emptyVisits.last_30_days
}))

const visitTrend = computed(() => dashboard.value?.visit_trend || [])

const verifiedRate = computed(() => {
  const total = dashboard.value?.summary.total_users || 0
  if (!total) return 0
  return Math.round((dashboard.value.summary.verified_users / total) * 100)
})

const loadDashboard = async () => {
  loading.value = true
  errorMessage.value = ''
  try {
    const { data } = await adminApi.getDashboard()
    dashboard.value = data.data
  } catch (err) {
    dashboard.value = null
    errorMessage.value = err.response?.data?.message || '加载管理员统计失败'
  } finally {
    loading.value = false
  }
}

const trendHeight = (count) => {
  return `${Math.max(8, Math.round((count / maxTrendCount.value) * 100))}%`
}

const visitHeight = (count) => {
  return `${Math.max(8, Math.round((count / maxVisitPv.value) * 100))}%`
}

const providerWidth = (provider) => {
  const total = dashboard.value?.summary.total_users || 0
  if (!total) return '0%'
  const count = provider === 'google'
    ? dashboard.value.summary.google_users
    : dashboard.value.summary.email_users
  return `${Math.max(count ? 8 : 0, Math.round((count / total) * 100))}%`
}

const providerLabel = (provider) => {
  return provider === 'google' ? 'Google' : '邮箱'
}

const shortDate = (value) => {
  const date = new Date(value)
  return `${date.getMonth() + 1}/${date.getDate()}`
}

const formatDateTime = (value) => {
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  }).format(new Date(value))
}

onMounted(loadDashboard)
</script>

<style scoped>
.admin-page {
  min-height: 100vh;
  background: var(--bg-main);
  color: var(--text-primary);
}

.admin-shell {
  max-width: 1120px;
  margin: 0 auto;
  padding: 64px 32px 86px;
}

.admin-hero {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 28px;
  margin-bottom: 28px;
}

.eyebrow,
.panel header span,
.metric-card span {
  color: var(--accent);
  font-size: 13px;
  font-weight: 850;
}

.admin-hero h1 {
  margin: 14px 0 12px;
  color: #101828;
  font-size: 44px;
  line-height: 1.12;
}

.admin-hero p {
  max-width: 760px;
  margin: 0;
  color: var(--text-secondary);
  font-size: 16px;
  line-height: 1.78;
}

.refresh-btn {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 38px;
  padding: 0 15px;
  border: 1px solid #E4E8F5;
  border-radius: var(--radius-pill);
  background: #fff;
  color: var(--text-secondary);
  font-weight: 750;
  cursor: pointer;
}

.metric-grid,
.dashboard-grid {
  display: grid;
  gap: 14px;
}

.metric-grid {
  grid-template-columns: repeat(4, minmax(0, 1fr));
  margin-bottom: 14px;
}

.dashboard-grid {
  grid-template-columns: minmax(0, 1.25fr) minmax(320px, 0.75fr);
  margin-bottom: 14px;
}

.metric-card,
.panel,
.state-panel {
  border: 1px solid #E4E8F5;
  border-radius: 8px;
  background: #fff;
  box-shadow: var(--shadow-sm);
}

.metric-card {
  padding: 18px;
}

.metric-card strong {
  display: block;
  margin: 9px 0 7px;
  color: #101828;
  font-size: 32px;
  line-height: 1;
}

.metric-card p {
  margin: 0;
  color: var(--text-secondary);
  font-size: 13px;
  line-height: 1.6;
}

.panel {
  padding: 22px;
}

.panel header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20px;
  margin-bottom: 18px;
}

.panel h2 {
  margin: 6px 0 0;
  color: #101828;
  font-size: 23px;
}

.panel header p {
  margin: 0;
  color: var(--text-muted);
  font-size: 13px;
}

.trend-chart {
  height: 220px;
  display: grid;
  grid-template-columns: repeat(14, minmax(0, 1fr));
  gap: 8px;
  align-items: end;
}

.trend-bar {
  min-width: 0;
  display: grid;
  gap: 6px;
  justify-items: center;
}

.bar-track {
  width: 100%;
  height: 150px;
  display: flex;
  align-items: end;
  border-radius: 8px;
  background: #F2F5FB;
  overflow: hidden;
}

.bar-track span {
  width: 100%;
  border-radius: 8px 8px 0 0;
  background: var(--accent-gradient);
}

.bar-track.visit span {
  background: linear-gradient(180deg, #10B981 0%, #297AF2 100%);
}

.trend-bar small,
.trend-bar strong {
  color: var(--text-muted);
  font-size: 11px;
}

.trend-bar strong {
  color: #101828;
}

.stack-row {
  height: 16px;
  display: flex;
  overflow: hidden;
  border-radius: 999px;
  background: #F2F5FB;
}

.stack-row .email { background: #6239F6; }
.stack-row .google { background: #297AF2; }

.legend {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin: 14px 0 18px;
  color: var(--text-secondary);
  font-size: 13px;
}

.dot {
  display: inline-block;
  width: 8px;
  height: 8px;
  margin-right: 6px;
  border-radius: 50%;
}

.dot.email { background: #6239F6; }
.dot.google { background: #297AF2; }

.mini-stats {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.mini-stats div {
  padding: 14px;
  border-radius: 8px;
  background: #F8FAFF;
}

.mini-stats span,
.mini-stats small {
  display: block;
  color: var(--text-muted);
  font-size: 12px;
}

.mini-stats strong {
  display: block;
  margin: 5px 0;
  color: #101828;
  font-size: 24px;
}

.user-table {
  overflow-x: auto;
}

.table-head,
.table-row {
  min-width: 760px;
  display: grid;
  grid-template-columns: 1.4fr 0.7fr 0.6fr 0.7fr 0.8fr;
  gap: 14px;
  align-items: center;
}

.table-head {
  padding: 11px 12px;
  border-radius: 8px;
  background: #F8FAFF;
  color: var(--text-muted);
  font-size: 12px;
  font-weight: 800;
}

.table-row {
  padding: 14px 12px;
  border-bottom: 1px solid #EEF2FA;
  color: var(--text-secondary);
  font-size: 13px;
}

.table-row strong,
.table-row small {
  display: block;
}

.table-row strong {
  color: #101828;
  font-size: 14px;
}

.table-row small {
  margin-top: 3px;
  color: var(--text-muted);
}

.ok { color: #0B8B62; font-weight: 750; }
.warn { color: #D97706; font-weight: 750; }

.state-panel {
  min-height: 260px;
  display: grid;
  place-items: center;
  padding: 36px;
  text-align: center;
}

.state-panel i {
  color: var(--accent);
  font-size: 34px;
}

.state-panel h2 {
  margin: 12px 0 6px;
}

.state-panel p {
  margin: 8px 0;
  color: var(--text-secondary);
}

.state-panel small {
  color: var(--text-muted);
}

.state-panel code {
  padding: 2px 6px;
  border-radius: 6px;
  background: #EEF2FA;
}

@media (max-width: 920px) {
  .admin-shell {
    padding-left: 18px;
    padding-right: 18px;
  }

  .admin-hero {
    flex-direction: column;
  }

  .metric-grid,
  .dashboard-grid {
    grid-template-columns: 1fr;
  }
}
</style>
