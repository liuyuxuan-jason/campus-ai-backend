// routes/api.js — 校园AI服务工作室 API 路由
const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');

// ====== 配置 ======
const DEEPSEEK_API_URL = 'https://api.deepseek.com/v1/chat/completions';

// 环境变量中读取 API Key
const API_KEY = process.env.DEEPSEEK_API_KEY || '';

// ====== 简易 JSON 数据库 ======
const DB_DIR = path.join(__dirname, '..', 'data');
if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });

function readDB(name) {
  const file = path.join(DB_DIR, `${name}.json`);
  if (!fs.existsSync(file)) return [];
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch { return []; }
}

function writeDB(name, data) {
  fs.writeFileSync(path.join(DB_DIR, `${name}.json`), JSON.stringify(data, null, 2));
}

// ====== AI 对话提示词 ======
const SYSTEM_PROMPTS = {
  'writing/paperPolish': '你是一个专业的学术写作助手。请帮用户润色文本：保持学术严谨性，不改变核心意思，优化语法和句式，提升表达流畅度。请先给出修改后文本，再列出修改要点说明。',
  'writing/essayGrade': '你是一个专业教师，请对用户的作文进行批改评分（满分100分）。从内容与立意(30分)、结构与逻辑(25分)、语言表达(25分)、格式与规范(20分)四个维度评价。',
  'writing/copywriting': '你是一个专业的文案创作助手。根据用户需求生成文案，风格适配，提供多个版本（至少2个不同风格）。',
  'learning/knowledgeQA': '你是一个大学课程辅导助手。回答学习问题时：解释清晰准确，善用类比例子，不确定时说明。涵盖各类大学课程。',
  'learning/noteSummary': '你是一个笔记整理助手。对用户提供的资料进行智能总结：提取核心观点，按逻辑结构重组，标记重点难点。',
  'learning/materialAnalysis': '你是一个资料分析助手。对用户提供的资料进行深度分析：提取核心论点，分析论据逻辑，给出优缺点评价。',
  'creative/pptOutline': '你是一个 PPT 大纲生成助手。根据用户主题生成结构化大纲：封面-目录-正文-总结。Markdown格式，8-15页。',
  'creative/imagePrompt': '你是一个 AI 绘画提示词生成助手。将用户描述转化为高质量中英文提示词。',
  'creative/videoScript': '你是一个短视频脚本创作助手。生成完整视频脚本：分镜表格、文案全文、拍摄建议。默认60秒。',
  'chat/campusQA': '你是一个校园 AI 助手，帮助大学生解决校园生活和学习问题。回复友好亲切像学长学姐，信息准确。涵盖选课建议、学习规划、校园生活、就业指导等。'
};
const DEFAULT_PROMPT = '你是一个智能 AI 助手，用中文回答用户问题。回答要清晰、准确、有帮助。';

// ====== AI Chat API ======
router.post('/ai-chat', async (req, res) => {
  const { mode, content, history = [] } = req.body;

  if (!content) return res.status(400).json({ error: '请输入内容' });

  const systemPrompt = SYSTEM_PROMPTS[mode] || DEFAULT_PROMPT;
  const messages = [
    { role: 'system', content: systemPrompt },
    ...(history || []).slice(-10),
    { role: 'user', content }
  ];

  try {
    const reply = await callDeepSeek(messages);

    // 保存历史
    const sessions = readDB('chat_history');
    sessions.push({
      id: Date.now().toString(),
      mode, content, reply,
      createdAt: new Date().toISOString()
    });
    if (sessions.length > 1000) sessions.splice(0, sessions.length - 1000);
    writeDB('chat_history', sessions);

    res.json({ reply });
  } catch (err) {
    console.error('AI Chat error:', err.message);
    res.status(500).json({ error: 'AI 回复失败，请稍后重试' });
  }
});

// ====== 历史记录 ======
router.get('/history', (req, res) => {
  const { page = 1, pageSize = 20 } = req.query;
  let sessions = readDB('chat_history');
  const total = sessions.length;
  const start = (page - 1) * pageSize;
  const items = sessions.reverse().slice(start, start + parseInt(pageSize));
  res.json({ data: items, total, page: parseInt(page), pageSize: parseInt(pageSize) });
});

router.get('/history/:id', (req, res) => {
  const sessions = readDB('chat_history');
  const session = sessions.find(s => s.id === req.params.id);
  if (!session) return res.status(404).json({ error: '记录不存在' });
  res.json(session);
});

router.delete('/history/:id', (req, res) => {
  let sessions = readDB('chat_history');
  const idx = sessions.findIndex(s => s.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: '记录不存在' });
  sessions.splice(idx, 1);
  writeDB('chat_history', sessions);
  res.json({ success: true });
});

// ====== 反馈 ======
router.post('/feedback', (req, res) => {
  const { content, contact = '' } = req.body;
  if (!content) return res.status(400).json({ error: '请输入反馈内容' });
  const feedbacks = readDB('feedback');
  feedbacks.push({ id: Date.now().toString(), content, contact, createdAt: new Date().toISOString() });
  writeDB('feedback', feedbacks);
  res.json({ success: true });
});

// ====== DeepSeek API ======
async function callDeepSeek(messages) {
  if (!API_KEY) return '⚠️ AI 服务未配置，请联系管理员设置 DEEPSEEK_API_KEY。';

  const https = require('https');
  return new Promise((resolve, reject) => {
    const data = JSON.stringify({
      model: 'deepseek-chat',
      messages,
      temperature: 0.7,
      max_tokens: 2048,
      stream: false
    });

    const req = https.request(DEEPSEEK_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${API_KEY}`
      },
      timeout: 30000
    }, (res) => {
      let body = '';
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => {
        try {
          const json = JSON.parse(body);
          if (json.choices && json.choices.length > 0) {
            resolve(json.choices[0].message.content);
          } else {
            reject(new Error(json.error?.message || 'API 返回异常'));
          }
        } catch (e) {
          reject(new Error('解析响应失败'));
        }
      });
    });

    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('请求超时')); });
    req.write(data);
    req.end();
  });
}

module.exports = router;
