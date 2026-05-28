import React, { useState } from 'react';
import { Layout, Menu, Avatar, Dropdown, Space, Drawer, Button, Badge } from 'antd';
import {
  HomeOutlined,
  CalendarOutlined,
  ExperimentOutlined,
  AuditOutlined,
  TrophyOutlined,
  UserOutlined,
  LogoutOutlined,
  MenuOutlined,
  CrownOutlined,
} from '@ant-design/icons';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '../../store/auth';

const { Header, Sider, Content } = Layout;

const HAND_FONT = "'KaiTi', 'STKaiti', '楷体', 'Noto Serif SC', serif";

interface MainLayoutProps {
  children: React.ReactNode;
}

const MainLayout: React.FC<MainLayoutProps> = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuthStore();
  const [drawerVisible, setDrawerVisible] = useState(false);

  const menuItems = [
    { key: '/home', icon: <HomeOutlined />, label: '首页' },
    { key: '/schedule', icon: <CalendarOutlined />, label: '日程' },
    { key: '/simulate', icon: <ExperimentOutlined />, label: '推演' },
    { key: '/review', icon: <AuditOutlined />, label: '复盘' },
    { key: '/rank', icon: <TrophyOutlined />, label: '排行榜' },
    { key: '/profile', icon: <UserOutlined />, label: '我的' },
    ...(user?.role === 'admin' ? [{ key: '/admin', icon: <CrownOutlined />, label: '管理后台' }] : []),
  ];

  const userMenuItems = [
    { key: 'logout', icon: <LogoutOutlined />, label: '退出登录', danger: true },
  ];

  const handleMenuClick = (key: string) => {
    navigate(key);
    setDrawerVisible(false);
  };

  const handleUserMenuClick = ({ key }: { key: string }) => {
    if (key === 'logout') {
      logout();
      navigate('/login');
    }
  };

  // 纸张纹理（与全局 body 同源）
  const paperTexture =
    'repeating-linear-gradient(0deg, rgba(160,130,100,0.04) 0px, rgba(160,130,100,0.04) 1px, transparent 1px, transparent 28px)';

  const menuContent = (
    <Menu
      mode="inline"
      selectedKeys={[location.pathname]}
      items={menuItems}
      onClick={({ key }) => handleMenuClick(key)}
      style={{
        borderRight: 0,
        background: 'transparent',
        fontFamily: HAND_FONT,
        fontSize: 16,
        padding: '8px 4px',
      }}
      className="notebook-menu"
    />
  );

  return (
    <Layout
      style={{
        minHeight: '100vh',
        background: `${paperTexture}, #faf3e8`,
      }}
    >
      {/* Desktop Sidebar */}
      <Sider
        width={220}
        theme="light"
        style={{
          position: 'fixed',
          left: 0,
          top: 0,
          bottom: 0,
          overflow: 'auto',
          background: '#f2e8d5',
          borderLeft: '6px solid #c4b393',
          display: 'block',
        }}
        className="desktop-sider notebook-sider"
      >
        <div
          style={{
            height: 64,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#2b2b2b',
            fontSize: 22,
            fontWeight: 'bold',
            letterSpacing: 2,
            fontFamily: HAND_FONT,
            borderBottom: '1px dashed #c4b393',
            margin: '0 12px',
          }}
        >
          🌍 地球online
        </div>
        {menuContent}
      </Sider>

      {/* Mobile Drawer */}
      <Drawer
        title={
          <Space>
            <span
              style={{
                fontSize: 18,
                fontWeight: 'bold',
                fontFamily: HAND_FONT,
                color: '#2b2b2b',
              }}
            >
              🌍 地球online
            </span>
          </Space>
        }
        placement="left"
        onClose={() => setDrawerVisible(false)}
        open={drawerVisible}
        width={280}
        zIndex={1050}
        maskClosable={true}
        styles={{
          mask: { background: 'rgba(40, 30, 20, 0.4)' },
          body: { padding: 0, background: '#f2e8d5' },
          header: {
            padding: '12px 16px',
            background: '#faf3e8',
            borderBottom: '2px dashed #d6c5a8',
          },
        }}
        className="mobile-drawer notebook-drawer"
      >
        <div
          style={{
            padding: '20px 16px',
            background: '#f2e8d5',
            color: '#2b2b2b',
            textAlign: 'center',
            borderBottom: '1px dashed #c4b393',
            fontFamily: HAND_FONT,
          }}
        >
          <Avatar
            size={64}
            style={{
              background: '#4f6d5c',
              marginBottom: 8,
              border: '2px solid #b8924b',
            }}
          >
            {user?.username?.[0]?.toUpperCase() || 'U'}
          </Avatar>
          <div style={{ fontSize: 16, fontWeight: 600, color: '#2b2b2b' }}>
            {user?.username}
          </div>
          <div style={{ fontSize: 12, color: '#8c8178', marginTop: 2 }}>
            阶段：{user?.profile?.phase || '萌新'}
          </div>
        </div>
        <Menu
          mode="inline"
          selectedKeys={[location.pathname]}
          items={menuItems}
          onClick={({ key }) => handleMenuClick(key)}
          style={{
            background: 'transparent',
            borderRight: 0,
            fontFamily: HAND_FONT,
            fontSize: 16,
          }}
          className="notebook-menu"
        />
      </Drawer>

      <Layout
        style={{
          marginLeft: 220,
          background: 'transparent',
        }}
        className="desktop-layout"
      >
        <Header
          style={{
            background: '#faf3e8',
            padding: '0 24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            boxShadow: 'none',
            borderBottom: '2px dashed #d6c5a8',
            position: 'sticky',
            top: 0,
            zIndex: 10,
          }}
        >
          {/* Mobile menu button */}
          <Button
            type="text"
            icon={<MenuOutlined style={{ color: '#5c534a' }} />}
            onClick={() => setDrawerVisible(true)}
            className="mobile-menu-btn"
            style={{ display: 'none' }}
          />

          <div className="mobile-menu-btn" style={{ flex: 1 }}>
            <Space>
              <span
                style={{
                  fontSize: 18,
                  fontWeight: 600,
                  fontFamily: HAND_FONT,
                  color: '#2b2b2b',
                  letterSpacing: 1,
                }}
              >
                🌍 地球online
              </span>
            </Space>
          </div>

          <Space>
            <span
              style={{
                marginRight: 8,
                fontFamily: HAND_FONT,
                color: '#5c534a',
                fontSize: 15,
              }}
            >
              {user?.username}
            </span>
            <Dropdown
              menu={{ items: userMenuItems, onClick: handleUserMenuClick }}
              placement="bottomRight"
            >
              <Avatar
                style={{
                  cursor: 'pointer',
                  background: '#4f6d5c',
                  border: '1px solid #b8924b',
                }}
                icon={<UserOutlined />}
              />
            </Dropdown>
          </Space>
        </Header>

        <Content
          style={{
            background: '#e8e0d5',
            minHeight: 'calc(100vh - 64px)',
            padding: '24px 16px',
          }}
          className="notebook-content"
        >
          <div
            style={{
              maxWidth: 800,
              margin: '0 auto',
              width: '100%',
            }}
          >
            {children}
          </div>
        </Content>
      </Layout>

      {/* Mobile Bottom Navigation */}
      <div className="mobile-bottom-nav desktop-hide">
        {menuItems.slice(0, 5).map(item => {
          const active = location.pathname === item.key;
          return (
            <div
              key={item.key}
              onClick={() => handleMenuClick(item.key)}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '8px 12px',
                cursor: 'pointer',
                color: active ? '#4f6d5c' : '#8c8178',
                fontFamily: HAND_FONT,
                transition: 'color 0.2s',
              }}
            >
              <Badge size="small" dot={active} color="#b8924b">
                {React.cloneElement(item.icon as React.ReactElement, {
                  style: { fontSize: 20 },
                })}
              </Badge>
              <span style={{ fontSize: 11, marginTop: 4, letterSpacing: 1 }}>
                {item.label}
              </span>
            </div>
          );
        })}
      </div>

      <style>{`
        /* 装订线内侧细线 */
        .notebook-sider::after {
          content: '';
          position: absolute;
          top: 0;
          bottom: 0;
          left: 12px;
          width: 1px;
          background: rgba(160, 130, 100, 0.3);
          pointer-events: none;
        }

        /* 菜单项 —— 楷体 + 墨绿选中态 */
        .notebook-menu.ant-menu {
          background: transparent !important;
        }
        .notebook-menu .ant-menu-item {
          font-family: ${HAND_FONT};
          color: #5c534a;
          border-radius: 6px;
          margin: 4px 8px !important;
          width: calc(100% - 16px) !important;
        }
        .notebook-menu .ant-menu-item:hover {
          background: rgba(79, 109, 92, 0.06) !important;
          color: #4f6d5c !important;
        }
        .notebook-menu .ant-menu-item-selected {
          background: rgba(79, 109, 92, 0.10) !important;
          color: #4f6d5c !important;
        }
        .notebook-menu .ant-menu-item-selected::after {
          border-right: 0 !important;
        }
        .notebook-menu .ant-menu-item .anticon {
          color: inherit;
        }

        /* 抽屉容器 */
        .notebook-drawer .ant-drawer-content {
          background: #f2e8d5 !important;
        }
        .notebook-drawer .ant-drawer-header {
          background: #faf3e8 !important;
          border-bottom: 2px dashed #d6c5a8 !important;
        }
        .notebook-drawer .ant-drawer-body {
          padding: 0 !important;
          background: #f2e8d5 !important;
        }

        /* 移动端底部导航 —— 纸色 + 点状上边框 */
        .mobile-bottom-nav {
          display: none;
          position: fixed;
          bottom: 0;
          left: 0;
          right: 0;
          height: 60px;
          background: #faf3e8;
          border-top: 1px dotted #d6cdbc;
          justify-content: space-around;
          align-items: center;
          z-index: 100;
        }

        @media screen and (max-width: 768px) {
          .desktop-sider {
            display: none !important;
          }
          .desktop-layout {
            margin-left: 0 !important;
          }
          .mobile-menu-btn {
            display: block !important;
          }
          .mobile-bottom-nav {
            display: flex !important;
          }
          .desktop-hide {
            display: none !important;
          }
          .notebook-content {
            padding: 12px !important;
            padding-bottom: 76px !important;
          }
        }
        @media screen and (min-width: 769px) {
          .mobile-drawer {
            display: none !important;
          }
          .mobile-bottom-nav {
            display: none !important;
          }
        }
      `}</style>
    </Layout>
  );
};

export default MainLayout;
