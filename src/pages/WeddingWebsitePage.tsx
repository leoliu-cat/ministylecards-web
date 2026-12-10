import React from 'react';
import { Link } from 'react-router-dom';
import { SEO } from '../components/SEO';

export function WeddingWebsitePage() {
  return (
    <>
      <SEO
        title="婚禮網站 | MiniStyleCards"
        description="MiniStyleCards 專屬婚禮網站與線上 RSVP 回覆設計服務，與您一起打造專屬的線上婚禮體驗。"
        url="https://www.ministylecards.com/wedding-website"
        canonicalUrl="https://www.ministylecards.com/wedding-website"
      />
      <div className="pt-28 pb-20 px-4 md:px-12 max-w-7xl mx-auto flex flex-col items-center justify-center min-h-[60vh] text-center">
        <h1 className="text-3xl md:text-4xl font-normal tracking-tight mb-4 text-gray-900">婚禮網站</h1>
        <p className="text-sm md:text-base text-gray-500 font-serif italic mb-8">Wedding Website</p>
        
        <div className="bg-gray-50 border border-gray-100 rounded-lg p-12 max-w-lg w-full flex flex-col items-center">
          <h2 className="text-xl font-medium text-gray-800 mb-3 tracking-wide">Coming Soon</h2>
          <p className="text-sm text-gray-600 mb-8 leading-relaxed">
            全新的婚禮網站客製服務正在籌備中。<br />
            敬請期待，我們將與您一起打造專屬的線上婚禮體驗。
          </p>
          <Link 
            to="/" 
            className="inline-block border border-[#d2c5b8] bg-[#faf8f5] text-gray-700 hover:bg-white hover:border-[#c98f6a] hover:text-[#c98f6a] px-10 py-3.5 rounded-full text-[13px] tracking-widest transition-all shadow-sm"
          >
            返回首頁
          </Link>
        </div>
      </div>
    </>
  );
}
