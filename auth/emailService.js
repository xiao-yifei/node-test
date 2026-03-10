/**
 * 邮件发送服务（用于忘记密码等）
 * 通过环境变量配置 SMTP，未配置时仅打印到控制台
 *
 * 环境变量：
 *   SMTP_HOST      - SMTP 服务器（如 smtp.gmail.com）
 *   SMTP_PORT      - 端口（587 推荐，465 用 secure: true）
 *   SMTP_SECURE    - 是否 SSL（465 填 true）
 *   SMTP_USER      - 发件邮箱
 *   SMTP_PASS      - 邮箱密码或应用专用密码（Gmail 需 App Password）
 *   MAIL_FROM      - 发件人显示（如 "我的应用 <noreply@example.com>"）
 *   APP_BASE_URL   - 前端地址（用于生成重置链接）
 */

const nodemailer = require("nodemailer");

let transporter = null;

function isConfigured() {
  return !!(
    process.env.SMTP_HOST &&
    process.env.SMTP_USER &&
    process.env.SMTP_PASS
  );
}

function getTransporter() {
  if (transporter) return transporter;

  if (!isConfigured()) return null;

  const secure = process.env.SMTP_SECURE === "true" || process.env.SMTP_PORT === "465";
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: parseInt(process.env.SMTP_PORT || "587", 10),
    secure,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });

  return transporter;
}

/**
 * 发送密码重置邮件
 * @param {string} to - 收件人邮箱
 * @param {string} resetLink - 重置链接
 * @returns {Promise<boolean>} - 是否发送成功
 */
async function sendPasswordResetEmail(to, resetLink) {
  const from = process.env.MAIL_FROM || `"密码重置" <${process.env.SMTP_USER}>`;

  const mailOptions = {
    from,
    to,
    subject: "重置密码",
    html: `
      <div style="font-family: sans-serif; max-width: 500px; margin: 0 auto;">
        <h2 style="color: #0d9488;">重置密码</h2>
        <p>您申请了重置密码，请点击下方链接设置新密码：</p>
        <p style="margin: 24px 0;">
          <a href="${resetLink}" style="display: inline-block; padding: 12px 24px; background: #0d9488; color: white; text-decoration: none; border-radius: 8px;">重置密码</a>
        </p>
        <p style="color: #64748b; font-size: 14px;">链接一小时内有效。如非本人操作，请忽略此邮件。</p>
        <p style="color: #94a3b8; font-size: 12px;">若按钮无效，请复制以下链接到浏览器：<br/>${resetLink}</p>
      </div>
    `,
    text: `重置密码\n\n请访问以下链接设置新密码：${resetLink}\n\n链接一小时内有效。`,
  };

  const transport = getTransporter();
  if (transport) {
    try {
      await transport.sendMail(mailOptions);
      return true;
    } catch (err) {
      console.error("[email] 发送失败:", err.message);
      throw err;
    }
  }

  // 未配置 SMTP 时打印到控制台
  console.log(`[forgot-password] 重置链接 (${to}): ${resetLink}`);
  return false;
}

module.exports = {
  isConfigured,
  sendPasswordResetEmail,
};
