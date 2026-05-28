import React from 'react';
import { Card, Row, Col } from 'antd';
import ReactECharts from 'echarts-for-react';
import {
  BookOutlined,
  TeamOutlined,
  ThunderboltOutlined,
  WalletOutlined,
  CompassOutlined,
  SmileOutlined
} from '@ant-design/icons';

interface AttributePanelProps {
  attributes: {
    academic: number;
    social: number;
    energy: number;
    wealth: number;
    deviation: number;
    emotion: number;
  };
  changes?: Record<string, number>;
  compact?: boolean;
}

// 暖色调手写笔记本配色方案
const ATTRIBUTE_CONFIG = {
  academic: { icon: <BookOutlined />, label: '学术力', color: '#3a4f63', max: 100 },
  social: { icon: <TeamOutlined />, label: '社交力', color: '#4f6d5c', max: 100 },
  energy: { icon: <ThunderboltOutlined />, label: '精力值', color: '#b8924b', max: 100 },
  wealth: { icon: <WalletOutlined />, label: '财富力', color: '#6d4c41', max: 100 },
  deviation: { icon: <CompassOutlined />, label: '航向值', color: '#c15b4e', max: 50 },
  emotion: { icon: <SmileOutlined />, label: '情绪值', color: '#5c7a8a', max: 100 },
};

// 根据数值动态选择手写风格的填充色
const getValueColor = (value: number): string => {
  if (value < 45) return '#c15b4e'; // 红色
  if (value <= 65) return '#b8924b'; // 金色
  return '#4f6d5c'; // 绿色
};

