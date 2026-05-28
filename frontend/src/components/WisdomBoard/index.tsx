import React, { useState, useEffect } from 'react';
import { Card, Row, Col, Statistic, Table, Spin } from 'antd';
import ReactECharts from 'echarts-for-react';
import { TeamOutlined, RiseOutlined } from '@ant-design/icons';
import { wisdomApi } from '../../services/api';

interface WisdomBoardProps {
  sceneTag?: string;
  simulationId?: string;
}

const KAI_FONT = "'KaiTi', 'STKaiti', '楷体', serif";

const noteCardStyle: React.CSSProperties = {
  background: '#fefcf5',
  border: '1px solid #e0d3bb',
  borderRadius: '6px 20px 6px 20px',
  boxShadow: '0 4px 12px rgba(0,0,0,0.06)',
};

const tagLabelStyle: React.CSSProperties = {
  fontSize: '0.65rem',
  textTransform: 'uppercase',
  letterSpacing: '0.06em',
  color: '#8c8178',
  display: 'inline-flex',
  alignItems: 'center',
  gap: 4,
};

const WisdomBoard: React.FC<WisdomBoardProps> = ({ sceneTag, simulationId }) => {
  const [loading, setLoading] = useState(false);
  const [wisdomData, setWisdomData] = useState<any>(null);
  const [interventionData, setInterventionData] = useState<any>(null);

  useEffect(() => {
    if (simulationId) {
      loadWisdomData();
    }
    loadInterventionData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [simulationId]);

  const loadWisdomData = async () => {
    if (!simulationId) return;
    setLoading(true);
    try {
      const res = await wisdomApi.getGlobal(simulationId);
      setWisdomData(res.data);
    } catch (err) {
      console.error('Failed to load wisdom data');
    } finally {
      setLoading(false);
    }
  };

  const loadInterventionData = async () => {
    try {
      const res = await wisdomApi.getInterventionSuccess();
      setInterventionData(res.data);
    } catch (err) {
      console.error('Failed to load intervention data');
    }
  };

  // 后端可能返回 choices（/wisdom/global/{id}）或 stats（/wisdom/global）
  // 这里统一归一化为组件需要的字段
  const choices: any[] = (() => {
    if (Array.isArray(wisdomData?.choices)) return wisdomData.choices;
    if (Array.isArray(wisdomData?.stats)) {
      return wisdomData.stats.map((s: any) => ({
        choice: s.choice,
        total_selections: s.total ?? s.total_selections ?? 0,
        selection_rate:
          s.selection_rate ??
          (typeof s.percentage === 'number' ? s.percentage / 100 : 0),
        regret_rate: s.regret_rate ?? 0,
        regret_reasons: s.regret_reasons || {},
      }));
    }
    return [];
  })();

  const getBarOption = () => {
    if (!choices.length) return {};

    return {
      backgroundColor: 'transparent',
      tooltip: { trigger: 'axis' },
      legend: {
        data: ['选择比例', '后悔率'],
        textStyle: { color: '#5c534a' },
      },
      grid: {
        borderColor: '#d6cdbc',
      },
      xAxis: {
        type: 'category',
        data: choices.map((c: any) => c.choice.substring(0, 8) + '...'),
        axisLabel: { rotate: 30, fontSize: 10, color: '#5c534a' },
        axisLine: { lineStyle: { color: '#d6cdbc' } },
        splitLine: { lineStyle: { color: '#d6cdbc' } },
      },
      yAxis: [
        {
          type: 'value',
          name: '选择比例',
          max: 1,
          axisLabel: { color: '#5c534a' },
          axisLine: { lineStyle: { color: '#d6cdbc' } },
          splitLine: { lineStyle: { color: '#d6cdbc' } },
          nameTextStyle: { color: '#5c534a' },
        },
        {
          type: 'value',
          name: '后悔率',
          max: 1,
          axisLabel: { color: '#5c534a' },
          axisLine: { lineStyle: { color: '#d6cdbc' } },
          splitLine: { lineStyle: { color: '#d6cdbc' } },
          nameTextStyle: { color: '#5c534a' },
        },
      ],
      series: [
        {
          name: '选择比例',
          type: 'bar',
          data: choices.map((c: any) => c.selection_rate),
          itemStyle: { color: '#4f6d5c' },
        },
        {
          name: '后悔率',
          type: 'bar',
          data: choices.map((c: any) => c.regret_rate),
          itemStyle: { color: '#c15b4e' },
        },
      ],
    };
  };

  const getPieOption = () => {
    if (!choices.length) return {};
    const choice = choices.find(
      (c: any) =>
        c.regret_rate ===
        Math.max(...choices.map((x: any) => x.regret_rate))
    );

    if (!choice?.regret_reasons) return {};

    const reasons = Object.entries(choice.regret_reasons);
    return {
      backgroundColor: 'transparent',
      color: ['#4f6d5c', '#c15b4e', '#3a4f63', '#b8924b', '#8c8178'],
      tooltip: { trigger: 'item' },
      legend: {
        orient: 'vertical',
        left: 'left',
        textStyle: { color: '#5c534a' },
      },
      series: [
        {
          type: 'pie',
          radius: '60%',
          data: reasons.map(([name, value]) => ({ name, value })),
          itemStyle: {
            borderRadius: 4,
            borderColor: '#fefcf5',
            borderWidth: 2,
          },
          label: { color: '#5c534a' },
        },
      ],
    };
  };

  // Build wisdom bar list from choices (selection rate as wisdom strength)
  const renderWisdomBars = () => {
    if (!choices.length) return null;
    return (
      <div>
        {choices.map((c: any, idx: number) => {
          const pct = Math.round((c.selection_rate || 0) * 100);
          const isLast = idx === choices.length - 1;
          return (
            <div
              key={idx}
              style={{
                padding: '10px 0',
                borderBottom: isLast ? 'none' : '1px dotted #d6cdbc',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'baseline',
                  marginBottom: 6,
                }}
              >
                <span style={{ fontSize: '0.8rem', color: '#5c534a' }}>
                  {c.choice}
                </span>
                <span
                  style={{
                    fontWeight: 600,
                    fontSize: '0.8rem',
                    color: '#4f6d5c',
                  }}
                >
                  {pct}%
                </span>
              </div>
              <div
                style={{
                  background: '#e7ddce',
                  height: 4,
                  borderRadius: 2,
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    width: `${pct}%`,
                    height: '100%',
                    background: '#4f6d5c',
                    borderRadius: 2,
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  if (loading) {
    return (
      <Card style={noteCardStyle}>
        <Spin size="large" />
      </Card>
    );
  }

  return (
    <Card
      title={
        <span style={tagLabelStyle}>
          <span>👥</span>
          <span>群体回声</span>
        </span>
      }
      style={noteCardStyle}
    >
      {/* Intervention Stats */}
      {interventionData && (
        <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
          <Col xs={12} md={6}>
            <Card
              size="small"
              style={{ background: '#fefcf5', border: '1px solid #e0d3bb' }}
            >
              <Statistic
                title={
                  <span style={tagLabelStyle}>
                    <span>👥</span>
                    <span>总干预次数</span>
                  </span>
                }
                value={interventionData.total_interventions}
                prefix={<TeamOutlined style={{ color: '#4f6d5c' }} />}
                valueStyle={{ fontFamily: KAI_FONT, color: '#4f6d5c' }}
              />
            </Card>
          </Col>
          <Col xs={12} md={6}>
            <Card
              size="small"
              style={{ background: '#fefcf5', border: '1px solid #e0d3bb' }}
            >
              <Statistic
                title={
                  <span style={tagLabelStyle}>
                    <span>✅</span>
                    <span>成功干预</span>
                  </span>
                }
                value={interventionData.successful_interventions}
                valueStyle={{ fontFamily: KAI_FONT, color: '#4f6d5c' }}
                prefix={<RiseOutlined style={{ color: '#4f6d5c' }} />}
              />
            </Card>
          </Col>
          <Col xs={12} md={6}>
            <Card
              size="small"
              style={{ background: '#fefcf5', border: '1px solid #e0d3bb' }}
            >
              <Statistic
                title={
                  <span style={tagLabelStyle}>
                    <span>🎯</span>
                    <span>干预成功率</span>
                  </span>
                }
                value={(interventionData.success_rate * 100).toFixed(1)}
                suffix="%"
                valueStyle={{ fontFamily: KAI_FONT, color: '#b8924b' }}
              />
            </Card>
          </Col>
          <Col xs={12} md={6}>
            <Card
              size="small"
              style={{ background: '#fefcf5', border: '1px solid #e0d3bb' }}
            >
              <Statistic
                title={
                  <span style={tagLabelStyle}>
                    <span>🌐</span>
                    <span>全服用户数</span>
                  </span>
                }
                value={interventionData.total_interventions * 3}
                suffix="人"
                valueStyle={{ fontFamily: KAI_FONT, color: '#4f6d5c' }}
              />
            </Card>
          </Col>
        </Row>
      )}

      {/* Wisdom Bars */}
      {choices.length > 0 && (
        <Card
          size="small"
          title={
            <span style={tagLabelStyle}>
              <span>📜</span>
              <span>群体智慧条</span>
            </span>
          }
          style={{ ...noteCardStyle, marginBottom: 16 }}
        >
          {renderWisdomBars()}
        </Card>
      )}

      {/* Choice Distribution */}
      {choices.length > 0 && (
        <Row gutter={[16, 16]}>
          <Col xs={24} md={12}>
            <Card
              size="small"
              title={
                <span style={tagLabelStyle}>
                  <span>📊</span>
                  <span>选项分布</span>
                </span>
              }
              style={noteCardStyle}
            >
              <ReactECharts
                option={getBarOption()}
                style={{ height: 250, background: 'transparent' }}
                opts={{ renderer: 'svg' }}
              />
            </Card>
          </Col>
          <Col xs={24} md={12}>
            <Card
              size="small"
              title={
                <span style={tagLabelStyle}>
                  <span>😰</span>
                  <span>后悔原因分布</span>
                </span>
              }
              style={noteCardStyle}
            >
              <ReactECharts
                option={getPieOption()}
                style={{ height: 250, background: 'transparent' }}
                opts={{ renderer: 'svg' }}
              />
            </Card>
          </Col>
        </Row>
      )}

      {/* Choice Details Table */}
      {choices.length > 0 && (
        <Card
          size="small"
          title={
            <span style={tagLabelStyle}>
              <span>📋</span>
              <span>选项详情</span>
            </span>
          }
          style={{ ...noteCardStyle, marginTop: 16 }}
        >
          <style>{`
            .wisdom-note-table .ant-table {
              background: transparent;
            }
            .wisdom-note-table .ant-table-thead > tr > th {
              background: #f2e8d5 !important;
              font-family: ${KAI_FONT};
              color: #5c534a;
              border-bottom: 1px solid #d6cdbc !important;
            }
            .wisdom-note-table .ant-table-tbody > tr > td {
              border-bottom: 1px dotted #d6cdbc !important;
              background: transparent;
            }
            .wisdom-note-table .ant-table-tbody > tr:hover > td {
              background: #faf4e6 !important;
            }
            .wisdom-note-table .regret-high td {
              color: #c15b4e !important;
            }
          `}</style>
          <Table
            className="wisdom-note-table"
            size="small"
            pagination={false}
            dataSource={choices}
            rowKey={(_, idx) => String(idx)}
            rowClassName={(record: any) =>
              record.regret_rate > 0.5 ? 'regret-high' : ''
            }
            columns={[
              { title: '选项', dataIndex: 'choice', key: 'choice' },
              {
                title: '选择人数',
                dataIndex: 'total_selections',
                key: 'total',
                render: (v: number) => v.toLocaleString(),
              },
              {
                title: '选择率',
                dataIndex: 'selection_rate',
                key: 'rate',
                render: (v: number) => `${(v * 100).toFixed(1)}%`,
              },
              {
                title: '后悔率',
                dataIndex: 'regret_rate',
                key: 'regret',
                render: (v: number) => (
                  <span
                    style={{
                      fontWeight: 600,
                      color:
                        v > 0.7
                          ? '#c15b4e'
                          : v > 0.4
                          ? '#b8924b'
                          : '#4f6d5c',
                    }}
                  >
                    {(v * 100).toFixed(0)}%
                  </span>
                ),
              },
            ]}
          />
        </Card>
      )}

      {/* No Data State */}
      {!wisdomData && (
        <div
          style={{
            textAlign: 'center',
            padding: 40,
            color: '#8c8178',
            fontFamily: KAI_FONT,
          }}
        >
          <TeamOutlined
            style={{ fontSize: 48, marginBottom: 16, color: '#b8924b' }}
          />
          <p style={{ fontSize: '1rem', color: '#5c534a' }}>暂无群体数据</p>
          <p style={{ fontSize: 12, color: '#8c8178' }}>完成更多推演后解锁</p>
        </div>
      )}
    </Card>
  );
};

export default WisdomBoard;
