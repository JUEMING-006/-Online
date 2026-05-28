import React, { useEffect, useRef, useState } from 'react';
import { Card, Row, Col, Statistic, Tag, Progress, Button, Modal, Space, List, Divider, Badge } from 'antd';
import {
  BookOutlined,
  TeamOutlined,
  ThunderboltOutlined,
  WalletOutlined,
  CompassOutlined,
  SmileOutlined,
  CalendarOutlined,
  ExperimentOutlined,
  RightOutlined,
  RiseOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import AttributePanel from '../components/AttributePanel';
import { authApi, simulateApi, scheduleApi, wisdomApi } from '../services/api';

const HomePage: React.FC = () => {
  const navigate = useNavigate();
  const [welcomeVisible, setWelcomeVisible] = useState(false);

  // 用户数据初始默认值（在 API 返回前展示）
  const [user, setUser] = useState({
    username: '玩家小明',
    profile: {
      grade: '大二',
      major: '计算机科学与技术',
      mbti: 'INTJ',
      life_goal: '考研上岸，平衡学业与生活',
      phase: '路口'
    },
    attributes: {
      academic: 72,
      social: 58,
      energy: 65,
      wealth: 45,
      deviation: -3,
      emotion: 70
    }
  });

  // Quick stats（来自 API；加载失败保持为 0）
  const [stats, setStats] = useState({
    todaySimulations: 0,
    weeklyGrowth: 0,
    interventionSuccess: 0,
    streakDays: 0,
  });

  // Tomorrow preview（来自 API；加载失败为空）
  const [tomorrowSchedule, setTomorrowSchedule] = useState<{
    hasSchedule: boolean;
    events: Array<{ time: string; title: string; type: string }>;
    conflicts: number;
  }>({
    hasSchedule: false,
    events: [],
    conflicts: 0,
  });

  // 轮询刷新用户属性（30 秒一次），并在挂载时立即拉取一次
  useEffect(() => {
    let isMounted = true;

    const fetchUser = async () => {
      try {
        const res = await authApi.getCurrentUser();
        if (isMounted && res?.data) {
          setUser((prev) => ({
            ...prev,
            ...res.data,
            profile: { ...prev.profile, ...(res.data.profile || {}) },
            attributes: { ...prev.attributes, ...(res.data.attributes || {}) },
          }));
        }
      } catch (e) {
        // 静默失败，避免影响用户体验
      }
    };

    const fetchStats = async () => {
      // 推演总数
      try {
        const histRes = await simulateApi.getHistory(100);
        if (isMounted) {
          const total = histRes?.data?.total ?? (histRes?.data?.simulations?.length || 0);
          setStats((prev) => ({ ...prev, todaySimulations: total }));
        }
      } catch {
        if (isMounted) setStats((prev) => ({ ...prev, todaySimulations: 0 }));
      }
      // 干预成功率
      try {
        const intRes = await wisdomApi.getInterventionSuccess();
        if (isMounted && intRes?.data) {
          const rate = Math.round((intRes.data.success_rate || 0) * 100);
          setStats((prev) => ({ ...prev, interventionSuccess: rate }));
        }
      } catch {
        if (isMounted) setStats((prev) => ({ ...prev, interventionSuccess: 0 }));
      }
    };

    const fetchTomorrow = async () => {
      try {
        const res = await scheduleApi.getTomorrow();
        const data = res?.data;
        if (!isMounted) return;
        const rawEvents: any[] = Array.isArray(data?.parsed_events) ? data.parsed_events : [];
        const formatHM = (iso?: string) => {
          if (!iso) return '';
          try {
            return new Date(iso).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
          } catch {
            return '';
          }
        };
        const events = rawEvents.map((e) => {
          const start = formatHM(e?.start_time);
          const end = formatHM(e?.end_time);
          const time = end ? `${start}-${end}` : start;
          return {
            time,
            title: e?.title || '未命名事件',
            type: e?.event_type || 'class',
          };
        });
        setTomorrowSchedule({
          hasSchedule: !!data?.schedule_id && events.length > 0,
          events,
          conflicts: Array.isArray(data?.core_conflicts) ? data.core_conflicts.length : 0,
        });
      } catch {
        if (isMounted) setTomorrowSchedule({ hasSchedule: false, events: [], conflicts: 0 });
      }
    };

    fetchUser();
    fetchStats();
    fetchTomorrow();
    const interval = setInterval(fetchUser, 10000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, []);

  const attrs = user.attributes;

  const attrConfig = [
    { key: 'academic', icon: <BookOutlined />, label: '学术力', color: '#1890ff', value: attrs.academic },
    { key: 'social', icon: <TeamOutlined />, label: '社交力', color: '#52c41a', value: attrs.social },
    { key: 'energy', icon: <ThunderboltOutlined />, label: '精力值', color: '#faad14', value: attrs.energy },
    { key: 'wealth', icon: <WalletOutlined />, label: '财富力', color: '#722ed1', value: attrs.wealth },
    { key: 'deviation', icon: <CompassOutlined />, label: '航向偏离', color: '#eb2f96', value: 50 + attrs.deviation },
    { key: 'emotion', icon: <SmileOutlined />, label: '情绪值', color: '#13c2c2', value: attrs.emotion },
  ];

  const phaseColors: Record<string, string> = {
    '萌新': 'green',
    '卷王': 'red',
    '路口': 'orange',
    '悬停': 'blue',
  };

  // 笔记本风格样式常量
  const kaiti = "'KaiTi', 'STKaiti', '楷体', serif";
  const today = new Date();
  const weekDays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  const dateStr = `${today.getFullYear()}年${today.getMonth() + 1}月${today.getDate()}日 · ${weekDays[today.getDay()]}`;

  const noteCardStyle: React.CSSProperties = {
    background: '#fefcf5',
    border: '1px solid #e0d3bb',
    borderRadius: '6px 20px 6px 20px',
    boxShadow: '0 4px 12px rgba(0,0,0,0.06)',
  };

  const labelStyle: React.CSSProperties = {
    fontSize: '0.65rem',
    textTransform: 'uppercase',
    letterSpacing: '0.06em',
    color: '#8c8178',
    display: 'block',
    marginBottom: 4,
  };

  const cardTitle = (label: string, title: string, icon?: React.ReactNode) => (
    <div>
      <span style={labelStyle}>{label}</span>
      <span style={{ fontFamily: kaiti, fontSize: 16, color: '#2b2b2b' }}>
        {icon} {title}
      </span>
    </div>
  );

  return (
    <div style={{ padding: 0 }}>
      <style>{`
        @media (max-width: 768px) {
          .home-header {
            padding: 12px 16px !important;
          }
          .home-stats-value .ant-statistic-content-value {
            font-size: 18px !important;
          }
          .home-content {
            padding: 12px !important;
          }
        }
      `}</style>
      {/* Header */}
      <div className="home-header" style={{ padding: '20px 24px', borderBottom: '2px dashed #d6c5a8' }}>
        <Row justify="space-between" align="middle">
          <Col>
            <div>
              <div style={{ fontSize: 12, color: '#8c8178', fontFamily: kaiti, marginBottom: 2 }}>
                📖 {dateStr}
              </div>
              <Space align="center">
                <span style={{
                  fontSize: 22,
                  fontWeight: 'bold',
                  fontFamily: kaiti,
                  color: '#2b2b2b',
                  letterSpacing: '0.05em',
                }}>
                  🌍 {user.username} 的手账
                </span>
                <Tag color={phaseColors[user.profile.phase]} style={{ fontFamily: kaiti }}>
                  {user.profile.phase}
                </Tag>
              </Space>
            </div>
          </Col>
          <Col>
            <Button
              type="primary"
              size="small"
              onClick={() => navigate('/simulate')}
              style={{
                background: '#3a3a3a',
                color: '#fff',
                borderRadius: '20px',
                border: 'none',
                fontFamily: kaiti,
                padding: '0 14px',
              }}
            >
              <ExperimentOutlined /> 开始推演
            </Button>
          </Col>
        </Row>
      </div>

      <div className="home-content" style={{ padding: 16 }}>
        {/* Quick Stats */}
        <Row gutter={[12, 12]} style={{ marginBottom: 16 }}>
          <Col xs={12} sm={12} md={6}>
            <Card size="small" style={noteCardStyle} bodyStyle={{ padding: '14px' }}>
              <Statistic
                className="home-stats-value"
                title={<span style={labelStyle}>Today · 今日推演</span>}
                value={stats.todaySimulations}
                prefix={<ExperimentOutlined style={{ color: '#4f6d5c' }} />}
                valueStyle={{ fontSize: 22, color: '#4f6d5c', fontFamily: kaiti, fontWeight: 600 }}
              />
            </Card>
          </Col>
          <Col xs={12} sm={12} md={6}>
            <Card size="small" style={noteCardStyle} bodyStyle={{ padding: '14px' }}>
              <Statistic
                className="home-stats-value"
                title={<span style={labelStyle}>Weekly · 本周成长</span>}
                value={stats.weeklyGrowth}
                suffix="%"
                prefix={<RiseOutlined style={{ color: '#4f6d5c' }} />}
                valueStyle={{ fontSize: 22, color: '#4f6d5c', fontFamily: kaiti, fontWeight: 600 }}
              />
            </Card>
          </Col>
          <Col xs={12} sm={12} md={6}>
            <Card size="small" style={noteCardStyle} bodyStyle={{ padding: '14px' }}>
              <Statistic
                className="home-stats-value"
                title={<span style={labelStyle}>Success · 干预成功</span>}
                value={stats.interventionSuccess}
                suffix="%"
                valueStyle={{ fontSize: 22, color: '#b8924b', fontFamily: kaiti, fontWeight: 600 }}
              />
            </Card>
          </Col>
          <Col xs={12} sm={12} md={6}>
            <Card size="small" style={noteCardStyle} bodyStyle={{ padding: '14px' }}>
              <Statistic
                className="home-stats-value"
                title={<span style={labelStyle}>Streak · 连续天数</span>}
                value={stats.streakDays}
                suffix="天"
                valueStyle={{ fontSize: 22, color: '#b8924b', fontFamily: kaiti, fontWeight: 600 }}
              />
            </Card>
          </Col>
        </Row>

        {/* Attribute Overview */}
        <AttributePanel attributes={attrs} compact />

        {/* Tomorrow Preview */}
        {tomorrowSchedule.hasSchedule && (
          <Card
            className="note-card"
            size="small"
            title={
              <div>
                <span style={labelStyle}>Tomorrow · 明日预览</span>
                <Space>
                  <CalendarOutlined style={{ color: '#4f6d5c' }} />
                  <span style={{ fontFamily: kaiti, fontSize: 16, color: '#2b2b2b' }}>明日预览</span>
                  {tomorrowSchedule.conflicts > 0 && (
                    <Tag color="orange" style={{ fontFamily: kaiti }}>
                      <WarningOutlined /> {tomorrowSchedule.conflicts}个冲突
                    </Tag>
                  )}
                </Space>
              </div>
            }
            extra={
              <Button
                type="link"
                size="small"
                onClick={() => navigate('/schedule')}
                style={{ fontFamily: kaiti, color: '#4f6d5c' }}
              >
                详情 <RightOutlined />
              </Button>
            }
            style={{ ...noteCardStyle, marginTop: 16 }}
          >
            <List
              size="small"
              dataSource={tomorrowSchedule.events}
              renderItem={(item: any, index: number) => (
                <List.Item
                  style={{
                    padding: '10px 0',
                    borderBottom:
                      index === tomorrowSchedule.events.length - 1
                        ? 'none'
                        : '1px dotted #d6cdbc',
                  }}
                >
                  <Tag
                    color={item.type === 'class' ? 'blue' : item.type === 'meeting' ? 'purple' : 'green'}
                    style={{ fontFamily: kaiti, borderRadius: 12 }}
                  >
                    {item.time}
                  </Tag>
                  <span style={{ marginLeft: 8, fontFamily: kaiti, color: '#2b2b2b' }}>
                    {item.title}
                  </span>
                </List.Item>
              )}
            />
          </Card>
        )}

        {/* 推演入口 */}
        <div style={{
          marginTop: 16,
          background: '#fefcf5',
          border: '1px solid #e0d3bb',
          borderRadius: '6px 20px 6px 20px',
          padding: '24px 20px',
          boxShadow: '0 4px 12px rgba(0,0,0,0.06)',
          textAlign: 'center',
          position: 'relative'
        }}>
          <div style={{
            position: 'absolute', top: -6, left: 18,
            width: 30, height: 10,
            background: '#e8dbbe', borderRadius: 2,
            transform: 'rotate(-2deg)', opacity: 0.7
          }} />
          <div style={{
            fontFamily: kaiti,
            fontSize: '1.2rem',
            color: '#2b2b2b',
            marginBottom: 8
          }}>
            ✍️ 开始今日推演
          </div>
          <p style={{ color: '#8c8178', fontSize: '0.85rem', marginBottom: 16, fontFamily: kaiti }}>
            输入你的日程，预演明天的选择与后果
          </p>
          <Space size={12}>
            <button
              onClick={() => navigate('/simulate')}
              style={{
                background: '#3a3a3a',
                color: '#fff',
                border: 'none',
                borderRadius: 20,
                padding: '10px 28px',
                fontSize: '0.9rem',
                cursor: 'pointer',
                fontFamily: kaiti,
                letterSpacing: '0.05em'
              }}
            >
              进入推演
            </button>
            <button
              onClick={() => navigate('/schedule')}
              style={{
                background: '#f7f1e5',
                color: '#2b2b2b',
                border: '1px solid #c4b393',
                borderRadius: 20,
                padding: '10px 28px',
                fontSize: '0.9rem',
                cursor: 'pointer',
                fontFamily: kaiti,
              }}
            >
              上传日程
            </button>
          </Space>
        </div>
      </div>

      {/* Welcome Modal */}
      <Modal
        title={<span>🌟 欢迎回来，{user.username}</span>}
        open={welcomeVisible}
        onCancel={() => setWelcomeVisible(false)}
        footer={[
          <Button key="later" onClick={() => setWelcomeVisible(false)}>稍后</Button>,
          <Button key="start" type="primary" onClick={() => {
            setWelcomeVisible(false);
            navigate('/simulate');
          }}>
            立即开始
          </Button>
        ]}
      >
        <div>
          <p>你的能量状态良好，明天有3个行程待处理。</p>
          <Divider />
          <h4>📊 今日亮点</h4>
          <ul>
            <li>完成了2次推演，避开82%后悔风险</li>
            <li>学术力提升+2</li>
            <li>干预成功率68%</li>
          </ul>
        </div>
      </Modal>
    </div>
  );
};

export default HomePage;