const AttributePanel: React.FC<AttributePanelProps> = ({
  attributes,
  changes = {},
  compact = false
}) => {
  const getRadarOption = () => {
    const currentValues = [
      attributes.academic,
      attributes.social,
      attributes.energy,
      attributes.wealth,
      attributes.emotion,
      50 + attributes.deviation
    ];

    // 计算推演后值（如果有 changes）
    const hasChanges = Object.keys(changes).length > 0;
    const projectedValues = hasChanges
      ? [
          attributes.academic + (changes.academic || 0),
          attributes.social + (changes.social || 0),
          attributes.energy + (changes.energy || 0),
          attributes.wealth + (changes.wealth || 0),
          attributes.emotion + (changes.emotion || 0),
          50 + attributes.deviation + (changes.deviation || 0)
        ]
      : null;

    const series: any[] = [
      {
        type: 'radar',
        name: '当前属性',
        data: [
          {
            value: currentValues,
            name: '当前',
            lineStyle: { color: '#4f6d5c', width: 2 },
            areaStyle: { color: 'rgba(79,109,92,0.08)' },
            itemStyle: { color: '#4f6d5c' },
            symbol: 'circle',
            symbolSize: 5
          }
        ]
      }
    ];

    if (projectedValues) {
      series.push({
        type: 'radar',
        name: '推演后',
        data: [
          {
            value: projectedValues,
            name: '推演后',
            lineStyle: { color: '#c15b4e', width: 2, type: [5, 5] as any },
            areaStyle: { color: 'rgba(193,91,78,0.06)' },
            itemStyle: { color: '#c15b4e' },
            symbol: 'circle',
            symbolSize: 5
          }
        ]
      });
    }

    return {
      tooltip: {
        backgroundColor: '#fefcf5',
        borderColor: '#d6cdbc',
        borderWidth: 1,
        textStyle: { color: '#2b2b2b', fontFamily: "'KaiTi','STKaiti'" }
      },
      legend: {
        bottom: 0,
        textStyle: {
          color: '#5c534a',
          fontSize: 10,
          fontFamily: "'KaiTi','STKaiti'"
        },
        itemWidth: 14,
        itemHeight: 8,
        data: projectedValues ? ['当前属性', '推演后'] : ['当前属性']
      },
      radar: {
        indicator: [
          { name: '学术力', max: 100 },
          { name: '社交力', max: 100 },
          { name: '精力值', max: 100 },
          { name: '财富力', max: 100 },
          { name: '情绪值', max: 100 },
          { name: '航向值', max: 100 }
        ],
        radius: compact ? '58%' : '65%',
        center: ['50%', '48%'],
        axisName: {
          color: '#2b2b2b',
          fontFamily: "'KaiTi','STKaiti'",
          fontSize: compact ? 10 : 12
        },
        nameGap: 8,
        splitNumber: 5,
        splitLine: {
          lineStyle: { color: '#d6cdbc', width: 1 }
        },
        splitArea: {
          areaStyle: { color: ['rgba(250,243,232,0.4)', 'rgba(254,252,245,0.6)'] }
        },
        axisLine: {
          lineStyle: { color: '#d6cdbc' }
        },
        axisTick: { show: false },
        axisLabel: {
          show: true,
          color: '#8c8178',
          fontSize: 9,
          fontFamily: "'KaiTi','STKaiti'",
          showMaxLabel: false,
          showMinLabel: false
        }
      },
      series
    };
  };

  const getChangeColor = (key: string) => {
    const change = changes[key];
    if (change === undefined || change === 0) return '#8c8178';
    return change > 0 ? '#4f6d5c' : '#c15b4e';
  };

  const getChangeText = (key: string) => {
    const change = changes[key];
    if (change === undefined || change === 0) return '';
    return change > 0 ? `+${change.toFixed(1)}` : change.toFixed(1);
  };

  // 手写风格的进度条
  const HandwrittenBar: React.FC<{ percent: number; value: number }> = ({ percent, value }) => (
    <div
      style={{
        flex: 1,
        height: 6,
        background: '#e7ddce',
        borderRadius: 3,
        overflow: 'hidden',
        position: 'relative'
      }}
    >
      <div
        style={{
          width: `${Math.min(100, Math.max(0, percent))}%`,
          height: '100%',
          background: getValueColor(value),
          borderRadius: 3,
          transition: 'width 0.4s ease, background 0.3s ease'
        }}
      />
    </div>
  );

  // 便签风格卡片样式（非对称圆角）
  const noteCardStyle: React.CSSProperties = {
    background: '#fefcf5',
    border: '1px solid #e0d3bb',
    borderRadius: '14px 6px 14px 6px',
    boxShadow: '0 2px 8px rgba(180,160,130,0.08)'
  };

  if (compact) {
    return (
      <Card
        size="small"
        title={
          <span style={{ fontFamily: "'KaiTi','STKaiti'", color: '#2b2b2b' }}>
            📐 能力趋势
          </span>
        }
        style={noteCardStyle}
        styles={{ body: { padding: 12 } }}
      >
        <Row gutter={[8, 10]}>
          {Object.entries(ATTRIBUTE_CONFIG).map(([key, config]) => {
            const rawValue =
              key === 'deviation'
                ? 50 + (attributes[key as keyof typeof attributes] as number)
                : (attributes[key as keyof typeof attributes] as number);
            const displayValue =
              key === 'deviation'
                ? rawValue
                : (attributes[key as keyof typeof attributes] as number);
            return (
              <Col span={8} key={key}>
                <div
                  style={{
                    background: '#fefcf5',
                    border: '1px solid #e0d3bb',
                    borderRadius: 12,
                    padding: '8px 6px',
                    textAlign: 'center'
                  }}
                >
                  <div style={{ fontSize: 18, color: config.color }}>{config.icon}</div>
                  <div
                    style={{
                      fontSize: 12,
                      color: '#5c534a',
                      fontFamily: "'KaiTi','STKaiti'",
                      marginTop: 2
                    }}
                  >
                    {config.label}
                  </div>
                  <div
                    style={{
                      fontSize: 14,
                      fontWeight: 600,
                      color: '#2b2b2b',
                      fontFamily: "'KaiTi','STKaiti'"
                    }}
                  >
                    {key === 'deviation' ? rawValue : displayValue}
                    {changes[key] !== undefined && (
                      <span
                        style={{
                          fontSize: 10,
                          color: getChangeColor(key),
                          marginLeft: 2,
                          fontFamily: "'KaiTi','STKaiti'"
                        }}
                      >
                        {getChangeText(key)}
                      </span>
                    )}
                  </div>
                </div>
              </Col>
            );
          })}
        </Row>
      </Card>
    );
  }

  return (
    <Card
      title={
        <span style={{ fontFamily: "'KaiTi','STKaiti'", color: '#2b2b2b' }}>
          📐 能力趋势
        </span>
      }
      style={noteCardStyle}
    >
      <Row gutter={[16, 16]}>
        {/* 雷达图 */}
        <Col xs={24} md={12}>
          <div
            style={{
              background: '#faf3e8',
              border: '1px dashed #d6cdbc',
              borderRadius: '12px 4px 12px 4px',
              padding: 8
            }}
          >
            <ReactECharts
              option={getRadarOption()}
              style={{ height: 300 }}
              opts={{ renderer: 'svg' }}
            />
          </div>
        </Col>

        {/* 属性详情 - 手写列表风格 */}
        <Col xs={24} md={12}>
          <Row gutter={[10, 10]}>
            {Object.entries(ATTRIBUTE_CONFIG).map(([key, config]) => {
              const rawValue = attributes[key as keyof typeof attributes] as number;
              const displayNumber =
                key === 'deviation' ? 50 + rawValue : rawValue;
              const percent =
                key === 'deviation'
                  ? ((50 + rawValue) / 100) * 100
                  : (rawValue / (config.max || 100)) * 100;
              const colorValue = key === 'deviation' ? 50 + rawValue : rawValue;

              return (
                <Col span={12} key={key}>
                  <div
                    className="attr-note-card"
                    style={{
                      padding: '10px 12px',
                      borderRadius: 12,
                      background: '#fefcf5',
                      border: '1px solid #e0d3bb',
                      transition: 'transform 0.2s ease, box-shadow 0.2s ease',
                      cursor: 'default'
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.transform = 'translateY(-2px)';
                      e.currentTarget.style.boxShadow =
                        '0 6px 16px rgba(180,160,130,0.15)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.transform = 'translateY(0)';
                      e.currentTarget.style.boxShadow = 'none';
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        marginBottom: 6
                      }}
                    >
                      <span style={{ fontSize: 18, color: config.color }}>
                        {config.icon}
                      </span>
                      <span
                        style={{
                          width: 65,
                          fontSize: 13,
                          color: '#5c534a',
                          fontFamily: "'KaiTi','STKaiti'"
                        }}
                      >
                        {config.label}
                      </span>
                      <span
                        style={{
                          marginLeft: 'auto',
                          fontWeight: 600,
                          fontSize: '0.8rem',
                          color: '#2b2b2b',
                          fontFamily: "'KaiTi','STKaiti'"
                        }}
                      >
                        {displayNumber.toFixed(1)}
                        {changes[key] !== undefined && (
                          <span
                            style={{
                              fontSize: 11,
                              color: getChangeColor(key),
                              marginLeft: 4
                            }}
                          >
                            {getChangeText(key)}
                          </span>
                        )}
                      </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <HandwrittenBar percent={percent} value={colorValue} />
                    </div>
                  </div>
                </Col>
              );
            })}
          </Row>
        </Col>
      </Row>
    </Card>
  );
};

export default AttributePanel;
