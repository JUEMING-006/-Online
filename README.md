# 地球online - 明日人生预演系统

基于真实日程的AI推演与行为干预平台

## 项目概述

用户导入明日课表/行程，AI提前24小时推演不同选择下的可能后果，根据群体后悔率数据进行"预后悔"干预，引导用户优化真实决策，次日复盘对比模拟与真实，纠偏AI模型，实现自进化。

## 技术栈

- **后端**: Python 3.10+ / FastAPI
- **前端**: React 18 + Ant Design + ECharts
- **数据库**: MongoDB 6.0+ / Redis 7.0+
- **AI**: OpenAI API / 国产大模型API

## 快速开始

### 使用 Docker

```bash
# 启动所有服务
docker-compose up -d

# 访问应用
# 前端: http://localhost:3000
# API: http://localhost:8000
```

### 手动启动

#### 后端

```bash
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

#### 前端

```bash
cd frontend
npm install
npm start
```

## 项目结构

```
├── backend/
│   ├── app/
│   │   ├── api/v1/         # API路由
│   │   ├── core/           # 核心业务逻辑
│   │   ├── models/         # 数据模型
│   │   └── ai/             # AI推理封装
│   └── requirements.txt
├── frontend/
│   └── src/
│       ├── components/     # React组件
│       ├── pages/          # 页面
│       ├── services/       # API调用
│       └── store/          # 状态管理
├── docker-compose.yml
└── README.md
```

## 主要功能

1. **日程解析** - 文本/OCR导入，自动识别冲突
2. **AI推演** - 流式响应，多层后果预测
3. **预后悔干预** - 基于群体数据的决策提醒
4. **复盘对比** - 模拟vs现实，航向修正
5. **排行榜** - 学术力、救赎榜、干预榜等
6. **元学习** - 个性化后悔模式分析

## API文档

启动后访问: http://localhost:8000/docs

## 环境变量

### Backend (.env)

```
LLM_API_KEY=your-api-key
JWT_SECRET=your-secret-key
MONGODB_URI=mongodb://localhost:27017
REDIS_HOST=localhost
REDIS_PORT=6379
```

### Frontend

```
REACT_APP_API_URL=http://localhost:8000/api/v1
```

## 开发团队

地球online开发组

## 版本

v2.0 - 完整开发蓝图