import React, { useState } from 'react';
import { Card, Input, Button, Upload, message, List, Tag, Space, Divider } from 'antd';
import { CalendarOutlined, EditOutlined, CameraOutlined, ClockCircleOutlined } from '@ant-design/icons';
import type { UploadProps } from 'antd';
import dayjs from 'dayjs';
import { scheduleApi } from '../../services/api';

const { TextArea } = Input;

interface ParsedEvent {
  title: string;
  start_time: string;
  end_time: string;
  event_type: string;
  location?: string;
}

interface CoreConflict {
  description: string;
  options: string[];
}

interface ScheduleInputProps {
  date?: string;
  onParsed?: (events: ParsedEvent[], conflicts: CoreConflict[]) => void;
  onEditEvent?: (index: number, event: ParsedEvent) => void;
  initialContent?: string;
}

const ScheduleInput: React.FC<ScheduleInputProps> = ({
  date = dayjs().add(1, 'day').format('YYYY-MM-DD'),
  onParsed,
  onEditEvent,
  initialContent = ''
}) => {
  const [content, setContent] = useState(initialContent);
  const [loading, setLoading] = useState(false);
  const [parsedEvents, setParsedEvents] = useState<ParsedEvent[]>([]);
  const [conflicts, setConflicts] = useState<CoreConflict[]>([]);
  const [editableEvents, setEditableEvents] = useState<ParsedEvent[]>([]);

  const parseContent = async (text: string) => {
    if (!text.trim()) {
      message.warning('请输入日程内容');
      return;
    }
    setLoading(true);
    try {
      const res = await scheduleApi.upload('text', date, text);
      const events: ParsedEvent[] = res.data.parsed_events || [];
      const evts: CoreConflict[] = res.data.core_conflicts || [];
      setParsedEvents(events);
      setEditableEvents([...events]);
      setConflicts(evts);
      if (onParsed) {
        onParsed(events, evts);
      }
      message.success(`成功解析 ${events.length} 个事件`);
    } catch (err: any) {
      message.error('解析失败：' + (err?.response?.data?.detail || err?.message || '未知错误'));
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = () => {
    parseContent(content);
  };

  const handleExampleClick = (example: string) => {
    setContent(example);
  };

  const uploadProps: UploadProps = {
    name: 'file',
    multiple: false,
    beforeUpload: (file) => {
      const isImage = file.type.startsWith('image/');
      if (!isImage) {
        message.error('只能上传图片文件！');
        return false;
      }

      message.info('OCR识别中，请稍候...');
      // Simulate OCR
      setTimeout(() => {
        setContent('明天早八高数，下午三点导师会，晚上社团聚餐，后天有考试');
        parseContent('明天早八高数，下午三点导师会，晚上社团聚餐，后天有考试');
      }, 2000);

      return false;
    },
    showUploadList: false
  };

  // 事件类型徽标 —— 使用纸色调色板
  const eventTypeStyle: Record<string, React.CSSProperties> = {
    class: { background: '#dfe7df', border: '1px solid #4f6d5c', color: '#4f6d5c' },
    meeting: { background: '#efe4ce', border: '1px solid #b8924b', color: '#8a6a30' },
    activity: { background: '#dfe7df', border: '1px solid #4f6d5c', color: '#4f6d5c' },
    exam: { background: '#f3dcd7', border: '1px solid #c15b4e', color: '#c15b4e' },
    free: { background: '#efe4ce', border: '1px solid #d6cdbc', color: '#5c534a' },
  };

  const examples = [
    '明天早八高数，下午3点导师会，晚上社团聚餐，后天有考试',
    '上午没课，下午两点图书馆自习，晚上健身房运动',
    '明天满课，晚上的生日聚会要不要去？'
  ];

  // 笔记本风格按钮
  const primaryBtnStyle: React.CSSProperties = {
    background: '#3a3a3a',
    border: '1px solid #2b2b2b',
    color: '#fff',
    borderRadius: 20,
    padding: '0 18px',
    fontFamily: 'var(--font-hand, "Kaiti", "STKaiti", "楷体", serif)',
  };

  const ocrBtnStyle: React.CSSProperties = {
    background: '#f7f1e5',
    border: '1px solid #c4b393',
    color: '#5c534a',
    borderRadius: 20,
    padding: '0 18px',
    fontFamily: 'var(--font-hand, "Kaiti", "STKaiti", "楷体", serif)',
  };

  return (
    <div className="schedule-input-wrapper">
      <style>{`
        .schedule-input-wrapper {
          position: relative;
          padding: 22px 18px 18px;
          background: #fefcf5;
          border: 1px solid #e0d3bb;
          border-radius: 6px 20px 6px 20px;
          box-shadow: 0 1px 2px rgba(80, 70, 50, 0.04);
        }
        .schedule-input-tag {
          position: absolute;
          top: -10px;
          left: 14px;
          background: #fefcf5;
          padding: 0 8px;
          font-size: 0.65rem;
          color: #8c8178;
          font-family: var(--font-hand, "Kaiti", "STKaiti", "楷体", serif);
          letter-spacing: 1px;
        }
        .schedule-input-wrapper .ant-input,
        .schedule-input-wrapper textarea.ant-input {
          background: #fefcf5 !important;
          border: 1px dashed #d6cdbc !important;
          border-radius: 8px !important;
          color: var(--ink, #2b2b2b);
        }
        .schedule-input-wrapper .ant-input::placeholder,
        .schedule-input-wrapper textarea.ant-input::placeholder {
          color: #8c8178 !important;
        }
        .schedule-input-wrapper .ant-input:focus,
        .schedule-input-wrapper .ant-input-focused,
        .schedule-input-wrapper textarea.ant-input:focus {
          border-color: #b8924b !important;
          box-shadow: 0 0 0 2px rgba(184, 146, 75, 0.15) !important;
        }
        .schedule-input-wrapper .ant-divider-plain.ant-divider-with-text {
          color: #8c8178;
          font-family: var(--font-hand, "Kaiti", "STKaiti", "楷体", serif);
          border-color: #d6cdbc;
        }
        .schedule-input-wrapper .ant-divider-plain.ant-divider-with-text::before,
        .schedule-input-wrapper .ant-divider-plain.ant-divider-with-text::after {
          border-block-start-color: #d6cdbc;
          border-block-start-style: dashed;
        }
        .example-tag {
          background: #efe4ce !important;
          border: 1px solid #d6cdbc !important;
          border-radius: 10px !important;
          color: #5c534a !important;
          padding: 4px 10px !important;
          cursor: pointer;
          font-family: var(--font-hand, "Kaiti", "STKaiti", "楷体", serif);
          transition: background 0.18s ease;
        }
        .example-tag:hover {
          background: #e8dbbe !important;
        }
        .schedule-input-event-list .ant-list-item {
          border-bottom: 1px dotted #d6cdbc !important;
        }
        .schedule-input-event-list .ant-list-item:last-child {
          border-bottom: none !important;
        }
        .schedule-input-event-list .ant-list-header {
          border-bottom: 1px dashed #d6cdbc;
          color: #5c534a;
          font-family: var(--font-hand, "Kaiti", "STKaiti", "楷体", serif);
        }
        .schedule-event-time {
          color: #8c8178;
          font-family: var(--font-hand, "Kaiti", "STKaiti", "楷体", serif);
        }
        .schedule-event-title {
          color: #2b2b2b;
          font-weight: 600;
        }
        .conflict-card {
          margin-top: 16px;
          background: #fefcf5;
          border: 1px dashed #d6cdbc;
          border-radius: 8px;
        }
        .conflict-card .ant-card-head {
          background: transparent;
          border-bottom: 1px dashed #d6cdbc;
          color: var(--accent-red, #c15b4e);
          font-family: var(--font-hand, "Kaiti", "STKaiti", "楷体", serif);
        }
        @media (max-width: 768px) {
          .schedule-input-wrapper { padding: 20px 12px 12px; }
          .schedule-input-actions { width: 100%; }
          .schedule-input-actions .ant-btn { flex: 1; min-width: calc(50% - 4px); }
          .schedule-input-actions .ant-upload { flex: 1; min-width: calc(50% - 4px); }
          .schedule-input-actions .ant-upload .ant-btn { width: 100%; }
        }
      `}</style>

      <span className="schedule-input-tag">📅 日程输入</span>

      {/* Date Display */}
      <div
        style={{
          marginBottom: 16,
          padding: '8px 12px',
          background: '#f7f1e5',
          border: '1px dashed #d6cdbc',
          borderRadius: 8,
          color: '#5c534a',
          fontFamily: 'var(--font-hand, "Kaiti", "STKaiti", "楷体", serif)',
        }}
      >
        <Space>
          <CalendarOutlined style={{ color: '#b8924b' }} />
          <span>日期：{dayjs(date).format('YYYY-MM-DD')}（明天）</span>
        </Space>
      </div>

      {/* Input Options */}
      <Space direction="vertical" style={{ width: '100%' }}>
        <TextArea
          rows={3}
          placeholder="输入明天的行程，例如：早八高数，下午3点导师会，晚上社团聚餐"
          value={content}
          onChange={e => setContent(e.target.value)}
        />

        <div className="schedule-input-actions" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Button
            icon={<CalendarOutlined />}
            onClick={handleSubmit}
            loading={loading}
            style={primaryBtnStyle}
          >
            解析日程
          </Button>

          <Upload {...uploadProps}>
            <Button icon={<CameraOutlined />} style={ocrBtnStyle}>
              OCR识别
            </Button>
          </Upload>
        </div>

        {/* Examples */}
        <Divider plain style={{ margin: '12px 0' }}>或使用示例</Divider>
        <Space wrap>
          {examples.map((ex, idx) => (
            <Tag
              key={idx}
              className="example-tag"
              onClick={() => handleExampleClick(ex)}
            >
              {ex.length > 15 ? ex.substring(0, 15) + '...' : ex}
            </Tag>
          ))}
        </Space>
      </Space>

      {/* Parsed Events */}
      {parsedEvents.length > 0 && (
        <>
          <Divider plain style={{ margin: '16px 0', color: '#5c534a' }}>解析结果</Divider>

          <List
            className="schedule-input-event-list"
            size="small"
            header={<strong>事件列表 ({parsedEvents.length})</strong>}
            dataSource={editableEvents}
            renderItem={(item, index) => (
              <List.Item
                actions={[
                  <EditOutlined
                    key="edit"
                    style={{ color: '#8c8178', cursor: 'pointer' }}
                    onClick={() => {
                      if (onEditEvent) {
                        onEditEvent(index, item);
                      } else {
                        message.info('请在日程页中进行编辑');
                      }
                    }}
                  />
                ]}
              >
                <List.Item.Meta
                  avatar={
                    <Tag
                      style={{
                        ...(eventTypeStyle[item.event_type] || eventTypeStyle.free),
                        borderRadius: 10,
                      }}
                    >
                      {item.event_type === 'class' && '📖'}
                      {item.event_type === 'meeting' && '💼'}
                      {item.event_type === 'activity' && '🎉'}
                      {item.event_type === 'exam' && '📝'}
                      {item.event_type === 'free' && '🆓'}
                    </Tag>
                  }
                  title={<span className="schedule-event-title">{item.title}</span>}
                  description={
                    <span className="schedule-event-time" style={{ fontSize: 12 }}>
                      <ClockCircleOutlined />{' '}
                      {dayjs(item.start_time).format('HH:mm')} - {dayjs(item.end_time).format('HH:mm')}
                    </span>
                  }
                />
              </List.Item>
            )}
          />

          {/* Conflicts */}
          {conflicts.length > 0 && (
            <Card size="small" className="conflict-card" title="⚠️ 识别到的抉择点">
              {conflicts.map((conflict, idx) => (
                <div key={idx} style={{ marginBottom: 12 }}>
                  <p style={{ marginBottom: 8 }}>
                    <span
                      className="highlight"
                      style={{
                        background: 'rgba(200,180,120,0.2)',
                        padding: '0 4px',
                        borderRadius: 3,
                        color: 'var(--accent-red, #c15b4e)',
                        fontWeight: 600,
                      }}
                    >
                      {conflict.description}
                    </span>
                  </p>
                  <Space wrap>
                    {conflict.options.map((opt, i) => (
                      <Tag
                        key={i}
                        style={{
                          background: i === 0 ? '#dfe7df' : '#efe4ce',
                          border: i === 0 ? '1px solid #4f6d5c' : '1px solid #d6cdbc',
                          color: i === 0 ? '#4f6d5c' : '#5c534a',
                          borderRadius: 10,
                          padding: '2px 10px',
                        }}
                      >
                        {opt}
                      </Tag>
                    ))}
                  </Space>
                </div>
              ))}
            </Card>
          )}
        </>
      )}
    </div>
  );
};

export default ScheduleInput;
