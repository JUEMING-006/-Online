import React, { useEffect, useState, useCallback } from 'react';
import {
  Card,
  Form,
  Input,
  Button,
  message,
  List,
  Tag,
  Modal,
  Select,
  TimePicker,
  Popconfirm,
  Empty,
  Space,
} from 'antd';
import {
  CalendarOutlined,
  EditOutlined,
  DeleteOutlined,
  PlusOutlined,
  EnvironmentOutlined,
} from '@ant-design/icons';
import { scheduleApi } from '../services/api';
import dayjs, { Dayjs } from 'dayjs';

const { TextArea } = Input;

interface ParsedEvent {
  title: string;
  start_time?: string | null;
  end_time?: string | null;
  event_type: string;
  location?: string | null;
}

interface ScheduleData {
  schedule_id: string | null;
  date: string;
  parsed_events: ParsedEvent[];
  core_conflicts: any[];
}

interface EventFormValues {
  title: string;
  time_range?: [Dayjs, Dayjs];
  event_type?: string;
  location?: string;
}

// 便签卡片样式
const noteCardStyle: React.CSSProperties = {
  background: '#fefcf5',
  border: '1px solid #e0d3bb',
  borderRadius: '6px 20px 6px 20px',
  marginBottom: 24,
  boxShadow: '0 1px 2px rgba(80, 70, 50, 0.04)',
};

// 笔记本风格主按钮
const notebookPrimaryBtn: React.CSSProperties = {
  background: '#3a3a3a',
  border: '1px solid #2b2b2b',
  color: '#fff',
  borderRadius: 20,
  padding: '0 20px',
  fontFamily: 'var(--font-hand, "Kaiti", "STKaiti", "楷体", serif)',
};

// 虚线描边的次按钮（笔记本风格）
const notebookDashedBtn: React.CSSProperties = {
  background: '#fefcf5',
  border: '1px dashed #b8924b',
  color: '#5c534a',
  borderRadius: 20,
  padding: '0 16px',
  fontFamily: 'var(--font-hand, "Kaiti", "STKaiti", "楷体", serif)',
};

const EVENT_TYPE_OPTIONS = [
  { value: 'course', label: '📖 课程' },
  { value: 'exam', label: '📝 考试' },
  { value: 'meeting', label: '💼 会议' },
  { value: 'activity', label: '🎉 活动' },
  { value: 'general', label: '🗒️ 其他' },
];

const eventTypeStyle: Record<string, React.CSSProperties> = {
  course: { background: '#dfe7df', border: '1px solid #4f6d5c', color: '#4f6d5c' },
  class: { background: '#dfe7df', border: '1px solid #4f6d5c', color: '#4f6d5c' },
  meeting: { background: '#efe4ce', border: '1px solid #b8924b', color: '#8a6a30' },
  activity: { background: '#dfe7df', border: '1px solid #4f6d5c', color: '#4f6d5c' },
  exam: { background: '#f3dcd7', border: '1px solid #c15b4e', color: '#c15b4e' },
  general: { background: '#efe4ce', border: '1px solid #d6cdbc', color: '#5c534a' },
  free: { background: '#efe4ce', border: '1px solid #d6cdbc', color: '#5c534a' },
};

const formatTime = (raw?: string | null): string => {
  if (!raw) return '--:--';
  const d = dayjs(raw);
  return d.isValid() ? d.format('HH:mm') : '--:--';
};

