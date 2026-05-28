import React, { useState, useEffect } from 'react';
import { Card, Form, Input, Select, Button, message, Descriptions, Tag, Divider, Space } from 'antd';
import { UserOutlined, EditOutlined } from '@ant-design/icons';
import { authApi } from '../services/api';
import { useAuthStore } from '../store/auth';

const { TextArea } = Input;

const gradeOptions = [
  { value: '大一', label: '大一' },
  { value: '大二', label: '大二' },
  { value: '大三', label: '大三' },
  { value: '大四', label: '大四' },
  { value: '研一', label: '研一' },
  { value: '研二', label: '研二' },
  { value: '研三', label: '研三' },
];

const phaseOptions = [
  { value: '萌新', label: '萌新', color: 'green' },
  { value: '卷王', label: '卷王', color: 'red' },
  { value: '路口', label: '路口', color: 'orange' },
  { value: '悬停', label: '悬停', color: 'blue' },
];

const mbtiOptions = [
  'INTJ', 'INTP', 'ENTJ', 'ENTP',
  'INFJ', 'INFP', 'ENFJ', 'ENFP',
  'ISTJ', 'ISFJ', 'ESTJ', 'ESFJ',
  'ISTP', 'ISFP', 'ESTP', 'ESFP',
].map(v => ({ value: v, label: v }));

const ProfilePage: React.FC = () => {
  const { user, updateUser } = useAuthStore();
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [form] = Form.useForm();

  useEffect(() => {
    if (user) {
      form.setFieldsValue({
        grade: user.profile?.grade,
        major: user.profile?.major,
        mbti: user.profile?.mbti,
        life_goal: user.profile?.life_goal,
        phase: user.profile?.phase,
      });
    }
  }, [user]);

  const handleUpdate = async (values: any) => {
    setLoading(true);
    try {
      // 真正调用后端接口保存个人信息
      await authApi.updateProfile(values);

      // 刷新用户数据，以便后续 LLM prompt 能拿到最新 profile
      const res = await authApi.getCurrentUser();
      if (res.data) {
        updateUser(res.data);
      }
      message.success('个人信息更新成功');
      setEditing(false);
    } catch (err) {
      message.error('更新失败，请重试');
    } finally {
      setLoading(false);
    }
  };

  const profile = (user?.profile || {}) as { grade?: string; major?: string; mbti?: string; phase?: string; life_goal?: string };
  const attrs = (user?.attributes || {}) as { academic?: number; social?: number; energy?: number; wealth?: number; deviation?: number; emotion?: number };

  return (
    <div className="profile-page">
      <h1 className="profile-title" style={{ fontSize: 24, marginBottom: 24 }}>👤 我的档案</h1>

      <div className="responsive-grid-2">
        <Card title="基本信息">
          <Descriptions column={1} bordered size="small">
            <Descriptions.Item label="用户名">{user?.username}</Descriptions.Item>
            <Descriptions.Item label="年级">{profile.grade || '-'}</Descriptions.Item>
            <Descriptions.Item label="专业">{profile.major || '-'}</Descriptions.Item>
            <Descriptions.Item label="MBTI">{profile.mbti || '-'}</Descriptions.Item>
            <Descriptions.Item label="阶段">
              <Tag color={phaseOptions.find(p => p.value === profile.phase)?.color}>
                {profile.phase || '萌新'}
              </Tag>
            </Descriptions.Item>
            <Descriptions.Item label="人生目标">
              {profile.life_goal || '暂未设置'}
            </Descriptions.Item>
          </Descriptions>

          {!editing && (
            <Button
              type="primary"
              icon={<EditOutlined />}
              onClick={() => setEditing(true)}
              style={{ marginTop: 16 }}
            >
              编辑资料
            </Button>
          )}
        </Card>

        <Card title="当前属性">
          <Descriptions column={1} bordered size="small">
            <Descriptions.Item label="📖 学术力">{attrs.academic?.toFixed(1) || 50}/100</Descriptions.Item>
            <Descriptions.Item label="🤝 社交力">{attrs.social?.toFixed(1) || 50}/100</Descriptions.Item>
            <Descriptions.Item label="🔋 精力值">{attrs.energy?.toFixed(1) || 70}/100</Descriptions.Item>
            <Descriptions.Item label="💰 财富力">{attrs.wealth?.toFixed(1) || 50}/100</Descriptions.Item>
            <Descriptions.Item label="🧭 航向值">{attrs.deviation?.toFixed(1) || 0}</Descriptions.Item>
            <Descriptions.Item label="😊 情绪值">{attrs.emotion?.toFixed(1) || 50}/100</Descriptions.Item>
          </Descriptions>
        </Card>
      </div>

      {editing && (
        <Card title="编辑资料" style={{ marginTop: 24 }} className="profile-edit-card">
          <Form
            form={form}
            layout="vertical"
            onFinish={handleUpdate}
            initialValues={profile}
          >
            <div className="responsive-grid-3">
              <Form.Item name="grade" label="年级">
                <Select options={gradeOptions} placeholder="选择年级" />
              </Form.Item>

              <Form.Item name="major" label="专业">
                <Input placeholder="输入专业" />
              </Form.Item>

              <Form.Item name="mbti" label="MBTI">
                <Select options={mbtiOptions} placeholder="选择MBTI" allowClear />
              </Form.Item>
            </div>

            <Form.Item name="life_goal" label="人生目标">
              <TextArea rows={3} placeholder="描述你的人生目标，例如：考研上岸、找到好工作、保持身心健康等" />
            </Form.Item>

            <Form.Item name="phase" label="当前阶段">
              <Select options={phaseOptions} placeholder="选择当前阶段" />
            </Form.Item>

            <Form.Item>
              <Space>
                <Button type="primary" htmlType="submit" loading={loading}>
                  保存
                </Button>
                <Button onClick={() => setEditing(false)}>
                  取消
                </Button>
              </Space>
            </Form.Item>
          </Form>
        </Card>
      )}

      <style>{`
        @media (max-width: 768px) {
          .profile-title {
            font-size: 20px !important;
            margin-bottom: 16px !important;
          }
          .profile-edit-card {
            margin-top: 16px !important;
          }
        }
      `}</style>
    </div>
  );
};

export default ProfilePage;