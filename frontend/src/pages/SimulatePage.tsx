import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Button, Spin, message, Modal, Space, Drawer } from 'antd';
import {
  WarningOutlined,
  CalendarOutlined,
  AppstoreOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import ChatDialog, { Message, OptionItem } from '../components/ChatDialog';
import AttributePanel from '../components/AttributePanel';
import WisdomBoard from '../components/WisdomBoard';
import { scheduleApi, authApi, simulateApi } from '../services/api';
import { useAuthStore } from '../store/auth';

const { confirm } = Modal;

// 按用户隔离 localStorage key，避免不同用户共享对话历史
const getStorageKey = () =>
  `simulate_messages_${useAuthStore.getState().user?.username || 'anonymous'}`;
const getEventIndexKey = () =>
  `simulate_event_index_${useAuthStore.getState().user?.username || 'anonymous'}`;
const getOptionsKey = () =>
  `simulate_options_${useAuthStore.getState().user?.username || 'anonymous'}`;

// 用户表示推演不准确 / 想要重新推演时使用的关键词。
// 命中其中之一 → 不推进事件索引，让 LLM 在同一事件上重新推演。
const CORRECTION_KEYWORDS = [
  '不对', '不准', '不准确', '错了', '错的', '有问题',
  '重新', '重来', '再推', '再来一次', '你说错', '改一下', '修正',
];
const isCorrection = (text: string): boolean =>
  CORRECTION_KEYWORDS.some(k => text.includes(k));

const formatEventTime = (iso?: string): string => {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString('zh-CN', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
};

const describeEvent = (e: any): string => {
  const t = formatEventTime(e?.start_time);
  return `${t ? t + ' ' : ''}${e?.title || ''}`.trim();
};

const SimulatePage: React.FC = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [simulationLoading, setSimulationLoading] = useState(false);
  const [schedule, setSchedule] = useState<any>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [showRegretWarning, setShowRegretWarning] = useState(false);
  const [regretInfo, setRegretInfo] = useState<any>(null);
  const [showWisdom, setShowWisdom] = useState(false);
  const [attributeChanges, setAttributeChanges] = useState<Record<string, number>>({});
  const [wisdomRefreshKey, setWisdomRefreshKey] = useState(0);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // ---------- 预后悔干预状态 ----------
  const [showIntervention, setShowIntervention] = useState(false);
  const [interventionData, setInterventionData] = useState<{
    regret_rate: number;
    main_reason: string;
    simulation_id: string;
  } | null>(null);

  // ---------- 对话式推演核心状态 ----------
  const [currentEventIndex, setCurrentEventIndex] = useState<number>(0);
  const [currentOptions, setCurrentOptions] = useState<Array<string | OptionItem>>([]);
  const [dayCompleted, setDayCompleted] = useState(false);

  // 用 ref 同步索引，方便在 setTimeout 回调里读最新值
  const currentEventIndexRef = useRef(0);
  const dayCompletedRef = useRef(false);
  const scheduleRef = useRef<any>(null);
  const messagesRef = useRef<Message[]>([]);

  useEffect(() => { currentEventIndexRef.current = currentEventIndex; }, [currentEventIndex]);
  useEffect(() => { dayCompletedRef.current = dayCompleted; }, [dayCompleted]);
  useEffect(() => { scheduleRef.current = schedule; }, [schedule]);
  useEffect(() => { messagesRef.current = messages; }, [messages]);

  // 当前用户属性（默认值，在 API 返回前展示）
  const [currentAttrs, setCurrentAttrs] = useState({
    academic: 72,
    social: 58,
    energy: 65,
    wealth: 45,
    deviation: -3,
    emotion: 70,
  });

  const isMountedRef = useRef(true);
  const pageRef = useRef<HTMLDivElement>(null);

  // ---------- localStorage 持久化对话历史（按用户隔离） ----------
  useEffect(() => {
    const storageKey = getStorageKey();
    const saved = localStorage.getItem(storageKey);
    if (saved) {
      try {
        const parsed: Message[] = JSON.parse(saved);
        const restored = parsed.map(m => ({ ...m, timestamp: new Date(m.timestamp) }));
        setMessages(restored);
      } catch {
        /* ignore */
      }
    }
    // 恢复上一次 LLM 返回的快捷选项，避免刷新后只能手动输入
    const savedOptions = localStorage.getItem(getOptionsKey());
    if (savedOptions) {
      try {
        const parsed = JSON.parse(savedOptions);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setCurrentOptions(parsed);
        }
      } catch {
        /* ignore */
      }
    }
    // 注：currentEventIndex 的恢复 + 越界保护在 loadSchedule 中完成，
    // 避免在 schedule 未加载前使用不准确的 events.length。
  }, []);

  useEffect(() => {
    if (messages.length > 0) {
      localStorage.setItem(getStorageKey(), JSON.stringify(messages));
    }
  }, [messages]);

  useEffect(() => {
    localStorage.setItem(getEventIndexKey(), String(currentEventIndex));
  }, [currentEventIndex]);

  useEffect(() => {
    if (currentOptions.length > 0) {
      localStorage.setItem(getOptionsKey(), JSON.stringify(currentOptions));
    } else {
      localStorage.removeItem(getOptionsKey());
    }
  }, [currentOptions]);

  // ---------- 滚到顶部 ----------
  useEffect(() => {
    window.scrollTo(0, 0);
    if (pageRef.current) pageRef.current.scrollTop = 0;
  }, []);

  // ---------- 拉取用户属性 ----------
  const refreshUserAttributes = async () => {
    try {
      const res = await authApi.getCurrentUser();
      if (isMountedRef.current && res?.data?.attributes) {
        setCurrentAttrs(prev => ({ ...prev, ...res.data.attributes }));
      }
    } catch {
      /* silent */
    }
  };

  const refreshAfterSimulation = async () => {
    await refreshUserAttributes();
    if (isMountedRef.current) setWisdomRefreshKey(k => k + 1);
  };

  useEffect(() => {
    isMountedRef.current = true;
    loadSchedule();
    refreshUserAttributes();
    const interval = setInterval(refreshUserAttributes, 10000);
    return () => {
      isMountedRef.current = false;
      clearInterval(interval);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------- 加载日程 ----------
  const loadSchedule = async () => {
    setLoading(true);
    try {
      let scheduleData: any = null;
      try {
        const res = await scheduleApi.getTomorrow();
        if (res.data.schedule_id) {
          scheduleData = res.data;
        }
      } catch (e) {
        console.log('No schedule found');
      }

      // 无日程时设置空日程状态（不再使用 mock 数据）
      if (!scheduleData) {
        scheduleData = { schedule_id: null, parsed_events: [], core_conflicts: [] };
      }

      setSchedule(scheduleData);

      // 防御性处理：如果保存的事件索引超出新日程范围，修正为安全值
      const savedIndex = parseInt(
        localStorage.getItem(getEventIndexKey()) || '0',
        10,
      );
      const eventsLen = scheduleData?.parsed_events?.length || 0;
      const maxIndex = Math.max(0, eventsLen - 1);
      const safeIndex = Number.isNaN(savedIndex)
        ? 0
        : Math.min(Math.max(0, savedIndex), maxIndex);
      if (safeIndex !== savedIndex) {
        localStorage.setItem(getEventIndexKey(), String(safeIndex));
      }
      setCurrentEventIndex(safeIndex);

      if (!localStorage.getItem(getStorageKey())) {
        initConversation(scheduleData);
      }
    } catch (err) {
      message.error('加载日程失败');
    } finally {
      setLoading(false);
    }
  };

  // ---------- 对话初始化：日程概览 + 第一个事件提示 ----------
  const initConversation = (sched: any) => {
    const events: any[] = sched?.parsed_events || [];
    const initial: Message[] = [];

    if (events.length === 0) {
      initial.push({
        id: 'sys_no_sched_' + Date.now(),
        type: 'system',
        content: '✍️ 暂无明日日程。你可以在下方输入想要推演的情境，或先去日程页写下明天的安排。',
        timestamp: new Date(),
      });
      setMessages(initial);
      return;
    }

    const overview = events.map(describeEvent).filter(Boolean).join('、');
    initial.push({
      id: 'sys_overview_' + Date.now(),
      type: 'system',
      content: `📅 明日日程概览：${overview}`,
      timestamp: new Date(),
    });

    const first = events[0];
    initial.push({
      id: 'sys_first_' + Date.now(),
      type: 'system',
      content: `🎬 第一站：${describeEvent(first)} — 即将面对这个，你打算怎么做？\n（在下方自由输入，或等待 AI 给出建议）`,
      timestamp: new Date(),
    });
    setMessages(initial);
    setCurrentEventIndex(0);
    setDayCompleted(false);
  };

  // ---------- 添加系统消息 ----------
  const addSystemMessage = (content: string) => {
    const msg: Message = {
      id: 'sys_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      type: 'system',
      content,
      timestamp: new Date(),
    };
    setMessages(prev => [...prev, msg]);
  };

  // ---------- 推进下一个事件 ----------
  const promptNextEvent = useCallback((index: number) => {
    const events: any[] = scheduleRef.current?.parsed_events || [];

    if (events.length === 0) return;

    if (index >= events.length) {
      setDayCompleted(true);
      addSystemMessage('✨ 今日所有日程推演完毕！明天结束后记得回来复盘对比哦～');
      localStorage.removeItem(getOptionsKey());
      setCurrentOptions([]);
      return;
    }

    const ev = events[index];
    setCurrentEventIndex(index);
    setCurrentOptions([]);
    addSystemMessage(
      `📌 接下来：${describeEvent(ev)}。\n你打算怎么做？（点击下方 AI 建议的选项，或自由输入）`,
    );
    // 不预设选项：等用户输入后，LLM 第一次响应会带回选项
  }, []);

  // ---------- 用户操作入口 ----------
  const handleOptionSelect = (option: string) => {
    const userMsg: Message = {
      id: 'u_' + Date.now(),
      type: 'user',
      content: option,
      timestamp: new Date(),
    };
    setMessages(prev => [...prev, userMsg]);
    localStorage.removeItem(getOptionsKey());
    setCurrentOptions([]); // 立即清空，避免重复点
    startSimulation(option, /*isCorrectionFlag*/ false);
  };

  const handleSendMessage = (text: string) => {
    const correction = isCorrection(text);
    const userMsg: Message = {
      id: 'u_' + Date.now(),
      type: 'user',
      content: text,
      timestamp: new Date(),
    };
    setMessages(prev => [...prev, userMsg]);
    localStorage.removeItem(getOptionsKey());
    setCurrentOptions([]);
    startSimulation(text, correction);
  };

  // ---------- 推演主流程 ----------
  const startSimulation = async (option: string, correction: boolean) => {
    setSimulationLoading(true);
    setShowWisdom(false);

    const thinkingMsg: Message = {
      id: 'ai_' + Date.now(),
      type: 'ai',
      content: '🧠 正在推演中...',
      timestamp: new Date(),
    };
    setMessages(prev => [...prev, thinkingMsg]);

    const eventIndexAtCall = currentEventIndexRef.current;

    try {
      await simulateWithSSE(option, thinkingMsg.id, eventIndexAtCall, correction);
    } catch (err: any) {
      console.error('SSE failed, falling back to local simulation', err);
      await simulateFallback(option, thinkingMsg.id, eventIndexAtCall, correction, err?.message || String(err));
    }
  };

  // ---------- SSE 真实调用 ----------
  const simulateWithSSE = async (
    option: string,
    thinkingMsgId: string,
    eventIndexAtCall: number,
    correction: boolean,
  ) => {
    const token = useAuthStore.getState().token;
    if (!token) {
      throw new Error('未登录或 token 失效，无法调用后端推演');
    }

    const sched = scheduleRef.current;
    const events: any[] = sched?.parsed_events || [];
    const currentEvent = events[eventIndexAtCall];
    const currentEventDesc = currentEvent ? describeEvent(currentEvent) : '';
    const scheduleContext = events.map(describeEvent).filter(Boolean).join('；');

    // 取近 10 条对话作为历史上下文
    const history = messagesRef.current.slice(-10).map(m => ({
      role: m.type,
      content: m.content,
    }));

    const baseUrl = import.meta.env.VITE_API_URL || '/api/v1';
    const response = await fetch(`${baseUrl}/simulate/start`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        schedule_id: sched?.schedule_id || 'today',
        scenario_id: currentEventDesc || 'free_input',
        option_selected: option,
        scenario_description: currentEventDesc
          ? `围绕「${currentEventDesc}」这一日程事件进行推演`
          : '自由输入推演',
        schedule_context: scheduleContext,
        current_event: currentEventDesc,
        conversation_history: history,
      }),
    });

    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const reader = response.body?.getReader();
    if (!reader) throw new Error('No readable stream');

    const decoder = new TextDecoder();
    let narrativeText = '';
    let changes: Record<string, number> = {};
    let buffer = '';
    let eventType = 'message'; // SSE 当前事件名

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (line.startsWith('event:')) {
          eventType = line.slice(6).trim();
          continue;
        }
        if (!line.startsWith('data:')) {
          if (line.trim() === '') {
            // 空行 = 事件分隔符，重置 eventType
            eventType = 'message';
          }
          continue;
        }
        const dataStr = line.slice(5).trim();
        if (!dataStr || dataStr === '[DONE]') continue;

        try {
          const data = JSON.parse(dataStr);

          if (eventType === 'options') {
            if (Array.isArray(data.options)) setCurrentOptions(data.options);
          } else if (eventType === 'pre_regret') {
            // 预后悔干预事件
            setInterventionData({
              regret_rate: data.regret_rate,
              main_reason: data.main_reason || '历史数据显示该选择常被反悔',
              simulation_id: '',
            });
            setShowIntervention(true);
            setShowRegretWarning(true);
            setRegretInfo(data);
          } else if (eventType === 'done' && data.simulation_id !== undefined) {
            // done 事件：更新 interventionData 的 simulation_id
            if (interventionData) {
              setInterventionData(prev => prev ? { ...prev, simulation_id: data.simulation_id } : null);
            }
          } else if (data.text !== undefined) {
            narrativeText += data.text;
            setMessages(prev => prev.map(m =>
              m.id === thinkingMsgId ? { ...m, content: narrativeText } : m,
            ));
          } else if (data.attribute_changes !== undefined) {
            changes = data.attribute_changes;
            setAttributeChanges(changes);
          } else if (data.regret_rate !== undefined && data.main_reason !== undefined) {
            setShowRegretWarning(true);
            setRegretInfo(data);
          } else if (Array.isArray(data.options)) {
            // 兼容：万一服务端用 message 事件名也带 options
            setCurrentOptions(data.options);
          } else if (data.simulation_id !== undefined) {
            // done (fallback for message event type)
            setInterventionData(prev => prev ? { ...prev, simulation_id: data.simulation_id } : null);
          }
        } catch {
          /* ignore parse errors */
        }
      }
    }

    // 用最终结果替换 thinking 消息
    setMessages(prev => prev.map(m =>
      m.id === thinkingMsgId
        ? {
            ...m,
            content: narrativeText || '推演完成',
            attributeChanges: Object.keys(changes).length > 0 ? changes : undefined,
            confidence: 'medium' as const,
          }
        : m,
    ));

    finishSimulation(changes, eventIndexAtCall, correction);
  };

  // ---------- 本地 Fallback（带 mock options，避免 UX 断流） ----------
  const simulateFallback = async (
    option: string,
    thinkingMsgId: string,
    eventIndexAtCall: number,
    correction: boolean,
    errorMsg?: string,
  ) => {
    await new Promise(r => setTimeout(r, 300));

    const events: any[] = scheduleRef.current?.parsed_events || [];
    const currentEvent = events[eventIndexAtCall];
    const nextEvent = events[eventIndexAtCall + 1];

    const changes = { academic: 0, energy: 0, emotion: 0, social: 0, wealth: 0, deviation: 0 };
    const reason = errorMsg ? `（${errorMsg}）` : '';
    const narrative =
      `⚠️ 暂无法连接到后端 AI 推演服务${reason}\n\n` +
      `当前事件：${currentEvent ? describeEvent(currentEvent) : '自由输入场景'}\n` +
      `你的输入：「${option}」\n\n` +
      `本地模拟：你的选择被暂存，但未生成真实推演。请检查：\n` +
      `1. 是否已登录（token 是否有效）\n` +
      `2. 后端 FastAPI 是否运行在 http://localhost:8000\n` +
      `3. backend/.env 中 LLM_API_KEY 是否配置`;

    setMessages(prev => prev.map(m =>
      m.id === thinkingMsgId
        ? {
            ...m,
            content: narrative,
            attributeChanges: changes,
            confidence: 'low' as const,
          }
        : m,
    ));

    setAttributeChanges(changes);

    // 给出 mock options 让流程能继续
    const mockOptions = nextEvent
      ? [`提前为「${nextEvent.title}」做准备`, '按原计划走', `跳过「${nextEvent.title}」`]
      : ['继续按计划进行', '休息一会儿', '调整一下节奏'];
    setCurrentOptions(mockOptions);

    finishSimulation(changes, eventIndexAtCall, correction);
  };

  // ---------- 一轮推演收尾：刷新属性 + 自动推进下一个事件 ----------
  const finishSimulation = (
    _changes: Record<string, number>,
    eventIndexAtCall: number,
    correction: boolean,
  ) => {
    setSimulationLoading(false);
    setShowWisdom(true);
    refreshAfterSimulation();

    // 修正请求：不推进，让 LLM 在同一事件上重推
    if (correction) {
      addSystemMessage('🔄 已收到你的修正反馈，下一次推演会基于你的更正。');
      return;
    }

    // 自动推进到下一个事件（延迟 1.8s，让用户看清当前推演结果）
    window.setTimeout(() => {
      if (!isMountedRef.current) return;
      if (dayCompletedRef.current) return;
      const next = eventIndexAtCall + 1;
      promptNextEvent(next);
    }, 1800);
  };

  // ---------- 操作：重新开始一整天 ----------
  const handleRestartDay = () => {
    confirm({
      title: '重新开始今天的推演',
      content: '将清空当前所有对话，从日程第一个事件重新开始。确定继续吗？',
      onOk: () => {
        localStorage.removeItem(getStorageKey());
        localStorage.removeItem(getEventIndexKey());
        localStorage.removeItem(getOptionsKey());
        setMessages([]);
        setCurrentEventIndex(0);
        setCurrentOptions([]);
        setDayCompleted(false);
        setAttributeChanges({});
        setShowWisdom(false);
        setShowRegretWarning(false);
        if (schedule) initConversation(schedule);
      },
    });
  };

  // ---------- Loading ----------
  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: 100, background: '#faf3e8', minHeight: '100vh' }}>
        <Spin size="large" />
        <div style={{ marginTop: 16, color: '#8c8178', fontFamily: 'var(--font-hand)', fontSize: '1rem' }}>
          正在翻开明天的笔记...
        </div>
      </div>
    );
  }

  const events: any[] = schedule?.parsed_events || [];
  const noSchedule = events.length === 0;
  const totalEvents = events.length;
  const progressLabel = noSchedule
    ? '无日程'
    : dayCompleted
      ? `${totalEvents} / ${totalEvents} 已完成`
      : `${Math.min(currentEventIndex + 1, totalEvents)} / ${totalEvents}`;

  return (
    <div
      ref={pageRef}
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100vh',
        background: '#faf3e8',
        overflow: 'hidden',
      }}
    >
      {/* 顶部：明日行程概览 + 进度 */}
      <div
        style={{
          padding: '10px 16px',
          background: '#f5ead4',
          borderBottom: '1px dashed #d6c5a8',
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
        }}
      >
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              fontFamily: 'var(--font-hand)',
              fontSize: '0.75rem',
              color: '#8c8178',
              marginBottom: 2,
              letterSpacing: '0.05em',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <span>📌 明日逐事件推演</span>
            <span
              style={{
                background: '#efe4ce',
                color: '#5a4a32',
                padding: '0 8px',
                borderRadius: 10,
                border: '1px dashed #c9b894',
                fontSize: '0.7rem',
              }}
            >
              {progressLabel}
            </span>
          </div>
          <div
            style={{
              fontFamily: '"KaiTi", "STKaiti", "楷体", serif',
              fontSize: '0.85rem',
              color: '#2b2b2b',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {noSchedule ? (
              <span style={{ color: '#8c8178' }}>暂无明日日程，可直接在下方输入想推演的情境</span>
            ) : (
              events.map((e: any, i: number) => {
                const active = i === currentEventIndex && !dayCompleted;
                const done = dayCompleted || i < currentEventIndex;
                return (
                  <span
                    key={i}
                    style={{
                      marginRight: 12,
                      color: active ? '#c15b4e' : done ? '#9ba98e' : '#2b2b2b',
                      fontWeight: active ? 700 : 400,
                      textDecoration: done ? 'line-through' : 'none',
                      opacity: done ? 0.65 : 1,
                    }}
                  >
                    <span style={{ color: '#8c8178', fontSize: '0.78rem' }}>
                      {formatEventTime(e.start_time)}
                    </span>{' '}
                    {e.title}
                  </span>
                );
              })
            )}
          </div>
        </div>
        <Space size={4}>
          {noSchedule && (
            <Button
              type="text"
              size="small"
              icon={<CalendarOutlined />}
              onClick={() => navigate('/schedule')}
              style={{ color: '#4f6d5c', fontFamily: 'var(--font-hand)', fontSize: '0.78rem' }}
            >
              去加日程
            </Button>
          )}
          {Object.keys(attributeChanges).length > 0 && (
            <Button
              type="text"
              size="small"
              icon={<AppstoreOutlined />}
              onClick={() => setDrawerOpen(true)}
              style={{ color: '#4f6d5c', fontFamily: 'var(--font-hand)', fontSize: '0.78rem' }}
            >
              详情
            </Button>
          )}
          <Button
            type="text"
            size="small"
            icon={<ReloadOutlined />}
            onClick={handleRestartDay}
            style={{ color: '#8c8178', fontFamily: 'var(--font-hand)', fontSize: '0.78rem' }}
          >
            重开
          </Button>
        </Space>
      </div>

      {/* 中间：对话主体 */}
      <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        <ChatDialog
          messages={messages}
          onSendMessage={handleSendMessage}
          onOptionSelect={handleOptionSelect}
          options={currentOptions}
          showRegretWarning={showRegretWarning && !drawerOpen}
          regretInfo={regretInfo}
          disabled={simulationLoading}
          loading={simulationLoading}
        />
      </div>

      {/* 预后悔干预警告卡片 */}
      {showIntervention && interventionData && (
        <div style={{
          margin: '0 16px 12px',
          padding: '16px',
          background: '#fff8e1',
          border: '2px solid #f9a825',
          borderRadius: '12px',
          boxShadow: '0 2px 8px rgba(249,168,37,0.2)',
          flexShrink: 0,
        }}>
          <div style={{ fontWeight: 'bold', color: '#e65100', marginBottom: 8 }}>
            ⚠️ 预后悔提醒
          </div>
          <div style={{ color: '#5d4037', marginBottom: 8 }}>
            该选择的历史后悔率为 <strong>{Math.round(interventionData.regret_rate * 100)}%</strong>
          </div>
          <div style={{ color: '#6d4c41', marginBottom: 12, fontSize: '0.9em' }}>
            {interventionData.main_reason}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Button
              size="small"
              onClick={async () => {
                if (interventionData.simulation_id) {
                  try {
                    await simulateApi.recordInterventionResponse(interventionData.simulation_id, 'accepted');
                  } catch { /* ignore */ }
                }
                setShowIntervention(false);
              }}
            >
              我已知晓，继续
            </Button>
            <Button
              size="small"
              type="primary"
              style={{ background: '#4f6d5c' }}
              onClick={async () => {
                if (interventionData.simulation_id) {
                  try {
                    await simulateApi.recordInterventionResponse(interventionData.simulation_id, 'changed_mind');
                  } catch { /* ignore */ }
                }
                setShowIntervention(false);
              }}
            >
              改变主意
            </Button>
            <Button
              size="small"
              type="text"
              onClick={async () => {
                if (interventionData.simulation_id) {
                  try {
                    await simulateApi.recordInterventionResponse(interventionData.simulation_id, 'ignored');
                  } catch { /* ignore */ }
                }
                setShowIntervention(false);
              }}
            >
              忽略
            </Button>
          </div>
        </div>
      )}

      {/* 一天结束操作栏 */}
      {dayCompleted && (
        <div
          style={{
            padding: '10px 16px',
            background: '#f4f7f2',
            borderTop: '1px solid #c4d4c0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 12,
            flexShrink: 0,
          }}
        >
          <span style={{ color: '#4f6d5c', fontFamily: 'var(--font-hand)', fontSize: '0.85rem' }}>
            ✓ 今日推演完毕
          </span>
          <Button
            onClick={() => navigate('/review')}
            size="small"
            style={{
              background: '#3a3a3a',
              color: '#fff',
              border: 'none',
              borderRadius: '20px',
              fontFamily: 'var(--font-hand)',
              fontSize: '0.85rem',
            }}
          >
            明天来复盘 →
          </Button>
          <Button
            onClick={handleRestartDay}
            size="small"
            type="text"
            style={{ color: '#8c8178', fontFamily: 'var(--font-hand)', fontSize: '0.78rem' }}
          >
            重新推演
          </Button>
        </div>
      )}

      {/* 侧边抽屉：属性面板 + 群体智慧 */}
      <Drawer
        title={
          <span style={{ fontFamily: 'var(--font-hand)', color: '#2b2b2b' }}>
            📊 推演详情
          </span>
        }
        placement="right"
        onClose={() => setDrawerOpen(false)}
        open={drawerOpen}
        width={320}
        styles={{
          body: { background: '#faf3e8', padding: 16 },
          header: { background: '#f5ead4', borderBottom: '1px dashed #d6c5a8' },
        }}
      >
        {Object.keys(attributeChanges).length > 0 && (
          <div style={{ marginBottom: 20 }}>
            <div
              style={{
                fontFamily: 'var(--font-hand)',
                fontSize: '0.85rem',
                color: '#2b2b2b',
                marginBottom: 10,
                fontWeight: 600,
              }}
            >
              本轮属性变化
            </div>
            <AttributePanel
              attributes={currentAttrs}
              changes={attributeChanges}
              compact
            />
          </div>
        )}

        {showWisdom && schedule?.schedule_id && (
          <div>
            <div
              style={{
                fontFamily: 'var(--font-hand)',
                fontSize: '0.85rem',
                color: '#2b2b2b',
                marginBottom: 10,
                fontWeight: 600,
              }}
            >
              群体智慧
            </div>
            <WisdomBoard
              key={wisdomRefreshKey}
              simulationId={schedule.schedule_id}
            />
          </div>
        )}
      </Drawer>

      {/* 预后悔提示弹窗 */}
      <Modal
        title={
          <span style={{ fontFamily: 'var(--font-hand)', color: '#c15b4e' }}>
            <WarningOutlined style={{ color: '#c15b4e' }} /> 预后悔提示
          </span>
        }
        open={showRegretWarning}
        onCancel={() => setShowRegretWarning(false)}
        styles={{
          content: {
            background: '#fefcf5',
            border: '1px solid #e0d3bb',
            borderRadius: '6px 20px 6px 20px',
            boxShadow: '0 8px 24px rgba(0,0,0,0.1)',
          },
          header: {
            background: '#fefcf5',
            borderBottom: '1px dashed #d6cdbc',
          },
        }}
        footer={[
          <Button
            key="ok"
            onClick={() => setShowRegretWarning(false)}
            style={{
              background: '#3a3a3a',
              color: '#fff',
              border: 'none',
              borderRadius: '20px',
              fontFamily: 'var(--font-hand)',
            }}
          >
            我知道了
          </Button>,
        ]}
      >
        {regretInfo && (
          <div style={{ fontFamily: 'var(--font-hand)' }}>
            <div
              style={{
                marginTop: 16,
                padding: '14px 16px',
                borderLeft: '3px solid #c15b4e',
                background: '#fdf5f2',
                borderRadius: '4px 14px 4px 14px',
                color: '#2b2b2b',
              }}
            >
              <div style={{ fontSize: '0.95rem', marginBottom: 8 }}>
                当前选项的历史后悔率为{' '}
                <span style={{ color: '#c15b4e', fontWeight: 700 }}>
                  {Math.round(regretInfo.regret_rate * 100)}%
                </span>
              </div>
              <p style={{ margin: '8px 0' }}>
                主要后悔原因：<span className="highlight">{regretInfo.main_reason}</span>
              </p>
              <p style={{ marginTop: 8, color: '#4f6d5c' }}>
                💡 你可以输入「不对，重新推演」让 AI 重新生成。
              </p>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default SimulatePage;
