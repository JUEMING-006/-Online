import React, { useState, useEffect } from 'react';
import { Spin } from 'antd';
import { rankApi } from '../../services/api';
import { useAuthStore } from '../../store/auth';

const KAITI = "'KaiTi', 'STKaiti', '楷体', serif";

const rankTypeConfigs = [
  {
    key: 'academic',
    label: '📖 学术力',
    title: '🏆 学海拓荒',
    description: '学习能力与知识储备排行'
  },
  {
    key: 'social',
    label: '🤝 社交力',
    title: '🏆 人间烟火',
    description: '人脉与沟通能力排行'
  },
  {
    key: 'redemption',
    label: '🔄 救赎榜',
    title: '🏆 浪子回头',
    description: '航向值提升幅度最大'
  },
  {
    key: 'intervention',
    label: '⚠️ 干预榜',
    title: '🏆 悬崖勒马',
    description: '被预后悔干预次数最多'
  },
  {
    key: 'review_count',
    label: '🔊 回响榜',
    title: '🏆 反躬自省',
    description: '复盘次数最多'
  }
];

const RankList: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [rankings, setRankings] = useState<any[]>([]);
  const [myRank, setMyRank] = useState<any>(null);
  const [activeTab, setActiveTab] = useState('academic');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const { user } = useAuthStore();

  useEffect(() => {
    loadRankings(activeTab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  const loadRankings = async (type: string) => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await rankApi.get(type, 'weekly', 20);
      setRankings(res.data.rankings || []);

      try {
        const myRankRes = await rankApi.getMyRank(type, 'weekly');
        setMyRank(myRankRes.data);
      } catch (e) {
        setMyRank(null);
      }
    } catch (err) {
      // 去除 mock 回补：失败时展示友好提示
      setRankings([]);
      setMyRank(null);
      setErrorMsg('加载失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  };

  const getAvatarChar = (item: any) => {
    if (item.rank === 1) return '🥇';
    if (item.rank === 2) return '🥈';
    if (item.rank === 3) return '🥉';
    const name = item.username || '';
    return name.charAt(0) || '·';
  };

  const renderRankingList = (list: any[]) => (
    <div style={{ padding: '4px 2px' }}>
      {list.map((item: any, idx: number) => {
        const isTop = item.rank <= 3;
        return (
          <div
            key={item.user_id || idx}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '6px 0',
              borderBottom: '1px dotted #d6cdbc',
              fontSize: '0.82rem',
              background: item.is_current_user ? 'rgba(184, 146, 75, 0.08)' : 'transparent'
            }}
          >
            <span
              style={{
                width: 24,
                textAlign: 'center',
                color: isTop ? '#b8924b' : '#8c8178',
                fontWeight: isTop ? 700 : 500,
                fontFamily: KAITI
              }}
            >
              {item.rank}
            </span>
            <div
              style={{
                width: 26,
                height: 26,
                borderRadius: '50%',
                background: '#e7ddce',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 14,
                color: '#5a5148',
                flexShrink: 0
              }}
            >
              {getAvatarChar(item)}
            </div>
            <span style={{ flex: 1, color: 'var(--ink, #2b2b2b)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {item.username}
              {item.is_current_user && (
                <span style={{ marginLeft: 6, color: '#b8924b', fontSize: '0.7rem' }}>（我）</span>
              )}
            </span>
            {item.narrative && (
              <span style={{ fontSize: '0.65rem', color: '#8c8178', fontFamily: KAITI }}>
                {item.narrative}
              </span>
            )}
            <span style={{ fontWeight: 700, color: '#4f6d5c' }}>
              {parseFloat(item.score).toFixed(1)}
            </span>
          </div>
        );
      })}
    </div>
  );

  const currentConfig = rankTypeConfigs.find(c => c.key === activeTab) || rankTypeConfigs[0];

  return (
    <div
      className="rank-list-card"
      style={{
        background: '#fefcf5',
        border: '1px solid #e0d3bb',
        borderRadius: '6px 20px 6px 20px',
        padding: '18px 20px',
        boxShadow: '0 1px 3px rgba(120, 100, 70, 0.08)'
      }}
    >
      <style>{`
        @media (max-width: 768px) {
          .rank-my-card {
            padding: 12px !important;
            margin-bottom: 12px !important;
          }
          .rank-number {
            font-size: clamp(28px, 6vw, 44px) !important;
          }
          .rank-tab-item {
            padding: 6px 8px !important;
            font-size: 12px !important;
          }
        }
      `}</style>

      {/* Title */}
      <div
        style={{
          fontFamily: KAITI,
          fontSize: '1.15rem',
          color: '#2b2b2b',
          marginBottom: 4,
          letterSpacing: '0.05em'
        }}
      >
        {currentConfig.title}
      </div>
      <div
        style={{
          fontSize: '0.65rem',
          color: '#8c8178',
          fontFamily: KAITI,
          marginBottom: 12,
          paddingBottom: 8,
          borderBottom: '1px dashed #d6cdbc'
        }}
      >
        {currentConfig.description}
      </div>

      {/* My Rank Card */}
      {myRank && (
        <div
          className="rank-my-card"
          style={{
            padding: '14px 16px',
            background: '#fef9ef',
            border: '2px solid #b89b74',
            borderRadius: '12px',
            color: '#2b2b2b',
            marginBottom: 16,
            textAlign: 'center',
            fontFamily: KAITI
          }}
        >
          <div style={{ fontSize: '0.78rem', color: '#8c8178', letterSpacing: '0.1em' }}>—— 我的排名 ——</div>
          <div
            className="rank-number"
            style={{
              fontSize: 'clamp(28px, 6vw, 48px)',
              fontWeight: 700,
              lineHeight: 1.2,
              color: '#4f6d5c',
              fontFamily: KAITI,
              margin: '4px 0'
            }}
          >
            № {myRank.rank}
          </div>
          <div style={{ fontSize: '0.78rem', color: '#5a5148' }}>
            分数：<span style={{ color: '#4f6d5c', fontWeight: 600 }}>{myRank.score}</span>
            <span style={{ margin: '0 6px', color: '#d6cdbc' }}>·</span>
            超越 <span style={{ color: '#b8924b', fontWeight: 600 }}>{myRank.percentile}%</span> 用户
          </div>
          <div style={{ fontSize: '0.7rem', marginTop: 4, color: '#8c8178' }}>
            与上期相比 {myRank.change > 0 ? (
              <span style={{ color: '#4f6d5c' }}>+{myRank.change}</span>
            ) : (
              <span style={{ color: '#c15b4e' }}>{myRank.change}</span>
            )} 名
          </div>
        </div>
      )}

      {/* Tab Navigation */}
      <div
        style={{
          display: 'flex',
          gap: 4,
          flexWrap: 'wrap',
          borderBottom: '1px solid #e0d3bb',
          marginBottom: 8
        }}
      >
        {rankTypeConfigs.map(config => {
          const active = config.key === activeTab;
          return (
            <div
              key={config.key}
              className="rank-tab-item"
              onClick={() => setActiveTab(config.key)}
              style={{
                padding: '8px 12px',
                cursor: 'pointer',
                fontFamily: KAITI,
                fontSize: '0.85rem',
                color: active ? '#4f6d5c' : '#8c8178',
                fontWeight: active ? 700 : 400,
                borderBottom: active ? '2px solid #4f6d5c' : '2px solid transparent',
                marginBottom: -1,
                transition: 'color 0.2s ease'
              }}
            >
              {config.label}
            </div>
          );
        })}
      </div>

      {/* Rankings */}
      <Spin spinning={loading}>
        {rankings.length > 0 ? renderRankingList(rankings) : (
          !loading && (
            <div style={{ textAlign: 'center', padding: '24px 0', color: '#8c8178', fontFamily: KAITI, fontSize: '0.8rem' }}>
              {errorMsg ? `✕ ${errorMsg}` : '· 暂无排行数据 ·'}
            </div>
          )
        )}
      </Spin>

      {/* Footnote */}
      <div
        style={{
          textAlign: 'center',
          marginTop: 14,
          paddingTop: 8,
          borderTop: '1px dashed #d6cdbc',
          color: '#8c8178',
          fontSize: '0.65rem',
          fontFamily: KAITI,
          letterSpacing: '0.05em'
        }}
      >
        ✎ 榜单每小时更新 · 数据来源：匿名聚合
      </div>
    </div>
  );
};

export default RankList;
