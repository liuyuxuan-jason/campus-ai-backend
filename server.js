// server.js — 校园AI服务工作室 后端API
const express = require('express');
const cors = require('cors');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// API Routes
app.use('/api', require('./routes/api'));

// Health check
app.get('/', (req, res) => {
  res.json({
    name: '校园AI服务工作室 API',
    version: '1.0.0',
    status: 'running',
    time: new Date().toISOString()
  });
});

// Error handling
app.use((err, req, res, next) => {
  console.error('Error:', err.message);
  res.status(500).json({ error: '服务器内部错误' });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 校园AI服务工作室 后端已启动，端口: ${PORT}`);
});
