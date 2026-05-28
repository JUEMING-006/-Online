import React, { useState } from 'react';
import { Card, Form, Input, Button, message, Result } from 'antd';
import { UserOutlined, LockOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { authApi } from '../services/api';

const RegisterPage: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [registered, setRegistered] = useState(false);
  const navigate = useNavigate();

  const onFinish = async (values: { username: string; password: string }) => {
    setLoading(true);
    try {
      await authApi.register(values.username, values.password);
      setRegistered(true);
    } catch (err: any) {
      message.error(err.response?.data?.detail || '注册失败');
    } finally {
      setLoading(false);
    }
  };

  const kaiti = "'KaiTi', 'STKaiti', '楷体', serif";

  if (registered) {
    return (
      <div className="auth-page">
        <div className="auth-container">
          <Card
            className="auth-card paper-card"
            bordered={false}
            bodyStyle={{ padding: '24px 20px' }}
          >
            <div className="paper-tape" />
            <Result
              status="success"
              title={
                <span style={{ fontFamily: kaiti, color: '#2b2b2b' }}>
                  🎉 注册成功！
                </span>
              }
              subTitle={
                <span style={{ color: '#8c8178', fontFamily: kaiti }}>
                  现在可以登录开始你的地球online之旅
                </span>
              }
              extra={
                <Button
                  size="large"
                  className="ink-button"
                  onClick={() => navigate('/login')}
                >
                  去 登 录
                </Button>
              }
            />
          </Card>
          <RegisterStyles kaiti={kaiti} />
        </div>
      </div>
    );
  }

  return (
    <div className="auth-page">
      <div className="auth-container">
        <Card
          className="auth-card paper-card"
          bordered={false}
          bodyStyle={{ padding: '24px 20px' }}
        >
          {/* 胶带装饰 */}
          <div className="paper-tape" />

          <div className="auth-header">
            <h1 className="auth-title" style={{ fontFamily: kaiti }}>
              🌍 地球online
            </h1>
            <p className="auth-subtitle">创建你的角色，开始预演人生</p>
            <div className="auth-divider-line" />
          </div>

          <Form
            name="register"
            onFinish={onFinish}
            autoComplete="off"
            layout="vertical"
            requiredMark={false}
          >
            <Form.Item
              name="username"
              rules={[
                { required: true, message: '请输入用户名' },
                { min: 3, message: '用户名至少3个字符' },
              ]}
            >
              <Input
                prefix={<UserOutlined style={{ color: '#8c8178' }} />}
                placeholder="用户名"
                size="large"
                className="paper-input"
              />
            </Form.Item>

            <Form.Item
              name="password"
              rules={[
                { required: true, message: '请输入密码' },
                { min: 6, message: '密码至少6个字符' },
              ]}
            >
              <Input.Password
                prefix={<LockOutlined style={{ color: '#8c8178' }} />}
                placeholder="密码"
                size="large"
                className="paper-input"
              />
            </Form.Item>

            <Form.Item
              name="confirmPassword"
              dependencies={['password']}
              rules={[
                { required: true, message: '请确认密码' },
                ({ getFieldValue }) => ({
                  validator(_, value) {
                    if (!value || getFieldValue('password') === value) {
                      return Promise.resolve();
                    }
                    return Promise.reject(new Error('两次密码不一致'));
                  },
                }),
              ]}
            >
              <Input.Password
                prefix={<LockOutlined style={{ color: '#8c8178' }} />}
                placeholder="确认密码"
                size="large"
                className="paper-input"
              />
            </Form.Item>

            <Form.Item style={{ marginBottom: 12 }}>
              <Button
                htmlType="submit"
                loading={loading}
                block
                size="large"
                className="ink-button"
              >
                创 建 账 号
              </Button>
            </Form.Item>

            <div className="auth-footer" style={{ fontFamily: kaiti }}>
              <span>已有账号？</span>
              <a href="/login">立即登录 ✒️</a>
            </div>
          </Form>

          <div className="auth-stamp" style={{ fontFamily: kaiti }}>
            APEX v2.0 闭环驱动 · 提前24小时，预演你的人生
          </div>
        </Card>

        <RegisterStyles kaiti={kaiti} />
      </div>
    </div>
  );
};

const RegisterStyles: React.FC<{ kaiti: string }> = ({ kaiti }) => (
  <style>{`
    .auth-page {
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 32px 16px;
    }
    .auth-container {
      width: 90%;
      max-width: 360px;
    }
    .auth-card.paper-card {
      position: relative;
      background: #fef9ef;
      border: 2px solid #b89b74;
      border-radius: 2px 20px 2px 20px;
      box-shadow: 0 15px 30px rgba(0,0,0,0.12);
      transform: rotate(-1deg);
      transition: transform 0.3s ease;
    }
    .auth-card.paper-card:hover {
      transform: rotate(-0.4deg) translateY(-2px);
    }
    .paper-tape {
      position: absolute;
      top: -8px;
      right: 15px;
      width: 40px;
      height: 15px;
      background: #e0cba0;
      border-radius: 2px;
      transform: rotate(5deg);
      box-shadow: 0 1px 2px rgba(0,0,0,0.08);
      opacity: 0.92;
    }
    .auth-header {
      text-align: center;
      margin-bottom: 22px;
    }
    .auth-title {
      font-size: 1.8rem;
      color: #2b2b2b;
      margin: 4px 0 6px 0;
      letter-spacing: 2px;
    }
    .auth-subtitle {
      color: #8c8178;
      font-size: 0.9rem;
      margin: 0;
    }
    .auth-divider-line {
      margin: 14px auto 0;
      width: 60%;
      height: 1px;
      background: repeating-linear-gradient(
        to right,
        #b89b74 0,
        #b89b74 4px,
        transparent 4px,
        transparent 8px
      );
      opacity: 0.6;
    }
    .paper-input.ant-input-affix-wrapper,
    .paper-input.ant-input {
      background: #fefcf5 !important;
      border: 1px solid #d6cdbc !important;
      border-radius: 8px !important;
    }
    .paper-input.ant-input-affix-wrapper input.ant-input {
      background: transparent !important;
    }
    .paper-input.ant-input-affix-wrapper:hover,
    .paper-input.ant-input-affix-wrapper-focused {
      border-color: #b89b74 !important;
      box-shadow: 0 0 0 2px rgba(184,146,75,0.12) !important;
    }
    .ink-button.ant-btn {
      background: #3a3a3a;
      color: #fff;
      border: none;
      border-radius: 20px;
      height: 42px;
      font-size: 1rem;
      letter-spacing: 4px;
      font-family: ${kaiti};
      box-shadow: 0 4px 10px rgba(0,0,0,0.18);
      transition: background 0.2s ease, transform 0.2s ease;
    }
    .ink-button.ant-btn:hover,
    .ink-button.ant-btn:focus {
      background: #1f1f1f !important;
      color: #fff !important;
      transform: translateY(-1px);
    }
    .auth-footer {
      text-align: center;
      color: #8c8178;
      font-size: 0.9rem;
      margin-top: 4px;
    }
    .auth-footer a {
      color: #3a4f63;
      margin-left: 6px;
      text-decoration: underline;
      text-decoration-style: dotted;
      text-underline-offset: 3px;
    }
    .auth-footer a:hover {
      color: #1f3142;
    }
    .auth-stamp {
      margin-top: 20px;
      text-align: center;
      font-size: 0.65rem;
      color: #8c8178;
      letter-spacing: 1px;
      opacity: 0.85;
    }
  `}</style>
);

export default RegisterPage;
