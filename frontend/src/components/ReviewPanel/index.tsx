import React, { useState } from 'react';
import { Card, Form, Input, Select, Slider, Button, message, Empty, Space, Divider, Alert } from 'antd';
import { AuditOutlined, CheckCircleOutlined, CloseCircleOutlined, SmileOutlined } from '@ant-design/icons';

interface ReviewPanelProps {
  simulationId?: string;
  simulationContent?: {
    scenario: string;
    selectedOption: string;
    attributeChanges: Record<string, number>;
  };
  onSubmit?: (data: any) => void;
}

const emotionOptions = [
  { value: '惊喜', label: '😍 惊喜' },
  { value: '就这', label: '😐 就这' },
  { value: '后悔', label: '😫 后悔' },
  { value: '离谱', label: '🤯 离谱' },
];

const attributionOptions = [
  'AI预测偏差',
  '外部因素影响',
  '执行不到位',
  '情况临时变化',
  'AI不懂我的特殊情况'
];

const deviationOptions = [
  { value: 'close', label: '✓ 基本符合' },
  { value: 'partial', label: '~ 部分偏差' },
  { value: 'different', label: '✗ 完全不同' }
];

const attrMeta: Record<string, { icon: string; name: string }> = {
  academic: { icon: '📖', name: '学术力' },
  social: { icon: '🤝', name: '社交力' },
  energy: { icon: '🔋', name: '精力值' },
  wealth: { icon: '💰', name: '财富力' },
  emotion: { icon: '😊', name: '情绪值' },
};

// === 手写笔记本风格设计令牌 ===
const tokens = {
  paper: '#f4f7f3',
  paperWarm: '#fefcf5',
  paperBeige: '#f7f1e5',
  paperBeigeHover: '#ece1cc',
  ink: '#3a3a3a',
  inkSoft: '#5c534a',
  inkFaint: '#8c8178',
  borderPaper: '#d6cdbc',
  borderWarm: '#e0d3bb',
  borderBeige: '#c4b393',
  accentRed: '#c15b4e',
  accentGreen: '#4f6d5c',
  accentGold: '#b8924b',
  selectedBg: '#dce9dd',
  selectedFg: '#2b4b33',
  selectedBorder: '#b6cfbf',
  fontHand: '"Kaiti", "STKaiti", "楷体", "KaiTi", serif',
};

// 卡片公用样式：绿色左边条便签
const cardStyle: React.CSSProperties = {
  background: tokens.paper,
  border: `1px solid ${tokens.borderWarm}`,
  borderLeft: `3px solid ${tokens.accentGreen}`,
  borderRadius: '6px 20px 6px 20px',
  boxShadow: '0 4px 12px rgba(0,0,0,0.06)',
};

const cardLabelStyle: React.CSSProperties = {
  fontSize: '0.65rem',
  color: tokens.inkFaint,
  letterSpacing: '0.06em',
  fontWeight: 500,
};

const inputStyle: React.CSSProperties = {
  background: tokens.paperWarm,
  border: `1px solid ${tokens.borderPaper}`,
  borderRadius: 6,
  color: tokens.ink,
};

// 按钮样式
const ghostBtnStyle: React.CSSProperties = {
  background: tokens.paperBeige,
  border: `1px solid ${tokens.borderBeige}`,
  borderRadius: 20,
  fontSize: '0.8rem',
  color: tokens.ink,
  height: 'auto',
  padding: '4px 16px',
};

const primaryBtnStyle: React.CSSProperties = {
  background: tokens.ink,
  color: '#fff',
  borderRadius: 20,
  border: 'none',
  fontSize: '0.85rem',
};

const sliderStyles = {
  track: { background: tokens.accentGreen },
  rail: { background: '#e7ddce' },
  handle: { borderColor: tokens.accentGreen },
};

