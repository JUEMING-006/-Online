import React from 'react';
import RankList from '../components/RankList';

const RankPage: React.FC = () => {
  return (
    <div>
      <h1 style={{ fontSize: 24, marginBottom: 24 }}>🏆 排行榜</h1>
      <RankList />
    </div>
  );
};

export default RankPage;