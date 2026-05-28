import React, { useState, useEffect } from 'react';
import { Card, Form, Input, Select, Slider, Tag, Button, message, List, Empty } from 'antd';
import { AuditOutlined } from '@ant-design/icons';
import { reviewApi, simulateApi } from '../services/api';

const { TextArea } = Input;

const emotionOptions = [
  { value: '惊喜', label: '惊喜', color: 'green' },
  { value: '就这', label: '就这', color: 'blue' },
  { value: '后悔', label: '后悔', color: 'orange' },
  { value: '离谱', label: '离谱', color: 'red' },
];

const attributionOptions = [
  'AI预测偏差',
  '外部因素',
  '执行不到位',
  '情况变化',
  'AI不懂我',
];

const ReviewPage: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<any[]>([]);
  const [form] = Form.useForm();

  useEffect(() => {
    loadHistory();
  }, []);

  const loadHistory = async () => {
    try {
      const res = await reviewApi.getHistory(20);
      setHistory(res.data.reviews || []);
    } catch (err) {
      console.error('Failed to load history');
    }
  };

  const onFinish = async (values: any) => {
    if (!values.simulation_id) {
      message.warning('请选择要复盘的推演');
      return;
    }

    setLoading(true);
    try {
      await reviewApi.submit(values.simulation_id, {
        brief_description: values.brief_description,
        actual_attributes_change: {
          academic: values.academic_change || 0,
          social: values.social_change || 0,
          energy: values.energy_change || 0,
          wealth: values.wealth_change || 0,
          deviation: values.deviation_change || 0,
          emotion: values.emotion_change || 0,
        },
        deviation_level: values.deviation_level || 'close',
        corrected_ai: values.corrected_ai || false,
        correction_notes: values.correction_notes,
        emotion_tag: values.emotion_tag,
        attribution_tags: values.attribution_tags || [],
        course_correction: values.course_correction || 5,
      });

      message.success('复盘提交成功');
      form.resetFields();
      loadHistory();
    } catch (err) {
      message.error('提交失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <h1 style={{ fontSize: 24, marginBottom: 24 }}>📝 复盘对比</h1>

      <Card title="提交复盘" style={{ marginBottom: 24 }}>
        <Form form={form} layout="vertical" onFinish={onFinish}>
          <Form.Item name="simulation_id" label="选择推演" rules={[{ required: true }]}>
            <Select
              placeholder="请选择要复盘的推演"
              allowClear
              options={history.map((h: any) => {
                const dateStr = h.created_at
                  ? new Date(h.created_at).toLocaleDateString()
                  : '未知时间';
                const label = `${h.scenario || h.simulation_id || '未知场景'} - ${dateStr}`;
                return {
                  value: h.simulation_id || h.id,
                  label,
                };
              })}
            />
          </Form.Item>

          <Form.Item name="brief_description" label="实际情况简述">
            <TextArea rows={2} placeholder="简要描述实际情况" />
          </Form.Item>

          <Form.Item name="emotion_tag" label="本能反应">
            <Select options={emotionOptions} placeholder="选择你的本能反应" />
          </Form.Item>

          <Form.Item label="属性实际变化">
            <div className="responsive-grid-2" style={{ gap: 16 }}>
              <Form.Item name="academic_change" noStyle>
                <Slider marks={{ '-5': '-5', 0: '0', '+5': '+5' }} range defaultValue={[0, 0]} />
                <span>学术力变化</span>
              </Form.Item>
              <Form.Item name="energy_change" noStyle>
                <Slider marks={{ '-5': '-5', 0: '0', '+5': '+5' }} range defaultValue={[0, 0]} />
                <span>精力值变化</span>
              </Form.Item>
              <Form.Item name="social_change" noStyle>
                <Slider marks={{ '-5': '-5', 0: '0', '+5': '+5' }} range defaultValue={[0, 0]} />
                <span>社交力变化</span>
              </Form.Item>
              <Form.Item name="emotion_change" noStyle>
                <Slider marks={{ '-5': '-5', 0: '0', '+5': '+5' }} range defaultValue={[0, 0]} />
                <span>情绪值变化</span>
              </Form.Item>
            </div>
          </Form.Item>

          <Form.Item name="deviation_level" label="与预测的偏差">
            <Select
              options={[
                { value: 'close', label: '接近 ✓' },
                { value: 'partial', label: '部分偏差 ~' },
                { value: 'different', label: '完全不同 ✗' },
              ]}
              placeholder="选择偏差程度"
            />
          </Form.Item>

          <Form.Item name="course_correction" label="航向修正分 (1-10)">
            <Slider min={1} max={10} marks={{ 1: '1', 5: '5', 10: '10' }} defaultValue={5} />
          </Form.Item>

          <Form.Item name="attribution_tags" label="归因标签">
            <Select mode="multiple" placeholder="选择归因标签" options={
              attributionOptions.map(t => ({ value: t, label: t }))
            } />
          </Form.Item>

          <Form.Item name="corrected_ai" valuePropName="checked">
            <label>纠正了AI的错误</label>
          </Form.Item>

          <Form.Item name="correction_notes" label="纠正说明">
            <TextArea rows={2} placeholder="如果纠正了AI，请说明" />
          </Form.Item>

          <Form.Item>
            <Button type="primary" htmlType="submit" loading={loading} icon={<AuditOutlined />}>
              提交复盘
            </Button>
          </Form.Item>
        </Form>
      </Card>

      <Card title="复盘历史">
        {history.length === 0 ? (
          <Empty description="暂无复盘记录" />
        ) : (
          <List
            dataSource={history}
            renderItem={(item: any) => (
              <List.Item>
                <div>
                  <Tag color={emotionOptions.find(e => e.value === item.emotion_tag)?.color}>
                    {item.emotion_tag}
                  </Tag>
                  <span style={{ marginLeft: 8 }}>
                    偏差等级：{item.deviation_level}
                  </span>
                  <span style={{ marginLeft: 16, color: '#666' }}>
                    {new Date(item.created_at).toLocaleDateString()}
                  </span>
                </div>
              </List.Item>
            )}
          />
        )}
      </Card>
    </div>
  );
};

export default ReviewPage;