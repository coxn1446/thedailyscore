import React from 'react';
import { gameLogo, gameMark } from '../../helpers/gameCatalog';

const GameLogo = ({ slug, className = 'h-6 w-6' }) => {
  const src = gameLogo(slug);
  if (!src) {
    const mark = gameMark(slug);
    if (!mark) return null;
    return (
      <span aria-hidden="true" className={`inline-flex items-center justify-center leading-none ${/\btext-/.test(className) ? '' : 'text-body-md'} ${className}`}>
        {mark}
      </span>
    );
  }
  const tone = slug === 'semantle' ? 'semantle-logo' : '';
  return <img src={src} alt="" className={`object-contain ${tone} ${className}`} />;
};

export default GameLogo;
