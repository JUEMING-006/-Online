import React, { useState, useEffect, useRef } from 'react';
import { Spin, Space, Input } from 'antd';
import { RobotOutlined, SendOutlined, WarningOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';

const { TextArea } = Input;

export interface Message {
  id: string;
  type: 'system' | 'user' | 'ai';
  content: string;
  confidence?: 'high' | 'medium' | 'low';
  timestamp: Date;
  attributeChanges?: Record<string, number>;
}

export interface OptionItem {
  text: string;
  hint?: string;
}

interface ChatDialogProps {
  messages: Message[];
  onSendMessage: (message: string) => void;
  onOptionSelect?: (option: string) => void;
  onChangeChoice?: () => void;
  options?: Array<string | OptionItem>;
  currentChoice?: string;
  showRegretWarning?: boolean;
  regretInfo?: {
    regret_rate: number;
    main_reason: string;
  };
  disabled?: boolean;
  loading?: boolean;
}

// 高风险关键词：用于自动给选项打 risky 标签
const RISKY_KEYWORDS = ['熬夜', '通宵', '放弃', '逃课', '翘课', '冒险', '风险', '赌', '冲动'];
// 安全关键词：用于自动给选项打 safe 标签
const SAFE_KEYWORDS = ['复习', '休息', '规划', '准备', '稳', '保守', '按时', '健康'];

const classifyOption = (text: string): 'risky' | 'safe' | '' => {
  if (RISKY_KEYWORDS.some(k => text.includes(k))) return 'risky';
  if (SAFE_KEYWORDS.some(k => text.includes(k))) return 'safe';
  return '';
};

// 角色标签的墨色与文案
const getRoleLabel = (type: Message['type']) => {
  if (type === 'user') return { text: '我：', color: '#5c534a' };
  if (type === 'ai') return { text: '预演师：', color: '#3a4f63' };
  return { text: '系统：', color: '#c15b4e' };
};

const ChatDialog: React.FC<ChatDialogProps> = ({
  messages,
  onSendMessage,
  onOptionSelect,
  options = [],
  currentChoice,
  showRegretWarning = false,
  regretInfo,
  disabled = false,
  loading = false
}) => {
  const [inputValue, setInputValue] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<any>(null);
  const isFirstRender = useRef(true);

  useEffect(() => {
    // 首次渲染时不自动滚动（保持页面在顶部）
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    // 新消息时自动滚到对话区域底部
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = () => {
    if (inputValue.trim() && !disabled) {
      onSendMessage(inputValue.trim());
      setInputValue('');
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const renderAttributeTag = (key: string, value: number) => {
    const positive = value > 0;
    const neutral = value === 0;
    const icon =
      key === 'academic' ? '📖'
        : key === 'social' ? '🤝'
        : key === 'energy' ? '🔋'
        : key === 'wealth' ? '💰'
        : key === 'deviation' ? '🧭'
        : key === 'emotion' ? '😊'
        : '·';
    const color = neutral ? '#5a4a32' : positive ? '#2b4b33' : '#8a3c30';
    return (
      <span
        key={key}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 3,
          color,
          fontSize: 12,
          fontFamily: 'var(--font-hand, "Kaiti", "KaiTi", serif)',
          marginRight: 8
        }}
      >
        <span>{icon}</span>
        <span>{positive ? `+${value}` : value}</span>
      </span>
    );
  };

  // 辅助函数：渲染带推测标记的叙事文本
  const renderNarrativeWithMarks = (text: string) => {
    if (!text) return null;
    const sentences = text.split(/(?<=[。！？\n])/);
    return sentences.map((sentence, idx) => {
      if (sentence.includes('[推测]')) {
        return (
          <span key={idx} style={{ color: '#999', fontStyle: 'italic' }}>
            {sentence.replace('[推测]', '')}
            <sup style={{ fontSize: '10px', color: '#faad14' }}>推测</sup>
          </span>
        );
      }
      return <span key={idx}>{sentence}</span>;
    });
  };

  // 横线笔记书写风格：每条消息一段文字，铺满整行，写在横线上
  const renderMessage = (msg: Message) => {
    const role = getRoleLabel(msg.type);

    return (
      <div
        key={msg.id}
        className="note-line-message"
        style={{
          width: '100%',
          padding: '0 4px',
          marginBottom: 12,
          lineHeight: '28px',
          fontFamily: '"KaiTi", "STKaiti", "楷体", serif',
          color: '#2b2b2b',
          fontSize: 15,
          border: 'none',
          background: 'transparent',
          boxShadow: 'none',
          borderRadius: 0,
          wordBreak: 'break-word',
          whiteSpace: 'pre-wrap',
          position: 'relative',
          animation: 'fadeIn 0.3s ease'
        }}
      >
        {/* 低置信度小标记 */}
        {msg.confidence === 'low' && (
          <span
            style={{
              color: '#8a6a2c',
              fontSize: '0.75rem',
              marginRight: 6,
              fontFamily: '"KaiTi", "STKaiti", "楷体", serif'
            }}
          >
            <WarningOutlined /> [推测]
          </span>
        )}

        {/* 角色标识 —— 与正文连续书写，不换行 */}
        <span
          style={{
            color: role.color,
            fontSize: '0.75rem',
            marginRight: 2,
            fontFamily: '"KaiTi", "STKaiti", "楷体", serif'
          }}
        >
          {role.text}
        </span>

        {/* 正文：AI 消息支持 [推测] 标记渲染 */}
        <span>
          {msg.type === 'ai' ? renderNarrativeWithMarks(msg.content) : msg.content}
        </span>

        {/* 属性变化：紧跟正文行内显示，不破坏横线感 */}
        {msg.attributeChanges && (
          <span style={{ marginLeft: 8 }}>
            {Object.entries(msg.attributeChanges).map(([k, v]) => renderAttributeTag(k, v))}
          </span>
        )}

        {/* 时间戳：右下角，极小极淡 */}
        <span
          style={{
            display: 'block',
            textAlign: 'right',
            fontSize: 10,
            color: '#a89a7e',
            opacity: 0.7,
            lineHeight: '14px',
            marginTop: -4,
            fontFamily: '"KaiTi", "STKaiti", "楷体", serif'
          }}
        >
          {dayjs(msg.timestamp).format('HH:mm')}
        </span>
      </div>
    );
  };

  return (
    <div
      className="chat-dialog-container"
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        background: '#faf3e8',
        overflow: 'hidden'
      }}
    >
      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(2px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        .chat-dialog-container .choice-btn {
          display: flex;
          align-items: center;
          gap: 12px;
          width: 100%;
          text-align: left;
          padding: 10px 14px;
          background: #fffef9;
          border: 1px solid #dacfb8;
          border-radius: 6px 20px 6px 20px;
          color: #2b2b2b;
          font-family: "KaiTi", "STKaiti", "楷体", serif;
          font-size: 14px;
          line-height: 1.6;
          cursor: pointer;
          margin-bottom: 8px;
          transition: transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease;
        }
        .chat-dialog-container .choice-btn:last-child {
          margin-bottom: 0;
        }
        .chat-dialog-container .choice-btn:hover {
          transform: translateY(-1px);
          box-shadow: 0 4px 10px rgba(60, 45, 20, 0.1);
        }
        .chat-dialog-container .choice-btn.risky {
          border-color: #c15b4e;
          background: #fdf2ee;
        }
        .chat-dialog-container .choice-btn.safe {
          border-color: #6f8f6a;
          background: #f1f6ed;
        }
        .chat-dialog-container .choice-letter {
          width: 28px;
          height: 28px;
          flex-shrink: 0;
          border-radius: 50%;
          background: #efe4ce;
          color: #5a4a32;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          font-weight: 700;
          font-family: "KaiTi", "STKaiti", "楷体", serif;
          border: 1px solid #d9c9a8;
        }
        .chat-dialog-container .regret-card {
          width: 100%;
          margin-top: 16px;
          background: #fef9ef;
          border: 2px solid #b89b74;
          border-radius: 2px 20px 2px 20px;
          padding: 12px 16px;
          font-family: "KaiTi", "STKaiti", "楷体", serif;
          color: #4a3a22;
          transform: rotate(-0.4deg);
          box-shadow: 0 3px 8px rgba(60, 45, 20, 0.08);
          box-sizing: border-box;
        }
        .chat-dialog-container .send-btn {
          background: #3a3a3a;
          color: #fff;
          border: none;
          border-radius: 20px;
          padding: 0 18px;
          height: 36px;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          transition: background 0.15s ease, transform 0.15s ease;
        }
        .chat-dialog-container .send-btn:hover:not(:disabled) {
          background: #1f1f1f;
          transform: translateY(-1px);
        }
        .chat-dialog-container .send-btn:disabled {
          background: #b8b8b8;
          cursor: not-allowed;
        }
        .chat-dialog-container .chat-textarea.ant-input,
        .chat-dialog-container .chat-textarea .ant-input {
          background: #fefcf5 !important;
          border: 1px dashed #d6cdbc !important;
          border-radius: 8px !important;
          font-family: "KaiTi", "STKaiti", "楷体", serif !important;
          color: #2b2b2b !important;
          resize: none;
        }
        .chat-dialog-container .chat-textarea.ant-input:focus,
        .chat-dialog-container .chat-textarea .ant-input:focus {
          border-color: #b89b74 !important;
          box-shadow: 0 0 0 2px rgba(184, 155, 116, 0.15) !important;
        }
        @media (max-width: 768px) {
          .chat-messages-area { padding: 12px !important; }
          .chat-input-area {
            padding: 8px 12px !important;
            padding-bottom: calc(8px + env(safe-area-inset-bottom, 0px)) !important;
          }
        }
      `}</style>

      {/* Header */}
      <div
        style={{
          padding: '10px 16px',
          borderBottom: '1px solid #e0d3bb',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: '#f5ead4',
          flexShrink: 0
        }}
      >
        <Space>
          <RobotOutlined style={{ fontSize: 18, color: '#3a4f63' }} />
          <span
            style={{
              fontWeight: 700,
              fontFamily: '"KaiTi", "STKaiti", "楷体", serif',
              color: '#2b2b2b',
              letterSpacing: 1,
              fontSize: '0.9rem'
            }}
          >
            推演笔记
          </span>
        </Space>
        {loading && <Spin size="small" />}
      </div>

      {/* Messages Area —— 横线笔记本写作区，可滚动 */}
      <div
        ref={messagesContainerRef}
        className="chat-messages-area"
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: 16,
          background: '#faf3e8',
          backgroundImage:
            'repeating-linear-gradient(transparent, transparent 27px, rgba(180, 160, 130, 0.25) 28px)'
        }}
      >
        {messages.map(renderMessage)}

        {/* LLM 生成的快捷选项 —— 紧贴在最新一条消息下方，随推演动态变化 */}
        {options.length > 0 && (
          <div style={{ marginTop: 16 }}>
            <div
              style={{
                marginBottom: 10,
                color: '#5a4a32',
                fontSize: 13,
                fontFamily: '"KaiTi", "STKaiti", "楷体", serif',
                letterSpacing: 1,
                display: 'flex',
                alignItems: 'center',
                gap: 8
              }}
            >
              <span>✎ 接下来你打算怎么做？</span>
              <span style={{ color: '#a89a7e', fontSize: 11, opacity: 0.8 }}>
                （点选项或下方自由输入）
              </span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {options.map((opt, idx) => {
                const optText = typeof opt === 'string' ? opt : opt.text;
                const optHint = typeof opt === 'string' ? '' : (opt.hint || '');
                const cls = classifyOption(optText);
                const letter = String.fromCharCode(65 + idx);
                return (
                  <button
                    key={`${idx}-${optText}`}
                    type="button"
                    onClick={() => onOptionSelect?.(optText)}
                    className={`choice-btn ${cls}`.trim()}
                    disabled={disabled}
                  >
                    <span className="choice-letter">{letter}</span>
                    <span style={{ flex: 1 }}>
                      <span>{optText}</span>
                      {optHint && (
                        <span
                          style={{
                            display: 'block',
                            fontSize: 11,
                            color: cls === 'risky' ? '#c15b4e' : cls === 'safe' ? '#6f8f6a' : '#8c8178',
                            marginTop: 2,
                            fontStyle: 'italic',
                          }}
                        >
                          {optHint}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Current choice indicator */}
        {currentChoice && (
          <div style={{ marginTop: 16 }}>
            <span
              style={{
                display: 'inline-block',
                background: '#dce9dd',
                color: '#2b4b33',
                border: '1px solid #a9c2ad',
                padding: '4px 12px',
                borderRadius: '4px 14px 4px 14px',
                fontSize: 14,
                fontFamily: '"KaiTi", "STKaiti", "楷体", serif'
              }}
            >
              ✓ 已选择：{currentChoice}
            </span>
          </div>
        )}

        {/* Regret warning - 撕纸便签风格（全宽） */}
        {showRegretWarning && regretInfo && (
          <div className="regret-card">
            <div style={{ fontWeight: 700, color: '#c15b4e', marginBottom: 8, fontSize: 15 }}>
              <WarningOutlined /> 预后悔警告
            </div>
            <p style={{ margin: 0, lineHeight: 1.7 }}>
              当前选项历史后悔率：
              <strong style={{ color: '#c15b4e' }}>
                {Math.round(regretInfo.regret_rate * 100)}%
              </strong>
            </p>
            <p style={{ margin: '8px 0 0', color: '#6b5a3a', lineHeight: 1.7 }}>
              主要原因：{regretInfo.main_reason}
            </p>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input Area - 固定在底部 */}
      <div
        className="chat-input-area"
        style={{
          padding: '12px 16px',
          paddingBottom: 'calc(12px + env(safe-area-inset-bottom, 0px))',
          borderTop: '1px dashed #d6c5a8',
          background: '#f5ead4',
          flexShrink: 0
        }}
      >
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
          <TextArea
            ref={inputRef}
            className="chat-textarea"
            value={inputValue}
            onChange={e => setInputValue(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder={disabled ? '推演中...' : '输入你的想法，或选择上方选项...'}
            autoSize={{ minRows: 1, maxRows: 3 }}
            disabled={disabled}
            style={{ flex: 1 }}
          />
          <button
            type="button"
            className="send-btn"
            onClick={handleSend}
            disabled={disabled || !inputValue.trim()}
          >
            <SendOutlined />
            <span style={{ fontFamily: '"KaiTi", "STKaiti", "楷体", serif' }}>发送</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default ChatDialog;