const SchedulePage: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [parseLoading, setParseLoading] = useState(false);
  const [schedule, setSchedule] = useState<ScheduleData | null>(null);
  const [content, setContent] = useState('');
  const tomorrow = dayjs().add(1, 'day').format('YYYY-MM-DD');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [form] = Form.useForm<EventFormValues>();

  const fetchTomorrow = useCallback(async () => {
    setLoading(true);
    try {
      const res = await scheduleApi.getTomorrow();
      setSchedule(res.data);
    } catch (err) {
      message.error('获取明日日程失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTomorrow();
  }, [fetchTomorrow]);

  // 确保有 schedule_id；首次添加时若不存在则创建一个空日程
  const ensureScheduleId = async (): Promise<string | null> => {
    if (schedule?.schedule_id) return schedule.schedule_id;
    try {
      const res = await scheduleApi.upload('manual', tomorrow, '');
      const newId = res.data?.schedule_id ?? null;
      setSchedule({
        schedule_id: newId,
        date: tomorrow,
        parsed_events: res.data?.parsed_events ?? [],
        core_conflicts: res.data?.core_conflicts ?? [],
      });
      return newId;
    } catch (err) {
      message.error('初始化日程失败');
      return null;
    }
  };

  const handleParse = async () => {
    if (!content.trim()) {
      message.warning('请输入日程内容');
      return;
    }
    setParseLoading(true);
    try {
      const res = await scheduleApi.upload('text', tomorrow, content);
      setSchedule({
        schedule_id: res.data?.schedule_id ?? null,
        date: tomorrow,
        parsed_events: res.data?.parsed_events ?? [],
        core_conflicts: res.data?.core_conflicts ?? [],
      });
      setContent('');
      message.success('日程解析成功');
    } catch (err) {
      message.error('解析失败');
    } finally {
      setParseLoading(false);
    }
  };

  const openAddModal = async () => {
    const sid = await ensureScheduleId();
    if (!sid) return;
    setEditingIndex(null);
    form.resetFields();
    form.setFieldsValue({ event_type: 'general' });
    setModalOpen(true);
  };

  const openEditModal = (index: number, event: ParsedEvent) => {
    setEditingIndex(index);
    const start = event.start_time ? dayjs(event.start_time) : null;
    const end = event.end_time ? dayjs(event.end_time) : null;
    form.setFieldsValue({
      title: event.title,
      event_type: event.event_type || 'general',
      location: event.location ?? undefined,
      time_range:
        start && end && start.isValid() && end.isValid()
          ? [start, end]
          : undefined,
    });
    setModalOpen(true);
  };

  const handleDeleteEvent = async (index: number) => {
    if (!schedule?.schedule_id) return;
    try {
      const res = await scheduleApi.deleteEvent(schedule.schedule_id, index);
      setSchedule({
        ...schedule,
        parsed_events: res.data?.parsed_events ?? [],
      });
      message.success('事件已删除');
    } catch (err) {
      message.error('删除失败');
    }
  };

  const handleModalSubmit = async () => {
    try {
      const values = await form.validateFields();
      const sid = schedule?.schedule_id;
      if (!sid) {
        message.error('日程未初始化');
        return;
      }

      const [startDayjs, endDayjs] = values.time_range ?? [];
      const payload = {
        title: values.title,
        start_time: startDayjs?.isValid() ? startDayjs.format('HH:mm') : undefined,
        end_time: endDayjs?.isValid() ? endDayjs.format('HH:mm') : undefined,
        event_type: values.event_type || 'general',
        location: values.location || undefined,
      };

      if (editingIndex === null) {
        const res = await scheduleApi.addEvent(sid, payload);
        setSchedule({
          ...schedule!,
          parsed_events: res.data?.parsed_events ?? [],
        });
        message.success('事件已添加');
      } else {
        const res = await scheduleApi.updateEvent(sid, editingIndex, payload);
        setSchedule({
          ...schedule!,
          parsed_events: res.data?.parsed_events ?? [],
        });
        message.success('事件已更新');
      }
      setModalOpen(false);
      form.resetFields();
      setEditingIndex(null);
    } catch (err: any) {
      if (err?.errorFields) return; // 表单校验失败
      message.error('保存失败');
    }
  };

  const events = schedule?.parsed_events ?? [];

  return (
    <div>
      <style>{`
        .schedule-page-title {
          font-family: var(--font-hand, "Kaiti", "STKaiti", "楷体", serif);
          font-size: 26px;
          color: var(--ink, #2b2b2b);
          padding-bottom: 10px;
          margin-bottom: 24px;
          border-bottom: 1px dashed var(--border-paper, #d6cdbc);
          letter-spacing: 1px;
        }
        .schedule-card .ant-card-head {
          background: transparent;
          border-bottom: 1px dashed #e0d3bb;
          font-family: var(--font-hand, "Kaiti", "STKaiti", "楷体", serif);
          color: var(--ink, #2b2b2b);
        }
        .schedule-card .ant-card-head-title {
          font-family: var(--font-hand, "Kaiti", "STKaiti", "楷体", serif);
          font-weight: 600;
        }
        .schedule-card .ant-list-bordered {
          border: 1px dashed #e0d3bb;
          border-radius: 8px;
          background: #fefcf5;
        }
        .schedule-card .ant-list-header {
          border-bottom: 1px dashed #e0d3bb;
          background: transparent;
          font-family: var(--font-hand, "Kaiti", "STKaiti", "楷体", serif);
        }
        .schedule-event-item {
          border-bottom: 1px dotted #d6cdbc !important;
        }
        .schedule-event-item:last-child {
          border-bottom: none !important;
        }
        .schedule-event-action-btn {
          color: #8c8178 !important;
        }
        .schedule-event-action-btn:hover {
          color: #b8924b !important;
        }
        .schedule-event-action-btn.danger:hover {
          color: #c15b4e !important;
        }
        .schedule-empty {
          padding: 24px 12px;
        }
        .schedule-empty .ant-empty-description {
          color: #8c8178;
          font-family: var(--font-hand, "Kaiti", "STKaiti", "楷体", serif);
        }
        .schedule-modal .ant-modal-content {
          background: #fefcf5;
          border: 1px solid #e0d3bb;
          border-radius: 12px;
          box-shadow: 0 4px 18px rgba(80, 70, 50, 0.12);
        }
        .schedule-modal .ant-modal-header {
          background: transparent;
          border-bottom: 1px dashed #d6cdbc;
        }
        .schedule-modal .ant-modal-title {
          font-family: var(--font-hand, "Kaiti", "STKaiti", "楷体", serif);
          color: var(--ink, #2b2b2b);
        }
        .schedule-modal .ant-form-item-label > label {
          color: #5c534a;
          font-family: var(--font-hand, "Kaiti", "STKaiti", "楷体", serif);
        }
        .schedule-modal .ant-input,
        .schedule-modal .ant-picker,
        .schedule-modal .ant-select-selector {
          background: #fefcf5 !important;
          border: 1px dashed #d6cdbc !important;
          border-radius: 8px !important;
          color: var(--ink, #2b2b2b);
        }
        @media (max-width: 768px) {
          .schedule-page-title {
            font-size: 20px !important;
            margin-bottom: 12px !important;
          }
          .schedule-card {
            margin-bottom: 12px !important;
          }
          .schedule-card .ant-card-body {
            padding: 12px !important;
          }
          .schedule-card .ant-card-head {
            padding: 0 12px !important;
            min-height: 40px !important;
          }
          .schedule-event-item {
            flex-wrap: wrap !important;
            gap: 4px !important;
          }
        }
      `}</style>

      <h1 className="schedule-page-title">📅 日程上传</h1>

      <Card className="schedule-card" title="输入明日行程" style={noteCardStyle}>
        <p
          style={{
            color: '#8c8178',
            marginBottom: 16,
            fontFamily: 'var(--font-hand, "Kaiti", "STKaiti", "楷体", serif)',
          }}
        >
          日期：{tomorrow}（明天）
        </p>

        <Form layout="vertical">
          <Form.Item label={<span style={{ color: '#5c534a' }}>日程内容</span>}>
            <TextArea
              rows={4}
              placeholder="例如：明天早八高数，下午3点导师会，晚上社团聚餐，后天有考试"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              style={{
                background: '#fefcf5',
                border: '1px dashed #d6cdbc',
                borderRadius: 8,
                color: 'var(--ink, #2b2b2b)',
              }}
            />
          </Form.Item>

          <Form.Item>
            <Button
              type="primary"
              icon={<CalendarOutlined />}
              loading={parseLoading}
              onClick={handleParse}
              style={notebookPrimaryBtn}
            >
              解析日程
            </Button>
          </Form.Item>
        </Form>
      </Card>

      <Card
        className="schedule-card"
        title="明日事件列表"
        style={noteCardStyle}
        loading={loading}
        extra={
          <Button
            icon={<PlusOutlined />}
            onClick={openAddModal}
            style={notebookDashedBtn}
          >
            添加事件
          </Button>
        }
      >
        {events.length === 0 ? (
          <Empty
            className="schedule-empty"
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="暂无明日日程，请添加日程或输入文本解析"
          />
        ) : (
          <List
            dataSource={events}
            renderItem={(event, index) => (
              <List.Item
                className="schedule-event-item"
                actions={[
                  <Button
                    key="edit"
                    type="text"
                    className="schedule-event-action-btn"
                    icon={<EditOutlined />}
                    onClick={() => openEditModal(index, event)}
                  />,
                  <Popconfirm
                    key="delete"
                    title="确定删除这个事件？"
                    okText="删除"
                    cancelText="取消"
                    onConfirm={() => handleDeleteEvent(index)}
                  >
                    <Button
                      type="text"
                      danger
                      className="schedule-event-action-btn danger"
                      icon={<DeleteOutlined />}
                    />
                  </Popconfirm>,
                ]}
              >
                <List.Item.Meta
                  avatar={
                    <Tag
                      style={{
                        ...(eventTypeStyle[event.event_type] || eventTypeStyle.general),
                        borderRadius: 10,
                      }}
                    >
                      {event.event_type}
                    </Tag>
                  }
                  title={
                    <span style={{ color: '#2b2b2b', fontWeight: 600 }}>
                      {event.title}
                    </span>
                  }
                  description={
                    <Space size={12} wrap>
                      <span
                        style={{
                          color: '#8c8178',
                          fontFamily:
                            'var(--font-hand, "Kaiti", "STKaiti", "楷体", serif)',
                        }}
                      >
                        🕒 {formatTime(event.start_time)} - {formatTime(event.end_time)}
                      </span>
                      {event.location && (
                        <span style={{ color: '#5c534a' }}>
                          <EnvironmentOutlined /> {event.location}
                        </span>
                      )}
                    </Space>
                  }
                />
              </List.Item>
            )}
          />
        )}
      </Card>

      {schedule?.core_conflicts && schedule.core_conflicts.length > 0 && (
        <Card
          className="schedule-card"
          title="⚠️ 识别到的抉择点"
          style={noteCardStyle}
        >
          <List
            dataSource={schedule.core_conflicts}
            renderItem={(conflict: any) => (
              <List.Item className="schedule-event-item">
                <div>
                  <p>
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
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {conflict.options?.map((opt: string, i: number) => (
                      <Tag
                        key={i}
                        style={{
                          background: i === 0 ? '#dfe7df' : '#efe4ce',
                          border:
                            i === 0
                              ? '1px solid #4f6d5c'
                              : '1px solid #d6cdbc',
                          color: i === 0 ? '#4f6d5c' : '#5c534a',
                          borderRadius: 10,
                        }}
                      >
                        {opt}
                      </Tag>
                    ))}
                  </div>
                </div>
              </List.Item>
            )}
          />
        </Card>
      )}

      <Modal
        className="schedule-modal"
        title={editingIndex === null ? '添加事件' : '编辑事件'}
        open={modalOpen}
        onCancel={() => {
          setModalOpen(false);
          form.resetFields();
          setEditingIndex(null);
        }}
        onOk={handleModalSubmit}
        okText="保存"
        cancelText="取消"
        okButtonProps={{ style: notebookPrimaryBtn }}
        cancelButtonProps={{ style: notebookDashedBtn }}
        destroyOnClose
      >
        <Form form={form} layout="vertical" preserve={false}>
          <Form.Item
            name="title"
            label="标题"
            rules={[{ required: true, message: '请输入事件标题' }]}
          >
            <Input placeholder="例如：高等数学" />
          </Form.Item>

          <Form.Item name="time_range" label="时间段">
            <TimePicker.RangePicker
              format="HH:mm"
              minuteStep={5}
              style={{ width: '100%' }}
              placeholder={['开始时间', '结束时间']}
            />
          </Form.Item>

          <Form.Item name="event_type" label="类型">
            <Select options={EVENT_TYPE_OPTIONS} placeholder="选择事件类型" />
          </Form.Item>

          <Form.Item name="location" label="地点">
            <Input
              prefix={<EnvironmentOutlined style={{ color: '#b8924b' }} />}
              placeholder="可选，例如：三教 301"
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default SchedulePage;
