import React, { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { ConfigProvider, App as AntApp } from 'antd';
import zhCN from 'antd/locale/zh_CN';

// Layout
import MainLayout from './components/MainLayout';

// Pages
import HomePage from './pages/HomePage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import SchedulePage from './pages/SchedulePage';
import SimulatePage from './pages/SimulatePage';
import ReviewPage from './pages/ReviewPage';
import RankPage from './pages/RankPage';
import ProfilePage from './pages/ProfilePage';
import AdminPage from './pages/AdminPage';

// Components
import GeoGate from './components/GeoGate';

// Store
import { useAuthStore } from './store/auth';

// Styles
import './App.css';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

const AppRoutes: React.FC = () => {
  const { isAuthenticated } = useAuthStore();

  return (
    <>
      <ScrollToTop />
      <Routes>
        {/* Public routes */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />

        {/* Protected routes */}
        <Route
          path="/*"
          element={
            isAuthenticated ? (
              <MainLayout>
                <Routes>
                  <Route path="/" element={<Navigate to="/home" replace />} />
                  <Route path="/home" element={<HomePage />} />
                  <Route path="/schedule" element={<SchedulePage />} />
                  <Route path="/simulate" element={<SimulatePage />} />
                  <Route path="/review" element={<ReviewPage />} />
                  <Route path="/rank" element={<RankPage />} />
                  <Route path="/profile" element={<ProfilePage />} />
                  <Route path="/admin" element={<AdminPage />} />
                </Routes>
              </MainLayout>
            ) : (
              <Navigate to="/login" replace />
            )
          }
        />
      </Routes>
    </>
  );
};

const App: React.FC = () => {
  return (
    <ConfigProvider
      locale={zhCN}
      theme={{
        token: {
          colorPrimary: '#4f6d5c',
          colorBgContainer: '#fefcf5',
          colorBgLayout: '#e8e0d5',
          colorText: '#2b2b2b',
          colorTextSecondary: '#5c534a',
          colorBorder: '#d6cdbc',
          borderRadius: 12,
          fontFamily: "'PingFang SC', 'Microsoft YaHei', 'Helvetica Neue', sans-serif",
          colorLink: '#3a4f63',
          colorSuccess: '#4f6d5c',
          colorWarning: '#b8924b',
          colorError: '#c15b4e',
          colorBgElevated: '#faf3e8',
          colorBorderSecondary: '#e0d3bb',
        },
        components: {
          Card: {
            borderRadiusLG: 12,
            colorBgContainer: '#fefcf5',
          },
          Button: {
            borderRadius: 20,
            colorPrimaryBg: '#4f6d5c',
          },
          Menu: {
            colorItemBgSelected: 'rgba(79,109,92,0.1)',
            colorItemTextSelected: '#4f6d5c',
            fontFamily: "'KaiTi', 'STKaiti', '楷体', 'PingFang SC', sans-serif",
          },
          Input: {
            colorBgContainer: '#fefcf5',
            colorBorder: '#d6cdbc',
          },
          Select: {
            colorBgContainer: '#fefcf5',
            colorBorder: '#d6cdbc',
          },
          Layout: {
            colorBgHeader: '#faf3e8',
            colorBgBody: '#e8e0d5',
            colorBgTrigger: '#c4b393',
          },
        },
      }}
    >
      <AntApp>
        <GeoGate>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </GeoGate>
      </AntApp>
    </ConfigProvider>
  );
};

export default App;