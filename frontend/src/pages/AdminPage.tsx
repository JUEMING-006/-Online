import React, { useState, useEffect } from 'react';
import {
  Tabs,
  Table,
  Tag,
  Button,
  Input,
  Select,
  Space,
  Popconfirm,
  Form,
  Switch,
  InputNumber,
  Card,
  App,
  Spin,
} from 'antd';
import {
  SearchOutlined,
  DeleteOutlined,
  StopOutlined,
  EyeOutlined,
  EyeInvisibleOutlined,
  CheckCircleOutlined,
} from '@ant-design/icons';
import { adminApi } from '../services/api';

const { TabPane } = Tabs;

const AdminPage: React.FC = () => {
  const { message } = App.useApp();

  // User management state
  const [users, setUsers] = useState<any[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [statusFilter, setStatusFilter] = useState<string | undefined>(undefined);

  // Geo config state
  const [geoConfig, setGeoConfig] = useState<any>(null);
  const [geoLoading, setGeoLoading] = useState(false);
  const [geoSaving, setGeoSaving] = useState(false);
  const [geoForm] = Form.useForm();

  useEffect(() => {
    fetchUsers();
  }, []);

  const fetchUsers = async (search?: string, status?: string) => {
    setUsersLoading(true);
    try {
      const params: { search?: string; status?: string } = {};
      if (search) params.search = search;
      if (status) params.status = status;
      const res = await adminApi.getUsers(params);
      setUsers(res.data);
    } catch (err) {
      message.error('获取用户列表失败');
    } finally {
      setUsersLoading(false);
    }
  };

  const fetchGeoConfig = async () => {
    setGeoLoading(true);
    try {
      const res = await adminApi.getGeoConfig();
      setGeoConfig(res.data);
      geoForm.setFieldsValue(res.data);
    } catch (err) {
      message.error('获取地理围栏配置失败');
    } finally {
      setGeoLoading(false);
    }
  };

  const handleSearch = () => {
    fetchUsers(searchText, statusFilter);
  };

  const handleDeleteUser = async (username: string) => {
    try {
      await adminApi.deleteUser(username);
      message.success(`用户 ${username} 已删除`);
      fetchUsers(searchText, statusFilter);
    } catch (err) {
      message.error('删除用户失败');
    }
  };

  const handleToggleBlacklist = async (username: string) => {
    try {
      const res = await adminApi.toggleBlacklist(username);
      message.success(res.data.message);
      fetchUsers(searchText, statusFilter);
    } catch (err) {
      message.error('操作失败');
    }
  };

  const handleToggleObserve = async (username: string) => {
    try {
      const res = await adminApi.toggleObserve(username);
      message.success(res.data.message);
      fetchUsers(searchText, statusFilter);
    } catch (err) {
      message.error('操作失败');
    }
  };

  const handleSaveGeoConfig = async (values: any) => {
    setGeoSaving(true);
    try {
      await adminApi.updateGeoConfig(values);
      message.success('地理围栏配置已保存');
      fetchGeoConfig();
    } catch (err) {
      message.error('保存配置失败');
    } finally {
      setGeoSaving(false);
    }
  };

  const columns = [
    {
      title: '用户名',
      dataIndex: 'username',
      key: 'username',
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      render: (status: string) => (
        <Tag color={status === 'active' ? 'green' : status === 'blacklisted' ? 'red' : 'default'}>
          {status === 'active' ? '正常' : status === 'blacklisted' ? '已拉黑' : status}
        </Tag>
      ),
    },
    {
      title: '是否观测',
      dataIndex: 'is_observed',
      key: 'is_observed',
      render: (val: boolean) => (
        <Tag color={val ? 'blue' : 'default'}>
          {val ? '观测中' : '未观测'}
        </Tag>
      ),
    },
    {
      title: '注册时间',
      dataIndex: 'created_at',
      key: 'created_at',
      render: (val: string) => val ? new Date(val).toLocaleString('zh-CN') : '-',
    },
    {
      title: '最后登录',
      dataIndex: 'last_login',
      key: 'last_login',
      render: (val: string) => val ? new Date(val).toLocaleString('zh-CN') : '-',
    },
    {
      title: '操作',
      key: 'actions',
      render: (_: any, record: any) => (
        <Space size="small" wrap>
          <Button
            size="small"
            type={record.status === 'blacklisted' ? 'default' : 'primary'}
            danger={record.status !== 'blacklisted'}
            icon={record.status === 'blacklisted' ? <CheckCircleOutlined /> : <StopOutlined />}
            onClick={() => handleToggleBlacklist(record.username)}
          >
            {record.status === 'blacklisted' ? '解除' : '拉黑'}
          </Button>
          <Button
            size="small"
            icon={record.is_observed ? <EyeInvisibleOutlined /> : <EyeOutlined />}
            onClick={() => handleToggleObserve(record.username)}
          >
            {record.is_observed ? '取消观测' : '观测'}
          </Button>
          <Popconfirm
            title="确认删除"
            description={`确定要删除用户 ${record.username} 吗？此操作不可撤销。`}
            onConfirm={() => handleDeleteUser(record.username)}
            okText="确认"
            cancelText="取消"
          >
            <Button size="small" danger icon={<DeleteOutlined />}>
              删除
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div style={{ padding: '0' }}>
      <Card
        style={{
          background: '#fef9ef',
          borderRadius: 12,
          border: '1px solid #d6cdbc',
          boxShadow: '0 2px 12px rgba(160,130,100,0.08)',
        }}
      >
        <h2 style={{ margin: '0 0 16px 0', color: '#2b2b2b', fontFamily: "'KaiTi', 'STKaiti', '楷体', serif" }}>
          管理后台
        </h2>
        <Tabs
          defaultActiveKey="users"
          onChange={(key) => {
            if (key === 'geo') fetchGeoConfig();
          }}
        >
          <TabPane tab="用户管理" key="users">
            <Space style={{ marginBottom: 16 }} wrap>
              <Input
                placeholder="搜索用户名"
                prefix={<SearchOutlined />}
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                onPressEnter={handleSearch}
                style={{ width: 200 }}
                allowClear
              />
              <Select
                placeholder="状态筛选"
                style={{ width: 130 }}
                allowClear
                value={statusFilter}
                onChange={(val) => {
                  setStatusFilter(val);
                  fetchUsers(searchText, val);
                }}
                options={[
                  { label: '全部', value: undefined },
                  { label: '正常', value: 'active' },
                  { label: '已拉黑', value: 'blacklisted' },
                ]}
              />
              <Button type="primary" onClick={handleSearch}>
                查询
              </Button>
            </Space>
            <Table
              columns={columns}
              dataSource={users}
              loading={usersLoading}
              rowKey="username"
              size="middle"
              pagination={{ pageSize: 10 }}
              scroll={{ x: 800 }}
            />
          </TabPane>

          <TabPane tab="地理围栏配置" key="geo">
            {geoLoading ? (
              <div style={{ textAlign: 'center', padding: 40 }}>
                <Spin tip="加载配置中..." />
              </div>
            ) : (
              <Form
                form={geoForm}
                layout="vertical"
                onFinish={handleSaveGeoConfig}
                style={{ maxWidth: 500 }}
              >
                <Form.Item
                  name="enabled"
                  label="启用地理围栏"
                  valuePropName="checked"
                >
                  <Switch />
                </Form.Item>
                <Form.Item
                  name="region_name"
                  label="区域名称"
                >
                  <Input placeholder="例如：北京大学" />
                </Form.Item>
                <Form.Item
                  name="center_lat"
                  label="中心纬度"
                >
                  <InputNumber
                    style={{ width: '100%' }}
                    step={0.0001}
                    placeholder="例如：39.9042"
                  />
                </Form.Item>
                <Form.Item
                  name="center_lng"
                  label="中心经度"
                >
                  <InputNumber
                    style={{ width: '100%' }}
                    step={0.0001}
                    placeholder="例如：116.4074"
                  />
                </Form.Item>
                <Form.Item
                  name="radius_km"
                  label="半径 (公里)"
                >
                  <InputNumber
                    style={{ width: '100%' }}
                    min={0.1}
                    step={0.1}
                    placeholder="例如：2.0"
                  />
                </Form.Item>
                <Form.Item>
                  <Button type="primary" htmlType="submit" loading={geoSaving}>
                    保存配置
                  </Button>
                </Form.Item>
              </Form>
            )}
          </TabPane>
        </Tabs>
      </Card>
    </div>
  );
};

export default AdminPage;
