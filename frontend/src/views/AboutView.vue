<template>
  <div class="about-page">
    <PublicNav />

    <main class="about-shell">
      <article class="about-article">
        <header class="about-header">
          <span class="eyebrow">About KanLite</span>
          <h1>关于 KanLite</h1>
          <p>像管理团队一样管理自己。</p>
        </header>

        <div class="about-content">
          <p>我是阿信，Kanlite的产品经理，不管是项目管理还是个人事务，我都习惯用看板工具。它可以让我不用费脑子记很多信息，只把注意力放在当下最要紧的事情上面。</p>

          <p>管理的核心不是控制，而是提高效率本身，管理的目标是去掉管理，最大限度降低摩擦。</p>

          <p>Scrum 的 Sprint 迭代管理，就是一种管理框架。它的管理思想是实现自我管理，前期通过 Scrum Master 在团队中导入管理框架，团队成员在框架下工作。最终，Scrum Master 可以脱离团队，团队实现自我管理。</p>

          <p>如果你对 Scrum 还不熟悉，可以访问我们创建的知识库：<a href="/knowledge/what-is-scrum" target="_blank" rel="noopener noreferrer">《什么是 Scrum？》</a>。</p>

          <p>Scrum 管理框架不仅适用于团队管理，也同样适用于个人管理。尤其是在 AI 时代，个人能力边界得到大大地扩展，需要处理的事务越来越多、越来越繁杂，如果事务没有得到有效地管理，最终会因为信息交叉和遗忘变得混乱。</p>

          <p>看板工具是 Scrum 管理框架的最佳实践，它可以帮助人们通过科学的方法构建一个高效的行为习惯。</p>

          <p>KanLite 是我开发的一个轻量化看板应用。它融合了 Scrum 管理框架的 Sprint 迭代管理的精髓。发布 KanLite v1.0.0 之前已经迭代了 25 个版本，在这里你可以看到它的迭代日志：<a href="/changelog" target="_blank" rel="noopener noreferrer">《KanLite 版本更新记录》</a>。</p>

          <p>构建一个简单的看板应用很简单，但是将管理思想融入到产品中，优化产品上的细节，需要更多的时间和努力。</p>

          <p>除此之外，我将用户隐私安全保护和数据加密存储放在了第一位。从密码哈希、一人一库、SQLCipher 加密、JWT 鉴权到验证码限流，都采用了严格的安全措施。并且采用了一人一库的物理隔离机制。在这里，你可以看到 KanLite 具体的安全方案：<a href="/blog/kanlite-security-design-2026-05-22" target="_blank" rel="noopener noreferrer">《KanLite 安全设计方案：把隐私保护放在产品架构的第一层》</a>。</p>

          <p>如果你还不确定它的作用，那么就请，用它。然后，你会慢慢喜欢上它。</p>
          <p>如果你本身也是看板工具的深度用户，也请你，用它，一起共建它。我希望将 KanLite 打造成为一个社区共建的产品。</p>

          <p>像管理团队一样管理自己。</p>

          <p class="signature">阿信<br>2026年5月23日</p>

          <section class="postscript">
            <h2>后记</h2>
            <p>我在爱发电上发布了一个赞助计划 <a href="https://afdian.com/a/axin6ai/plan" target="_blank" rel="noopener noreferrer">https://afdian.com/a/axin6ai/plan</a>，目的是为了让项目的上线更加社区化。对于赞助的小伙伴，我将在网站博客中公开致谢。</p>
            <p>但是昨天收到了一个赞助，发现不知道怎么称呼，只有一个爱发电用户名“爱发电用户_txR8”，请参与赞助的小伙伴加我微信 axin6ai，要不然致谢不知道署什么名字或称呼呐。</p>
            <figure class="wechat-card">
              <img src="/about/axin-wechat-qr.jpg" alt="阿信微信二维码" class="wechat-qr">
            </figure>
          </section>
        </div>
      </article>
    </main>

    <PublicFooter />
    <ContactFloat />
  </div>
</template>

<script setup>
import PublicFooter from '../components/PublicFooter.vue'
import PublicNav from '../components/PublicNav.vue'
import ContactFloat from '../components/ContactFloat.vue'
</script>

<style scoped>
.about-page {
  min-height: 100vh;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.92) 0%, rgba(245, 247, 253, 0.96) 360px),
    var(--bg-main);
  color: var(--text-primary);
}

.about-shell {
  width: min(880px, calc(100% - 48px));
  margin: 0 auto;
  padding: 72px 0 86px;
}

.about-article {
  border: 1px solid var(--border-color);
  border-radius: 8px;
  background: #fff;
  box-shadow: var(--shadow-sm);
  overflow: hidden;
}

.about-header {
  padding: 44px 48px 30px;
  border-bottom: 1px solid var(--border-color);
  background:
    radial-gradient(circle at 14% 20%, rgba(98, 57, 246, 0.1), transparent 34%),
    linear-gradient(135deg, rgba(98, 57, 246, 0.08), rgba(41, 122, 242, 0.06));
}

.eyebrow {
  color: var(--accent);
  font-size: 13px;
  font-weight: 850;
}

.about-header h1 {
  margin: 12px 0 10px;
  color: #101828;
  font-size: 42px;
  line-height: 1.12;
}

.about-header p {
  margin: 0;
  color: var(--text-secondary);
  font-size: 17px;
}

.about-content {
  padding: 38px 48px 48px;
  font-size: 16px;
  line-height: 2;
}

.about-content p {
  margin: 0 0 20px;
}

.about-content a {
  color: var(--accent);
  font-weight: 750;
  text-decoration: none;
  border-bottom: 1px solid rgba(98, 57, 246, 0.26);
}

.about-content a:hover {
  border-bottom-color: var(--accent);
}

blockquote {
  margin: 30px 0;
  padding: 18px 22px;
  border-left: 4px solid var(--accent);
  border-radius: 0 8px 8px 0;
  background: rgba(98, 57, 246, 0.06);
}

blockquote p {
  margin: 0;
  color: #101828;
  font-size: 20px;
  font-weight: 850;
}

.signature {
  color: var(--text-secondary);
  font-weight: 700;
}

.postscript {
  margin-top: 38px;
  padding-top: 30px;
  border-top: 1px solid var(--border-color);
}

.postscript h2 {
  margin: 0 0 14px;
  color: #101828;
  font-size: 24px;
}

.wechat-card {
  width: min(320px, 100%);
  margin: 22px 0 0;
  padding: 14px;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  background: #F8FAFF;
}

.wechat-qr {
  display: block;
  width: 100%;
  height: auto;
  border-radius: 8px;
  background: #fff;
}

.wechat-card figcaption {
  margin-top: 10px;
  color: var(--text-secondary);
  font-size: 13px;
  font-weight: 700;
  line-height: 1.5;
  text-align: center;
}

@media (max-width: 768px) {
  .about-shell {
    width: min(100% - 28px, 880px);
    padding: 36px 0 56px;
  }

  .about-header,
  .about-content {
    padding-left: 22px;
    padding-right: 22px;
  }

  .about-header h1 {
    font-size: 34px;
  }
}
</style>