const ReviewPanel: React.FC<ReviewPanelProps> = ({
  simulationId,
  simulationContent,
  onSubmit
}) => {
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [selectedAttributions, setSelectedAttributions] = useState<string[]>([]);
  const [correctedAi, setCorrectedAi] = useState(false);
  const [attrPreview, setAttrPreview] = useState<Record<string, [number, number]>>({});
  const [form] = Form.useForm();

  const handleSubmit = async (values: any) => {
    if (!simulationId) {
      message.warning('请先完成推演');
      return;
    }

    setLoading(true);
    try {
      await new Promise(resolve => setTimeout(resolve, 1000));

      const reviewData = {
        simulation_id: simulationId,
        reality: {
          brief_description: values.brief_description || '',
          actual_attributes_change: {
            academic: values.academic_change || 0,
            social: values.social_change || 0,
            energy: values.energy_change || 0,
            wealth: values.wealth_change || 0,
            deviation: values.deviation_change || 0,
            emotion: values.emotion_change || 0,
          },
          deviation_level: values.deviation_level || 'close',
          corrected_ai: correctedAi,
          correction_notes: values.correction_notes || '',
          emotion_tag: values.emotion_tag,
          attribution_tags: selectedAttributions,
          course_correction: values.course_correction || 5,
        }
      };

      if (onSubmit) {
        onSubmit(reviewData);
      }

      setSubmitted(true);
      message.success('复盘提交成功！');
    } catch (err) {
      message.error('提交失败');
    } finally {
      setLoading(false);
    }
  };

  // 卡片标题：手账标签风格
  const cardTitle = (
    <div style={cardLabelStyle}>📖 复盘 · T+1日</div>
  );

  if (!simulationId) {
    return (
      <Card title={cardTitle} style={cardStyle} headStyle={{ borderBottom: `1px dashed ${tokens.borderPaper}` }}>
        <Empty
          description={<span style={{ color: tokens.inkFaint }}>暂无推演记录</span>}
          image={Empty.PRESENTED_IMAGE_SIMPLE}
        >
          <Button style={primaryBtnStyle} onClick={() => window.location.href = '/simulate'}>
            去推演
          </Button>
        </Empty>
      </Card>
    );
  }

  if (submitted) {
    return (
      <Card title={cardTitle} style={cardStyle} headStyle={{ borderBottom: `1px dashed ${tokens.borderPaper}` }}>
        <div style={{ textAlign: 'center', padding: 40 }}>
          <CheckCircleOutlined style={{ fontSize: 64, color: tokens.accentGreen, marginBottom: 16 }} />
          <h2 style={{ fontFamily: tokens.fontHand, color: tokens.ink, margin: '8px 0' }}>复盘已完成！</h2>
          <p style={{ color: tokens.inkFaint, fontFamily: tokens.fontHand }}>
            感谢你的反馈，这将帮助系统不断进化
          </p>
          <Divider style={{ borderColor: tokens.borderPaper, borderStyle: 'dashed' }} />
          <div style={{ textAlign: 'left' }}>
            <h4 style={{ fontFamily: tokens.fontHand, color: tokens.ink }}>📊 本次复盘记录</h4>
            <Space direction="vertical">
              <div style={{ color: tokens.inkSoft }}>选择：{simulationContent?.selectedOption}</div>
              <div style={{ color: tokens.inkSoft }}>
                行为偏差：
                <span style={{
                  background: tokens.selectedBg,
                  color: tokens.selectedFg,
                  border: `1px solid ${tokens.selectedBorder}`,
                  borderRadius: 12,
                  padding: '2px 10px',
                  marginLeft: 6,
                  fontSize: '0.8rem',
                }}>基本一致</span>
              </div>
              <div style={{ color: tokens.inkSoft }}>航向修正分：7/10</div>
            </Space>
          </div>
          <Divider style={{ borderColor: tokens.borderPaper, borderStyle: 'dashed' }} />
          <Button style={primaryBtnStyle} onClick={() => window.location.href = '/home'}>
            返回首页
          </Button>
        </div>
      </Card>
    );
  }

  const dividerStyle: React.CSSProperties = {
    borderColor: tokens.borderPaper,
    color: tokens.inkFaint,
    fontFamily: tokens.fontHand,
    fontSize: '0.85rem',
  };

  const formLabelStyle: React.CSSProperties = {
    color: tokens.ink,
    fontFamily: tokens.fontHand,
    fontSize: '0.95rem',
  };

  return (
    <Card
      title={cardTitle}
      style={cardStyle}
      headStyle={{ borderBottom: `1px dashed ${tokens.borderPaper}`, padding: '12px 20px' }}
      bodyStyle={{ background: tokens.paper }}
    >
      {/* 推演回顾 —— 牛皮纸便签 */}
      {simulationContent && (
        <Alert
          type="info"
          message={<span style={{ fontFamily: tokens.fontHand, color: tokens.ink, fontSize: '0.95rem' }}>📌 昨日推演回顾</span>}
          description={
            <div style={{ color: tokens.inkSoft, fontSize: '0.85rem' }}>
              <p style={{ margin: '4px 0' }}><strong style={{ color: tokens.ink }}>场景：</strong>{simulationContent.scenario}</p>
              <p style={{ margin: '4px 0' }}><strong style={{ color: tokens.ink }}>你的选择：</strong>{simulationContent.selectedOption}</p>
              <p style={{ margin: '4px 0' }}><strong style={{ color: tokens.ink }}>AI预测变化：</strong></p>
              <Space wrap>
                {Object.entries(simulationContent.attributeChanges).map(([key, value]) => (
                  <span
                    key={key}
                    style={{
                      background: tokens.paperWarm,
                      border: `1px dashed ${tokens.borderPaper}`,
                      borderRadius: 12,
                      padding: '2px 10px',
                      fontSize: '0.78rem',
                      color: value > 0 ? tokens.accentGreen : value < 0 ? tokens.accentRed : tokens.inkFaint,
                      fontFamily: tokens.fontHand,
                    }}
                  >
                    {key}: {value > 0 ? `+${value}` : value}
                  </span>
                ))}
              </Space>
            </div>
          }
          style={{
            marginBottom: 24,
            background: tokens.paperWarm,
            border: `1px dashed ${tokens.borderPaper}`,
            borderRadius: 8,
          }}
        />
      )}

      <Form
        form={form}
        layout="vertical"
        onFinish={handleSubmit}
        requiredMark={false}
      >
        {/* 本能反应 */}
        <Form.Item
          name="emotion_tag"
          label={<span style={formLabelStyle}><SmileOutlined /> 你的本能反应</span>}
          rules={[{ required: true, message: '请选择本能反应' }]}
        >
          <Select placeholder="选择你的真实感受" style={inputStyle}>
            {emotionOptions.map(opt => (
              <Select.Option key={opt.value} value={opt.value}>
                {opt.label}
              </Select.Option>
            ))}
          </Select>
        </Form.Item>

        {/* 偏差等级 */}
        <Form.Item
          name="deviation_level"
          label={<span style={formLabelStyle}>实际结果与AI推演的偏差</span>}
          rules={[{ required: true }]}
        >
          <Select placeholder="实际与预测的符合程度" style={inputStyle}>
            {deviationOptions.map(opt => (
              <Select.Option key={opt.value} value={opt.value}>
                {opt.label}
              </Select.Option>
            ))}
          </Select>
        </Form.Item>

        {/* 航向修正分 */}
        <Form.Item
          name="course_correction"
          label={<span style={formLabelStyle}>航向修正分 (1-10)：这个选择对人生目标的影响有多大？</span>}
        >
          <Slider
            min={1}
            max={10}
            marks={{ 1: '无影响', 5: '一般', 10: '重大' }}
            defaultValue={5}
            styles={sliderStyles}
          />
        </Form.Item>

        <Divider style={dividerStyle}>📊 属性实际变化</Divider>

        {/* 属性滑块 —— 楷体 + 正负值染色 */}
        <div className="responsive-grid-2" style={{ gap: 16 }}>
          {(['academic', 'social', 'energy', 'wealth', 'emotion'] as const).map(attr => {
            const range = attrPreview[attr] ?? [0, 0];
            const [low, high] = range;
            const valueColor = high > 0 || low > 0
              ? tokens.accentGreen
              : high < 0 || low < 0
                ? tokens.accentRed
                : tokens.inkFaint;
            return (
              <Form.Item
                key={attr}
                name={`${attr}_change`}
                label={
                  <span style={{ fontFamily: tokens.fontHand, color: tokens.ink, fontSize: '0.95rem' }}>
                    {attrMeta[attr].icon} {attrMeta[attr].name}
                    <span style={{
                      marginLeft: 8,
                      color: valueColor,
                      fontSize: '0.8rem',
                      fontFamily: tokens.fontHand,
                    }}>
                      [{low > 0 ? `+${low}` : low}, {high > 0 ? `+${high}` : high}]
                    </span>
                  </span>
                }
                style={{ marginBottom: 8 }}
              >
                <Slider
                  range
                  min={-5}
                  max={5}
                  marks={{ '-5': '-5', 0: '0', 5: '+5' }}
                  defaultValue={[0, 0]}
                  styles={sliderStyles}
                  onChange={(v) => setAttrPreview(prev => ({ ...prev, [attr]: v as [number, number] }))}
                />
              </Form.Item>
            );
          })}
        </div>

        <Divider style={dividerStyle}>🏷️ 归因分析</Divider>

        {/* 归因标签 —— 可点击便利贴 */}
        <Form.Item label={<span style={formLabelStyle}>为什么会有偏差？（可多选）</span>}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {attributionOptions.map(opt => {
              const checked = selectedAttributions.includes(opt);
              return (
                <span
                  key={opt}
                  onClick={() => {
                    setSelectedAttributions(prev =>
                      checked ? prev.filter(x => x !== opt) : [...prev, opt]
                    );
                  }}
                  style={{
                    cursor: 'pointer',
                    userSelect: 'none',
                    padding: '4px 14px',
                    borderRadius: 16,
                    fontSize: '0.82rem',
                    fontFamily: tokens.fontHand,
                    transition: 'all 0.2s ease',
                    background: checked ? tokens.selectedBg : tokens.paperWarm,
                    color: checked ? tokens.selectedFg : tokens.inkSoft,
                    border: checked
                      ? `1px solid ${tokens.selectedBorder}`
                      : `1px solid ${tokens.borderPaper}`,
                  }}
                >
                  {checked ? '✓ ' : ''}{opt}
                </span>
              );
            })}
          </div>
        </Form.Item>

        {/* 纠错 checkbox */}
        <Form.Item style={{ marginBottom: 8 }}>
          <label style={{ cursor: 'pointer', color: tokens.inkSoft, fontFamily: tokens.fontHand }}>
            <input
              type="checkbox"
              checked={correctedAi}
              onChange={e => setCorrectedAi(e.target.checked)}
              style={{ marginRight: 8, accentColor: tokens.accentRed }}
            />
            <CloseCircleOutlined style={{ color: tokens.accentRed }} /> 纠正AI的错误
          </label>
        </Form.Item>

        {correctedAi && (
          <Form.Item
            name="correction_notes"
            label={<span style={formLabelStyle}>请说明AI哪里错了</span>}
          >
            <Input.TextArea
              rows={2}
              placeholder="描述实际发生的情况"
              style={{
                background: tokens.paperWarm,
                border: `1px dashed ${tokens.borderPaper}`,
                borderRadius: 8,
                fontFamily: 'inherit',
                color: tokens.ink,
              }}
            />
          </Form.Item>
        )}

        {/* 简述 */}
        <Form.Item
          name="brief_description"
          label={<span style={formLabelStyle}>简述实际情况（可选）</span>}
        >
          <Input.TextArea
            rows={2}
            placeholder="简要描述今天实际发生的事"
            style={{
              background: tokens.paperWarm,
              border: `1px dashed ${tokens.borderPaper}`,
              borderRadius: 8,
              fontFamily: 'inherit',
              color: tokens.ink,
            }}
          />
        </Form.Item>

        <Form.Item>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
            <Button
              style={ghostBtnStyle}
              onClick={() => form.resetFields()}
            >
              清空
            </Button>
            <Button
              htmlType="submit"
              loading={loading}
              icon={<AuditOutlined />}
              style={{ ...primaryBtnStyle, padding: '6px 28px', height: 'auto' }}
            >
              提交复盘
            </Button>
          </div>
        </Form.Item>
      </Form>
    </Card>
  );
};

export default ReviewPanel;
