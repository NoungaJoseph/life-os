import React from 'react';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';
import { Insight } from '../lib/types';

const PALETTE: Record<Insight['kind'], { bg: string; main: string; soft: string; deep: string }> = {
  prediction: { bg: '#E7ECE8', main: '#7D9A8E', soft: '#D1B889', deep: '#304E48' },
  pattern: { bg: '#E8E7E2', main: '#9B83A8', soft: '#C7B9D1', deep: '#514660' },
  warning: { bg: '#F0E8DC', main: '#C98453', soft: '#E2C49D', deep: '#634737' },
  win: { bg: '#E6EAE0', main: '#71926B', soft: '#D3B777', deep: '#405B42' },
};

export function InsightIllustration({ kind, height = 118 }: { kind: Insight['kind']; height?: number }) {
  const c = PALETTE[kind];
  return (
    <Svg width="100%" height={height} viewBox="0 0 320 150" preserveAspectRatio="xMidYMid slice">
      <Rect width="320" height="150" rx="16" fill={c.bg} />
      {kind === 'prediction' ? <>
        <Circle cx="230" cy="48" r="25" fill={c.soft} />
        <Path d="M0 118 Q70 82 130 105 T250 102 T320 100 V150 H0Z" fill={c.main} opacity=".72" />
        <Path d="M0 132 Q60 107 120 125 T240 120 T320 121 V150 H0Z" fill={c.deep} opacity=".88" />
        <Path d="M25 82 C72 75 88 48 125 58 S175 80 204 54" fill="none" stroke={c.deep} strokeWidth="3" strokeLinecap="round" />
        <Circle cx="204" cy="54" r="5" fill={c.deep} /><Circle cx="64" cy="46" r="3" fill={c.main} />
      </> : null}
      {kind === 'pattern' ? <>
        <Rect x="89" y="24" width="142" height="104" rx="14" fill="#F8F7F3" />
        <Rect x="89" y="24" width="142" height="25" rx="14" fill={c.deep} />
        <Rect x="89" y="39" width="142" height="10" fill={c.deep} />
        {[0, 1, 2, 3].map((row) => [0, 1, 2, 3, 4].map((col) => <Circle key={`${row}-${col}`} cx={109 + col * 25} cy={66 + row * 14} r="4" fill={(row + col) % 3 === 0 ? c.main : c.soft} />))}
        <Path d="M40 108 C50 97 61 101 72 86" fill="none" stroke={c.main} strokeWidth="5" strokeLinecap="round" />
        <Circle cx="73" cy="85" r="5" fill={c.deep} />
        <Path d="M248 86 C260 72 275 78 286 61" fill="none" stroke={c.main} strokeWidth="5" strokeLinecap="round" />
      </> : null}
      {kind === 'warning' ? <>
        <Path d="M160 24 L258 126 H62Z" fill={c.soft} />
        <Path d="M160 41 L238 121 H82Z" fill={c.main} />
        <Rect x="154" y="65" width="12" height="31" rx="6" fill="#F8F5EF" />
        <Circle cx="160" cy="108" r="6" fill="#F8F5EF" />
        <Circle cx="53" cy="54" r="13" fill={c.soft} opacity=".75" />
        <Circle cx="269" cy="43" r="7" fill={c.soft} opacity=".8" />
      </> : null}
      {kind === 'win' ? <>
        <Ellipse cx="160" cy="127" rx="93" ry="11" fill={c.deep} opacity=".12" />
        <Path d="M113 95 H207 L196 132 H124Z" fill={c.main} />
        <Path d="M160 98 V44" stroke={c.deep} strokeWidth="5" strokeLinecap="round" />
        <Path d="M158 70 C121 72 115 47 123 42 C147 42 158 54 158 70Z" fill={c.main} />
        <Path d="M163 59 C166 35 191 28 201 38 C199 57 185 66 163 64Z" fill={c.deep} />
        <Path d="M159 84 C182 86 199 70 196 61 C177 58 162 68 159 84Z" fill={c.soft} />
        <Circle cx="72" cy="44" r="16" fill={c.soft} />
        <Path d="M72 18V10 M72 78v-8 M46 44h-8 M106 44h-8" stroke={c.soft} strokeWidth="4" strokeLinecap="round" />
      </> : null}
    </Svg>
  );
}
