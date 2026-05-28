import React, { useState, useEffect, useRef } from 'react';
import { Spin, Result, Button } from 'antd';
import { EnvironmentOutlined } from '@ant-design/icons';
import { locationApi } from '../../services/api';

interface GeoGateProps {
  children: React.ReactNode;
}

const skipBtnStyle: React.CSSProperties = {
  marginTop: 12,
  padding: '6px 16px',
  background: 'transparent',
  border: '1px solid #d6cdbc',
  borderRadius: 20,
  color: '#8c8178',
  cursor: 'pointer',
  fontFamily: '"KaiTi", "STKaiti", "楷体", serif',
  fontSize: 13,
};

const GeoGate: React.FC<GeoGateProps> = ({ children }) => {
  const [status, setStatus] = useState<'loading' | 'allowed' | 'denied' | 'error'>('loading');
  const [message, setMessage] = useState('');
  const [showSkip, setShowSkip] = useState(false);
  const skipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    checkLocation();
  }, []);

  // 定位超过 10 秒未完成时，显示跳过按钮
  useEffect(() => {
    if (status === 'loading') {
      skipTimerRef.current = setTimeout(() => setShowSkip(true), 10000);
    } else {
      if (skipTimerRef.current) {
        clearTimeout(skipTimerRef.current);
        skipTimerRef.current = null;
      }
    }
    return () => {
      if (skipTimerRef.current) {
        clearTimeout(skipTimerRef.current);
      }
    };
  }, [status]);

  const checkLocation = () => {
    setStatus('loading');
    setShowSkip(false);

    if (!navigator.geolocation) {
      setStatus('error');
      setMessage('您的浏览器不支持定位功能');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const res = await locationApi.verifyLocation(
            position.coords.latitude,
            position.coords.longitude
          );
          if (res.data.allowed) {
            setStatus('allowed');
          } else {
            setStatus('denied');
            setMessage(res.data.message);
          }
        } catch (err) {
          // 如果后端验证失败，默认允许（避免服务异常导致全部不可用）
          setStatus('allowed');
        }
      },
      (error) => {
        setStatus('error');
        switch (error.code) {
          case error.PERMISSION_DENIED:
            setMessage('请允许浏览器获取您的位置信息后刷新页面');
            break;
          case error.POSITION_UNAVAILABLE:
            setMessage('无法获取位置信息，请检查设备定位是否开启');
            break;
          case error.TIMEOUT:
            setMessage('获取位置超时，请刷新重试');
            break;
          default:
            setMessage('定位失败，请刷新重试');
        }
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    );
  };

  if (status === 'loading') {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: '#e8e0d5' }}>
        <Spin size="large" tip="正在验证您的位置..." />
        {showSkip && (
          <button style={skipBtnStyle} onClick={() => setStatus('allowed')}>
            跳过定位，直接进入
          </button>
        )}
      </div>
    );
  }

  if (status === 'denied') {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#e8e0d5' }}>
        <Result
          icon={<EnvironmentOutlined style={{ color: '#c15b4e' }} />}
          title="不在服务区域"
          subTitle={message}
          extra={<Button type="primary" onClick={checkLocation}>重新定位</Button>}
        />
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#e8e0d5' }}>
        <Result
          status="warning"
          title="需要定位权限"
          subTitle={message}
          extra={
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0 }}>
              <Button type="primary" onClick={checkLocation}>重新获取定位</Button>
              <button style={skipBtnStyle} onClick={() => setStatus('allowed')}>
                跳过定位，直接进入
              </button>
            </div>
          }
        />
      </div>
    );
  }

  return <>{children}</>;
};

export default GeoGate;
